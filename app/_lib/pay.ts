/**
 * Preço e cobrança ficam no servidor. O valor enviado pelo navegador é ignorado.
 * Chaves do Mercado Pago só entram por variável de ambiente.
 */

import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import { PRODUCTS } from "@/app/_data/products";
import { adminUrl } from "./site";

export class PayError extends Error {
  code: string;
  status: number;
  detail: string;
  retryAfter: number;

  constructor(code: string, status = 400, detail = "", retryAfter = 0) {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
    this.retryAfter = retryAfter;
  }
}

/** Só produtos disponíveis no catálogo público podem ser cobrados. */
export const CATALOG: Record<string, { title: string; cents: number }> = Object.fromEntries(
  PRODUCTS.filter((product) => product.available).map((product) => [
    product.id,
    {
      title: product.title,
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

function cleanPublicBase(raw: string) {
  const value = raw.trim().replace(/\/+$/, "");
  if (!value) return "";
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      /\s/.test(value)
    ) {
      return "";
    }
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");
    return `${url.origin}${path}`;
  } catch {
    return "";
  }
}

export function webhookAccessToken() {
  const token = (process.env.MP_ACCESS_TOKEN || "").trim();
  if (!token || token.includes("COLE_AQUI")) return "";
  return token;
}

function configuredLive() {
  const publicKey = (process.env.MP_PUBLIC_KEY || "").trim();
  const mode = (process.env.MP_MODE || "").trim().toLowerCase();
  if (publicKey.startsWith("TEST-") || mode === "test") return false;
  return mode === "live";
}

export function credentialState() {
  const publicKey = (process.env.MP_PUBLIC_KEY || "").trim();
  const token = webhookAccessToken();
  const mode = (process.env.MP_MODE || "").trim().toLowerCase();
  const publicBase = cleanPublicBase(process.env.MP_PUBLIC_BASE || "");
  if (!publicKey || !token || publicKey.includes("COLE_AQUI")) {
    return { ok: false, error: "missing_credentials", live: false, token: "", publicKey: "", publicBase: "" };
  }
  // Credenciais de teste novas do Mercado Pago também começam com APP_USR-.
  if (publicKey.startsWith("TEST-") || mode === "test") {
    return { ok: true, error: "", live: false, token, publicKey, publicBase };
  }
  if (mode === "live") {
    return { ok: true, error: "", live: true, token, publicKey, publicBase };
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
    address.name.length >= 2 &&
      address.cep.length === 8 &&
      address.street.length >= 2 &&
      address.number &&
      address.district.length >= 2 &&
      address.city.length >= 2 &&
      address.uf.length === 2 &&
      address.whatsapp.replace(/\D/g, "").length >= 10,
  );
}

/**
 * Exige o HMAC do Mercado Pago e uma janela temporal curta em produção/live.
 * Sem segredo, aceita apenas ambientes locais de teste (nunca produção/live).
 */
export function webhookTrusted(request: Request, bodyDataId = "") {
  const secret = (process.env.MP_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    return process.env.NODE_ENV !== "production" && !configuredLive();
  }
  const url = new URL(request.url);
  const fromQuery = url.searchParams.get("data.id") || url.searchParams.get("id") || "";
  const dataId = (fromQuery || bodyDataId).trim().toLowerCase();
  const requestId = request.headers.get("x-request-id") || "";
  const signature = request.headers.get("x-signature") || "";
  const parts = new Map<string, string>();
  for (const part of signature.split(",")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    parts.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }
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

function validCpf(digits: string) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const digit = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(digits[9]) && digit(10) === Number(digits[10]);
}

function validCnpj(digits: string) {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const digit = (weights: number[]) => {
    const sum = weights.reduce((acc, weight, index) => acc + Number(digits[index]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return digit(weights1) === Number(digits[12]) && digit(weights2) === Number(digits[13]);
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
  if (kind === "CPF" || kind === "CNPJ") {
    if (number) {
      const valid = kind === "CPF" ? validCpf(number) : validCnpj(number);
      if (!valid) throw new PayError("payer");
      payer.identification = { type: kind, number };
    }
  }
  if (!payer.first_name && address.name) {
    const space = address.name.indexOf(" ");
    payer.first_name = (space === -1 ? address.name : address.name.slice(0, space)).slice(0, 60);
    if (space !== -1 && address.name.slice(space + 1).trim()) {
      payer.last_name = address.name.slice(space + 1).trim().slice(0, 60);
    }
  }
  payer.address = {
    zip_code: address.cep,
    street_name: address.street,
    street_number: address.number,
    neighborhood: address.district,
    city: address.city,
    federal_unit: address.uf,
  };
  return payer;
}

export function paymentBody(
  form: Record<string, unknown>,
  order: Quote,
  email: string,
  address: Address,
  reference: string,
  notificationUrl = "",
  extraMetadata: Record<string, string> = {},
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
  const metadata: Record<string, string> = {
    cep: address.cep,
    city: address.city,
    uf: address.uf,
  };
  if (order.coupon?.code) metadata.coupon = order.coupon.code;
  for (const [key, value] of Object.entries(extraMetadata)) {
    // A cotação escolhida (dimensões/pacotes) pode passar de 80 chars; guardar
    // no pagamento permite reconstruir o pedido sem perder o snapshot do frete.
    const clean = clip(value, key === "shipping_quote" ? 1200 : 80);
    if (clean) metadata[key] = clean;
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
          neighborhood: address.district,
          city_name: address.city,
          state_name: address.uf,
        },
      },
    },
    metadata,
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
  if (form.issuer_id != null && form.issuer_id !== "") {
    const issuer = String(form.issuer_id).trim();
    if (!/^\d{1,12}$/.test(issuer)) throw new PayError("payer");
    body.issuer_id = issuer;
  }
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

function retryAfterSeconds(value: string | null) {
  if (!value) return 60;
  const trimmed = value.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1, Math.ceil(seconds));
  const date = Date.parse(trimmed);
  if (Number.isFinite(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  return 60;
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
    const detail = publicDetail(parsed);
    const status = response.status;
    if (status === 401 || status === 403) throw new PayError("credentials", 502, detail);
    if (status === 400 || status === 422) throw new PayError("payment", 400, detail);
    if (status === 404) throw new PayError("not_found", 404, detail);
    if (status === 409) throw new PayError("idempotency", 409, detail);
    if (status === 429) {
      const wait = retryAfterSeconds(response.headers.get("retry-after"));
      throw new PayError("rate", 429, detail, wait);
    }
    throw new PayError("gateway", 502, detail);
  }
  return (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
}

export function mpPaymentUrl(id: string) {
  return `${MP_PAYMENTS}/${id}`;
}

export function idempotencyKey(raw: unknown) {
  const text = String(raw || "");
  if (/^[A-Za-z0-9-]{8,64}$/.test(text)) return text;
  return randomUUID();
}

/** Referência estável para a mesma chave de idempotência (sem migração). */
export function referenceForKey(key: string) {
  return `haru-${createHash("sha256").update(key).digest("hex").slice(0, 24)}`;
}

function originHost(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.host.toLowerCase();
  } catch {
    return "";
  }
}

function hostVariants(host: string) {
  const variants = new Set([host]);
  const match = /^(\[[^\]]+\]|[^:]+)(:\d+)?$/.exec(host);
  if (!match) return variants;
  const [, name, port = ""] = match;
  const bare = name.toLowerCase();
  if (bare.startsWith("www.")) {
    variants.add(`${bare.slice(4)}${port}`);
  } else if (bare.includes(".") && !/^[\d.]+$/.test(bare)) {
    variants.add(`www.${bare}${port}`);
  }
  return variants;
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
  const host = (
    request.headers.get("host") ||
    request.headers.get("x-forwarded-host") ||
    requestHost
  ).toLowerCase();

  const allowedHosts = new Set<string>();
  if (process.env.NODE_ENV === "production") {
    const site = (process.env.SITE_URL || "").trim();
    if (site) {
      const siteHost = originHost(site);
      if (siteHost) {
        for (const variant of hostVariants(siteHost)) allowedHosts.add(variant);
      }
    }
    const admin = originHost(adminUrl());
    if (admin) allowedHosts.add(admin);
    const extra = (process.env.ALLOWED_ORIGINS || "").split(",");
    for (const raw of extra) {
      const item = raw.trim();
      if (!item) continue;
      const extraHost = item.includes("://")
        ? originHost(item)
        : item.replace(/\/+$/, "").toLowerCase();
      if (extraHost) allowedHosts.add(extraHost);
    }
  }

  try {
    const originHostValue = new URL(candidate).host.toLowerCase();
    // Requisições do próprio host (incluindo previews/aliases) são same-origin;
    // hosts alternativos configurados (apex/www, admin, ALLOWED_ORIGINS) também.
    return originHostValue === host || allowedHosts.has(originHostValue);
  } catch {
    return false;
  }
}

export function payErrorBody(err: PayError) {
  const payload: { ok: false; error: string; detail?: string; retryAfter?: number } = {
    ok: false,
    error: err.code,
  };
  if (err.detail) payload.detail = err.detail;
  if (err.retryAfter > 0) payload.retryAfter = err.retryAfter;
  return payload;
}
