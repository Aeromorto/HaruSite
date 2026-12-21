/**
 * Preço e cobrança ficam no servidor. O valor enviado pelo navegador é ignorado.
 * Chaves do Mercado Pago só entram por variável de ambiente.
 */

import { createHmac, timingSafeEqual } from "crypto";
import { PRODUCTS } from "@/app/_data/products";
import { adminUrl } from "./site";

export class PayError extends Error {
  code: string;
  status: number;
  detail: string;

  constructor(code: string, status = 400, detail = "") {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

const CATALOG_TITLES: Record<string, string> = {
  p1: "Escova de bambu",
  p2: "Par",
  p4: "Casa",
};

/** Só produtos disponíveis no catálogo público podem ser cobrados. */
export const CATALOG: Record<string, { title: string; cents: number }> = Object.fromEntries(
  PRODUCTS.filter((product) => product.available).map((product) => [
    product.id,
    {
      title: CATALOG_TITLES[product.id] || product.slug,
      cents: Math.round(product.price * 100),
    },
  ]),
);

export const MP_PAYMENTS = "https://api.mercadopago.com/v1/payments";

export interface QuotedLine {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
}

export interface Quote {
  lines: QuotedLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  shipping_cents: number;
  total: number;
  total_cents: number;
  coupon: {
    ok: true;
    code: string;
    type: "percent";
    value: number;
    amount: number;
  } | null;
  description: string;
}

export interface Address {
  name: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
  whatsapp: string;
}

function centsAmount(cents: number) {
  return Math.round(cents) / 100;
}

export function moneyCents(value: unknown) {
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n)) throw new PayError("amount");
  return Math.round(n * 100);
}

export function credentialState() {
  const publicKey = (process.env.MP_PUBLIC_KEY || "").trim();
  const token = (process.env.MP_ACCESS_TOKEN || "").trim();
  const mode = (process.env.MP_MODE || "").trim().toLowerCase();
  const publicBase = (process.env.MP_PUBLIC_BASE || "").trim().replace(/\/+$/, "");
  if (!publicKey || !token || publicKey.includes("COLE_AQUI") || token.includes("COLE_AQUI")) {
    return { ok: false, error: "missing_credentials", live: false, token: "", publicKey: "", publicBase: "" };
  }
  if (publicKey.startsWith("TEST-")) {
    return { ok: true, error: "", live: false, token, publicKey, publicBase: "" };
  }
  if (mode === "live") {
    const base = publicBase.startsWith("https://") && !publicBase.includes(" ") ? publicBase : "";
    return { ok: true, error: "", live: true, token, publicKey, publicBase: base };
  }
  return { ok: false, error: "confirm_live", live: false, token: "", publicKey, publicBase: "" };
}

export function quoteOrder(
  items: unknown,
  couponCode: string,
  live = false,
  shippingCents = 0,
): Quote {
  if (!Array.isArray(items) || items.length === 0) throw new PayError("empty");
  if (!Number.isInteger(shippingCents) || shippingCents < 0) throw new PayError("shipping");
  const qtyById: Record<string, number> = {};
  for (const raw of items) {
    if (!raw || typeof raw !== "object") throw new PayError("unknown");
    const pid = String((raw as { id?: unknown }).id || "");
    if (!CATALOG[pid]) throw new PayError("unknown");
    const qty = Number((raw as { qty?: unknown }).qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 9) throw new PayError("qty");
    qtyById[pid] = Math.min(9, (qtyById[pid] || 0) + qty);
  }
  let sub = 0;
  const lines: QuotedLine[] = [];
  for (const [pid, qty] of Object.entries(qtyById)) {
    const item = CATALOG[pid];
    sub += item.cents * qty;
    lines.push({
      id: pid,
      title: item.title,
      quantity: qty,
      unit_price: centsAmount(item.cents),
    });
  }
  const code = String(couponCode || "").replace(/\s+/g, "").toUpperCase();
  let discount = 0;
  let coupon: Quote["coupon"] = null;
  if (code) {
    if (live || code !== "HARU10") throw new PayError("coupon");
    discount = Math.floor((sub * 10) / 100);
    coupon = { ok: true, code, type: "percent", value: 10, amount: centsAmount(discount) };
  }
  const total = sub - discount + shippingCents;
  if (total < 100) throw new PayError("min");
  const description = lines.map((line) => `${line.title} x${line.quantity}`).join(", ");
  return {
    lines,
    subtotal: centsAmount(sub),
    discount: centsAmount(discount),
    shipping: centsAmount(shippingCents),
    shipping_cents: shippingCents,
    total: centsAmount(total),
    total_cents: total,
    coupon,
    description: (`HARU — ${description}`).slice(0, 180),
  };
}

function clip(value: unknown, limit: number) {
  return String(value || "").split(/\s+/).filter(Boolean).join(" ").slice(0, limit);
}

export function cleanAddress(raw: unknown): Address {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cep = String(src.cep || "").replace(/\D/g, "").slice(0, 8);
  const uf = String(src.uf || "").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2);
  const whatsapp = String(src.whatsapp || "").replace(/\D/g, "").slice(0, 15);
  return {
    name: clip(src.name, 80),
    cep,
    street: clip(src.street, 80),
    number: clip(src.number, 16),
    complement: clip(src.complement, 40),
    district: clip(src.district, 60),
    city: clip(src.city, 60),
    uf,
    whatsapp,
  };
}

export function addressReady(address: Address) {
  return Boolean(
    address.name &&
      address.cep.length === 8 &&
      address.street &&
      address.number &&
      address.city &&
      address.uf.length === 2 &&
      address.whatsapp.replace(/\D/g, "").length >= 10,
  );
}

/**
 * Exige o HMAC do Mercado Pago e uma janela temporal curta em produção/live.
 * Sem segredo, aceita apenas ambientes locais de teste (nunca produção/live).
 */
export function webhookTrusted(request: Request) {
  const secret = (process.env.MP_WEBHOOK_SECRET || "").trim();
  if (!secret) return !credentialState().live && process.env.NODE_ENV !== "production";
  const url = new URL(request.url);
  const dataId = (url.searchParams.get("data.id") || url.searchParams.get("id") || "").toLowerCase();
  const requestId = request.headers.get("x-request-id") || "";
  const signature = request.headers.get("x-signature") || "";
  const parts = new Map(
    signature.split(",").map((part) => {
      const index = part.indexOf("=");
      return [part.slice(0, index).trim(), part.slice(index + 1).trim()] as const;
    }),
  );
  const ts = parts.get("ts") || "";
  const v1 = parts.get("v1") || "";
  if (!dataId || !ts || !v1) return false;
  const tsValue = Number(ts);
  if (!Number.isFinite(tsValue) || tsValue <= 0) return false;
  const tsSeconds = tsValue > 1e12 ? tsValue / 1000 : tsValue;
  if (Math.abs(Date.now() / 1000 - tsSeconds) > 300) return false;
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(v1);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function payerFrom(form: Record<string, unknown>, email: string, address: Address) {
  const src = form.payer && typeof form.payer === "object" ? (form.payer as Record<string, unknown>) : {};
  // O e-mail da sessão autenticada prevalece sobre qualquer valor do payload.
  const payerEmail = String(email || src.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payerEmail)) throw new PayError("payer");
  const payer: Record<string, unknown> = { email: payerEmail };
  for (const key of ["first_name", "last_name"] as const) {
    const value = src[key];
    if (typeof value === "string" && value.trim()) payer[key] = clip(value, 60);
  }
  const ident = src.identification && typeof src.identification === "object"
    ? (src.identification as Record<string, unknown>)
    : {};
  const kind = String(ident.type || "");
  const number = String(ident.number || "").replace(/\D/g, "");
  if ((kind === "CPF" || kind === "CNPJ") && number) {
    payer.identification = { type: kind, number };
  }
  if (!payer.first_name && address.name) {
    const space = address.name.indexOf(" ");
    payer.first_name = (space === -1 ? address.name : address.name.slice(0, space)).slice(0, 60);
    if (space !== -1 && address.name.slice(space + 1).trim()) {
      payer.last_name = address.name.slice(space + 1).trim().slice(0, 60);
    }
  }
  if (address.cep.length === 8) {
    payer.address = {
      zip_code: address.cep,
      street_name: address.street || "Rua",
      street_number: address.number || "S/N",
      neighborhood: address.district || "Centro",
      city: address.city || "Cidade",
      federal_unit: address.uf || "SP",
    };
  }
  return payer;
}

export function paymentBody(
  form: Record<string, unknown>,
  order: Quote,
  email: string,
  address: Address,
  reference: string,
  notificationUrl = "",
) {
  if (!addressReady(address)) throw new PayError("address");
  const method = String(form.payment_method_id || "").trim();
  if (!/^[a-zA-Z0-9_]{2,30}$/.test(method)) throw new PayError("payer");
  if (!/^haru-[a-f0-9]{12,40}$/.test(reference)) throw new PayError("payer");
  if (form.transaction_amount != null && moneyCents(form.transaction_amount) !== order.total_cents) {
    throw new PayError("amount_changed", 409);
  }
  const infoItems = [...order.lines];
  if (order.shipping_cents > 0) {
    infoItems.push({
      id: "shipping",
      title: "Frete",
      quantity: 1,
      unit_price: centsAmount(order.shipping_cents),
    });
  }
  const body: Record<string, unknown> = {
    transaction_amount: centsAmount(order.total_cents),
    description: order.description,
    payment_method_id: method,
    statement_descriptor: "HARU",
    external_reference: reference,
    payer: payerFrom(form, email, address),
    additional_info: {
      items: infoItems,
      shipments: {
        receiver_address: {
          zip_code: address.cep,
          street_name: address.street,
          street_number: address.number,
          city_name: address.city,
          state_name: address.uf,
        },
      },
    },
    metadata: { cep: address.cep, city: address.city, uf: address.uf },
  };
  if (notificationUrl) body.notification_url = notificationUrl;
  if (typeof form.token === "string" && form.token) body.token = form.token;
  if (form.installments != null && form.installments !== "") {
    const installments = Number(form.installments);
    if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
      throw new PayError("payer");
    }
    body.installments = installments;
  }
  if (form.issuer_id != null && form.issuer_id !== "") body.issuer_id = String(form.issuer_id).slice(0, 12);
  return body;
}

function publicDetail(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const data = payload as { message?: unknown; cause?: unknown };
  const parts: string[] = [];
  if (typeof data.message === "string") parts.push(data.message);
  if (Array.isArray(data.cause)) {
    for (const item of data.cause.slice(0, 3)) {
      if (item && typeof item === "object" && "description" in item) {
        parts.push(String((item as { description?: unknown }).description || ""));
      }
    }
  }
  let text = parts.join(" ").replace(/\s+/g, " ").trim();
  if (text.includes("APP_USR") || text.includes("TEST-") || text.length > 180) {
    text = text.slice(0, 180).replaceAll("APP_USR", "").replaceAll("TEST-", "");
  }
  return text;
}

export async function mpRequest(
  method: string,
  url: string,
  token: string,
  payload?: unknown,
  idempotency = "",
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  if (idempotency) headers["X-Idempotency-Key"] = idempotency;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PayError("gateway", 502);
  }
  const raw = await response.text();
  let parsed: unknown = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  if (!response.ok) {
    const code = response.status === 401 || response.status === 403 ? "credentials" : "gateway";
    throw new PayError(code, 502, publicDetail(parsed));
  }
  return (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
}

export function mpPaymentUrl(id: string) {
  return `${MP_PAYMENTS}/${id}`;
}

export function idempotencyKey(raw: unknown) {
  const text = String(raw || "");
  if (/^[A-Za-z0-9-]{8,80}$/.test(text)) return text;
  return crypto.randomUUID();
}

export function originOk(request: Request, requireOrigin = false) {
  const method = request.method.toUpperCase();
  const mutating = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const mustHave = requireOrigin || mutating;
  let candidate = request.headers.get("origin");
  if (!candidate) {
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        candidate = new URL(referer).origin;
      } catch {
        candidate = null;
      }
    }
  }
  if (!candidate) return !mustHave;

  let requestHost = "";
  try {
    requestHost = new URL(request.url).host;
  } catch {
    requestHost = "";
  }
  const host =
    request.headers.get("host") || request.headers.get("x-forwarded-host") || requestHost;

  const site = (process.env.SITE_URL || "").trim();
  const allowedHosts: string[] = [];
  if (process.env.NODE_ENV === "production" && site) {
    try {
      allowedHosts.push(new URL(site).host);
    } catch {
      // sem host válido do site
    }
    try {
      allowedHosts.push(new URL(adminUrl()).host);
    } catch {
      // sem host válido do admin
    }
  }

  try {
    const originHost = new URL(candidate).host;
    return allowedHosts.length > 0
      ? allowedHosts.includes(originHost)
      : Boolean(host) && originHost === host;
  } catch {
    return false;
  }
}

export function payErrorBody(err: PayError) {
  const payload: { ok: false; error: string; detail?: string } = { ok: false, error: err.code };
  if (err.detail) payload.detail = err.detail;
  return payload;
}
