/**
 * NF-e (modelo 55) pelo NFelo: https://nfelo.com.br/docs
 *
 * NCM, CFOP e tributos não saem daqui: ficam no cadastro do produto no NFelo,
 * referenciado pelo `codigo` (campo `codigo_proprio` lá). A chave define o
 * ambiente: `sk_test_` emite em homologação (sem valor fiscal), `sk_live_` em
 * produção.
 */

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { HttpError } from "./http";
import { credentialState, mpPaymentUrl, mpRequest } from "./pay";
import { isPaidStatus } from "./orderReconcile";
import { findOrderById, type OrderRecord } from "./store";

// NFELO_API_URL só existe para testes locais contra um servidor simulado.
const BASE = (process.env.NFELO_API_URL || "https://nfelo.com.br/api/v1").replace(/\/+$/, "");

/** Estados do NFelo: queued → sending → authorized | rejected | error; cancelled. */
export type InvoiceStatus = "queued" | "sending" | "authorized" | "rejected" | "error" | "cancelled";

export interface InvoiceRecord {
  id: string;
  orderId: string;
  ambiente: 1 | 2;
  nfeloId: string;
  status: string;
  serie: number | null;
  number: number | null;
  accessKey: string;
  protocol: string;
  cStat: string;
  xMotivo: string;
  buyerDocument: string;
  issuedAt: string;
  updatedAt: string;
}

interface InvoiceRow {
  id: string;
  order_id: string;
  ambiente: number;
  idempotency_key: string;
  nfelo_id: string | null;
  status: string;
  serie: number | null;
  number: number | null;
  access_key: string | null;
  protocol: string | null;
  c_stat: string | null;
  x_motivo: string | null;
  buyer_document: string;
  issued_at: string | null;
  updated_at: string;
}

const COLUMNS = `id,order_id,ambiente,idempotency_key,nfelo_id,status,serie,number,access_key,
 protocol,c_stat,x_motivo,buyer_document,issued_at,updated_at`;

function mapInvoice(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    orderId: row.order_id,
    ambiente: row.ambiente === 1 ? 1 : 2,
    nfeloId: row.nfelo_id ?? "",
    status: row.status,
    serie: row.serie,
    number: row.number,
    accessKey: row.access_key ?? "",
    protocol: row.protocol ?? "",
    cStat: row.c_stat ?? "",
    xMotivo: row.x_motivo ?? "",
    buyerDocument: row.buyer_document,
    issuedAt: row.issued_at ?? "",
    updatedAt: row.updated_at,
  };
}

function env(name: string) {
  return (process.env[name] || "").trim();
}

export function nfeloConfig() {
  const key = env("NFELO_API_KEY");
  if (!/^sk_(test|live)_\S+$/.test(key)) {
    return { ok: false as const, key: "", ambiente: 2 as const };
  }
  return { ok: true as const, key, ambiente: key.startsWith("sk_live_") ? (1 as const) : (2 as const) };
}

/** Código do produto no NFelo. Sem mapa, usa o id do catálogo (ex.: `p1`). */
function productCode(id: string) {
  const raw = env("NFELO_PRODUCT_CODES");
  if (raw) {
    try {
      const map = JSON.parse(raw) as Record<string, unknown>;
      if (typeof map[id] === "string" && map[id]) return map[id] as string;
    } catch {
      throw new HttpError(500, "nfelo_config", "NFELO_PRODUCT_CODES não é um JSON válido.");
    }
  }
  return id;
}

function retryAfterSeconds(value: string | null) {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(trimmed);
  if (!Number.isFinite(date)) return null;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

/** UUID determinístico por operação e estado local: retry após timeout reusa a chave. */
function actionKey(invoice: InvoiceRecord, action: "reprocess" | "cancel") {
  const hash = createHash("sha256")
    .update(`${invoice.id}:${action}:${invoice.updatedAt}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function nfelo(method: string, path: string, body?: unknown, idempotencyKey = "") {
  const config = nfeloConfig();
  if (!config.ok) throw new HttpError(503, "nfelo_config", "NFELO_API_KEY não configurada.");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  // O NFelo exige a chave em todo POST (reprocessar e cancelar também), não só na emissão.
  if (method === "POST") headers["Idempotency-Key"] = idempotencyKey || randomUUID();
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(502, "nfelo_gateway", "O NFelo não respondeu.");
  }
  const raw = await response.text();
  let data: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    data = {};
  }
  // Em 502 o NFelo devolve o envelope da nota (com cStat/xMotivo da SEFAZ).
  if (!response.ok && !(response.status === 502 && typeof data.id === "string")) {
    if (response.status === 429) {
      const wait = retryAfterSeconds(response.headers.get("retry-after"));
      const detail =
        wait != null
          ? `Limite do NFelo atingido. Tente novamente em ${wait}s.`
          : "Limite do NFelo atingido. Tente novamente em instantes.";
      throw new HttpError(429, "nfelo_rate", detail);
    }
    const detail =
      typeof data.error === "string"
        ? data.error
        : typeof data.message === "string"
          ? data.message
          : `HTTP ${response.status}`;
    const code =
      response.status === 401 ? "nfelo_auth"
      : response.status === 402 ? "nfelo_billing"
      : response.status === 422 ? "nfelo_invalid"
      : "nfelo_gateway";
    throw new HttpError(response.status === 422 ? 422 : 502, code, detail.slice(0, 300));
  }
  return data;
}

export async function findInvoice(orderId: string, ambiente = nfeloConfig().ambiente) {
  const row = await db.first<InvoiceRow>(
    `SELECT ${COLUMNS} FROM invoices WHERE order_id=? AND ambiente=?`,
    [orderId, ambiente],
  );
  return row ? mapInvoice(row) : undefined;
}

async function rowById(id: string) {
  return db.first<InvoiceRow>(`SELECT ${COLUMNS} FROM invoices WHERE id=?`, [id]);
}

function str(value: unknown) {
  return value == null ? null : String(value);
}

function int(value: unknown) {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

/**
 * Grava o que o NFelo devolveu (POST, GET ou reprocess).
 * `expectedStatus` permite um UPDATE condicional para transições concorrentes.
 */
async function updateInvoiceRow(
  invoiceId: string,
  data: Record<string, unknown>,
  expectedStatus = "",
) {
  const status = typeof data.status === "string" && data.status ? data.status : null;
  const params = [
    typeof data.id === "string" ? data.id : null,
    status,
    int(data.serie),
    int(data.number),
    str(data.accessKey),
    str(data.protocol),
    status,
    str(data.cStat),
    status,
    str(data.xMotivo),
    str(data.issuedAt),
    new Date().toISOString(),
    invoiceId,
  ];
  let sql = `UPDATE invoices SET
       nfelo_id=COALESCE(?,nfelo_id), status=COALESCE(?,status),
       serie=COALESCE(?,serie), number=COALESCE(?,number),
       access_key=COALESCE(?,access_key), protocol=COALESCE(?,protocol),
       c_stat=CASE WHEN ? IS NOT NULL THEN ? ELSE c_stat END,
       x_motivo=CASE WHEN ? IS NOT NULL THEN ? ELSE x_motivo END,
       issued_at=COALESCE(?,issued_at), updated_at=?
     WHERE id=?`;
  if (expectedStatus) {
    sql += " AND status=?";
    params.push(expectedStatus);
  }
  return (await db.run(sql, params)).changes;
}

async function applyEnvelope(invoiceId: string, data: Record<string, unknown>) {
  await updateInvoiceRow(invoiceId, data);
  const row = await rowById(invoiceId);
  if (!row) throw new HttpError(500, "invoice_missing");
  return mapInvoice(row);
}

function cpfValid(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += Number(cpf[i]) * (size + 1 - i);
    const digit = ((sum * 10) % 11) % 10;
    if (digit !== Number(cpf[size])) return false;
  }
  return true;
}

function cnpjValid(cnpj: string) {
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (size: number) => {
    let sum = 0;
    let weight = size - 7;
    for (let i = 0; i < size; i += 1) {
      sum += Number(cnpj[i]) * weight;
      weight = weight === 2 ? 9 : weight - 1;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

export function documentValid(value: string) {
  return value.length === 11 ? cpfValid(value) : cnpjValid(value);
}

interface SefazPayment {
  forma: string;
  condicao: "0" | "1";
}

/** Forma de pagamento da SEFAZ a partir do pagamento do Mercado Pago. */
function sefazPayment(payment: Record<string, unknown> | null): SefazPayment | null {
  if (!payment) return null;
  const method = String(payment.payment_method_id || "");
  const type = String(payment.payment_type_id || "");
  let forma = "99";
  if (method === "pix") forma = "17";
  else if (type === "credit_card") forma = "03";
  else if (type === "debit_card") forma = "04";
  else if (type === "ticket") forma = "15";
  const installments = Math.floor(Number(payment.installments) || 1);
  return { forma, condicao: installments > 1 ? "1" : "0" };
}

async function mercadoPagoPayment(order: OrderRecord) {
  if (!order.paymentId) return null;
  const state = credentialState();
  if (!state.token) return null;
  try {
    return await mpRequest("GET", mpPaymentUrl(order.paymentId), state.token);
  } catch {
    return null;
  }
}

function documentFromPayment(payment: Record<string, unknown> | null) {
  const payer = payment?.payer;
  if (!payer || typeof payer !== "object") return "";
  const ident = (payer as { identification?: { number?: unknown } }).identification;
  return String(ident?.number || "").replace(/\D/g, "");
}

interface Line {
  id?: string;
  quantity?: number;
  unit_price?: number;
}

interface Address {
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  uf?: string;
}

function parse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function recipientField(value: unknown, min: number, max: number, label: string) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length < min || text.length > max) {
    throw new HttpError(422, "invoice_address", `${label} inválido para a NF-e.`);
  }
  return text;
}

function invoiceBody(order: OrderRecord, document: string, sefaz: SefazPayment | null) {
  const lines = parse<Line[]>(order.itemsJson, []);
  if (!lines.length) throw new HttpError(422, "invoice_items", "Pedido sem itens.");
  const address = parse<Address>(order.addressJson, {});
  const nome = recipientField(order.name, 2, 60, "Nome do destinatário");
  const logradouro = recipientField(address.street, 2, 60, "Logradouro");
  const numero = recipientField(address.number, 1, 60, "Número");
  const complementRaw = String(address.complement ?? "").trim();
  const complemento = complementRaw
    ? recipientField(complementRaw, 1, 60, "Complemento")
    : "";
  const bairro = recipientField(address.district, 2, 60, "Bairro");
  const cidade = recipientField(address.city, 2, 60, "Cidade");
  const uf = String(address.uf ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) {
    throw new HttpError(422, "invoice_address", "UF inválida para a NF-e.");
  }
  const cep = String(address.cep ?? "").replace(/\D/g, "");
  if (!/^\d{8}$/.test(cep)) {
    throw new HttpError(422, "invoice_address", "CEP inválido para a NF-e.");
  }
  // O NFelo não tem campo de desconto: o cupom entra rateado no preço unitário.
  const factor =
    order.discountCents > 0 && order.subtotalCents > 0
      ? (order.subtotalCents - order.discountCents) / order.subtotalCents
      : 1;
  let productsCents = 0;
  const itens = lines.map((line) => {
    const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
    const unitCents = Math.round(Math.round(Number(line.unit_price || 0) * 100) * factor);
    if (!line.id || unitCents <= 0) {
      throw new HttpError(422, "invoice_items", "Item sem código ou sem preço.");
    }
    productsCents += unitCents * quantity;
    return { codigo: productCode(line.id), quantidade: quantity, valorUnitario: unitCents / 100 };
  });
  const rawPhone = String(order.whatsapp ?? "").replace(/\D/g, "");
  const telefone = /^\d{6,14}$/.test(rawPhone) ? rawPhone : "";
  const body: Record<string, unknown> = {
    natOp: "VENDA",
    indFinal: "consumidor_final",
    destinatario: {
      nome,
      cpfCnpj: document,
      indIEDest: "nao_contribuinte",
      ...(telefone ? { telefone } : {}),
      endereco: {
        logradouro,
        numero,
        ...(complemento ? { complemento } : {}),
        bairro,
        cep,
        cidade,
        uf,
      },
    },
    itens,
  };
  // Sem forma conhecida, o NFelo monta o pagamento padrão com o total da nota.
  if (sefaz) {
    body.pagamento = [
      { forma: sefaz.forma, valor: productsCents / 100, condicao: sefaz.condicao },
    ];
  }
  return body;
}

/**
 * Emite a nota do pedido. Repetir é seguro: a linha guarda a Idempotency-Key,
 * então uma falha de rede no meio não gera nota duplicada.
 */
export async function emitInvoice(orderId: string, documentInput = "") {
  const config = nfeloConfig();
  if (!config.ok) throw new HttpError(503, "nfelo_config", "NFELO_API_KEY não configurada.");
  const order = await findOrderById(orderId);
  if (!order) throw new HttpError(404, "order");
  if (config.ambiente === 1) {
    if (!order.live) throw new HttpError(409, "invoice_test_order", "Pedido de teste não recebe nota em produção.");
    if (!isPaidStatus(order.paymentStatus)) {
      throw new HttpError(409, "invoice_unpaid", "A nota só sai com o pagamento aprovado ou autorizado.");
    }
  }

  const existing = await db.first<InvoiceRow>(
    `SELECT ${COLUMNS} FROM invoices WHERE order_id=? AND ambiente=?`,
    [orderId, config.ambiente],
  );
  if (existing?.nfelo_id) {
    if (existing.status === "rejected" || existing.status === "error") {
      // Mesma série e número; recalcula tributos com o cadastro atual.
      const data = await nfelo(
        "POST",
        `/invoices/${existing.nfelo_id}/reprocess`,
        undefined,
        actionKey(mapInvoice(existing), "reprocess"),
      );
      return applyEnvelope(existing.id, data);
    }
    if (existing.status === "cancelled") {
      throw new HttpError(409, "invoice_cancelled", "A nota deste pedido foi cancelada.");
    }
    return mapInvoice(existing);
  }

  const payment = await mercadoPagoPayment(order);
  const document = (documentInput.replace(/\D/g, "") || existing?.buyer_document || documentFromPayment(payment));
  if (!document || !documentValid(document)) {
    throw new HttpError(422, "invoice_document", "Informe um CPF ou CNPJ válido do comprador.");
  }

  const at = new Date().toISOString();
  let invoiceId = existing?.id ?? "";
  let idempotencyKey = existing?.idempotency_key ?? "";
  if (!existing) {
    invoiceId = randomUUID();
    idempotencyKey = randomUUID();
    await db.run(
      `INSERT INTO invoices (id,order_id,ambiente,idempotency_key,status,buyer_document,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      [invoiceId, orderId, config.ambiente, idempotencyKey, "queued", document, at, at],
    );
  } else if (existing.buyer_document !== document) {
    await db.run(`UPDATE invoices SET buyer_document=?,updated_at=? WHERE id=?`, [document, at, invoiceId]);
  }

  let data: Record<string, unknown>;
  try {
    data = await nfelo(
      "POST",
      "/invoices",
      invoiceBody(order, document, sefazPayment(payment)),
      idempotencyKey,
    );
  } catch (error) {
    // Recusa de validação não cria nota: a próxima tentativa, já corrigida,
    // vai com chave nova para não esbarrar na resposta guardada da anterior.
    if (error instanceof HttpError && error.status === 422) {
      await db.run(`UPDATE invoices SET idempotency_key=?,updated_at=? WHERE id=?`, [
        randomUUID(),
        new Date().toISOString(),
        invoiceId,
      ]);
    }
    throw error;
  }
  return applyEnvelope(invoiceId, data);
}

export async function syncInvoice(orderId: string) {
  const invoice = await findInvoice(orderId);
  if (!invoice?.nfeloId) throw new HttpError(404, "invoice", "Pedido sem nota emitida.");
  const data = await nfelo("GET", `/invoices/${invoice.nfeloId}`);
  return applyEnvelope(invoice.id, data);
}

export async function cancelInvoice(orderId: string, justificativa: string) {
  const reason = justificativa.replace(/\s+/g, " ").trim();
  if (reason.length < 15 || reason.length > 1000) {
    throw new HttpError(422, "invoice_reason", "A justificativa precisa ter de 15 a 1000 caracteres.");
  }
  const invoice = await findInvoice(orderId);
  if (!invoice?.nfeloId || invoice.status !== "authorized") {
    throw new HttpError(409, "invoice_state", "Só nota autorizada pode ser cancelada.");
  }
  const data = await nfelo(
    "POST",
    `/invoices/${invoice.nfeloId}/cancelamento`,
    { justificativa: reason },
    actionKey(invoice, "cancel"),
  );
  // O cancelamento é assíncrono; o status final chega por webhook ou sincronização.
  return applyEnvelope(invoice.id, { ...data, id: undefined });
}

/** Assinatura `X-NFeLo-Signature: t=<unix>,v1=<hex>`, HMAC-SHA256 de `${t}.${corpo}`. */
export function webhookSignatureOk(raw: string, header: string, nowSeconds = Date.now() / 1000) {
  const secret = env("NFELO_WEBHOOK_SECRET");
  if (!secret || !header) return false;
  const parts = new Map(
    header.split(",").map((part) => {
      const index = part.indexOf("=");
      return [part.slice(0, index).trim(), part.slice(index + 1).trim()] as const;
    }),
  );
  const t = parts.get("t") || "";
  const v1 = parts.get("v1") || "";
  if (!/^\d+$/.test(t) || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  if (Math.abs(nowSeconds - Number(t)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${raw}`).digest();
  const given = Buffer.from(v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const EVENT_STATUS: Record<string, InvoiceStatus> = {
  "invoice.authorized": "authorized",
  "invoice.rejected": "rejected",
  "invoice.cancelled": "cancelled",
};

function canApplyInvoiceStatus(current: string, incoming: InvoiceStatus) {
  if (current === "cancelled") return false;
  if (current === "authorized") return incoming === "authorized" || incoming === "cancelled";
  return true;
}

export async function applyWebhook(raw: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "webhook_payload", "JSON inválido.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError(400, "webhook_payload", "Payload inválido.");
  }
  const body = parsed as { id?: unknown; type?: unknown; data?: unknown };
  const data =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : {};
  if (data.test === true) return { test: true };
  const eventId = typeof body.id === "string" ? body.id : "";
  const type = typeof body.type === "string" ? body.type : "";
  const nfeloId = typeof data.invoice_id === "string" ? data.invoice_id : "";
  if (!eventId || !type) throw new HttpError(400, "webhook_payload");

  const recordEvent = () =>
    db.run(
      `INSERT OR IGNORE INTO invoice_events (event_id,type,nfelo_id,payload) VALUES (?,?,?,?)`,
      [eventId, type, nfeloId || null, raw],
    );

  const status = EVENT_STATUS[type];
  if (!status || !nfeloId) {
    await recordEvent();
    return { applied: false };
  }

  // Sem a linha local ainda (webhook adiantado ou falha anterior): devolve 503
  // para o NFelo reenviar depois, sem gravar o evento como já processado.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const row = await db.first<InvoiceRow>(`SELECT ${COLUMNS} FROM invoices WHERE nfelo_id=?`, [nfeloId]);
    if (!row) throw new HttpError(503, "invoice_pending", "Nota ainda não registrada localmente.");
    const ambiente = int(data.ambiente);
    if (ambiente !== 1 && ambiente !== 2) {
      await recordEvent();
      return { applied: false };
    }
    if (ambiente !== row.ambiente) {
      await recordEvent();
      return { applied: false };
    }
    const series = int(data.series);
    if (row.serie != null && series != null && row.serie !== series) {
      await recordEvent();
      return { applied: false };
    }
    if (!canApplyInvoiceStatus(row.status, status)) {
      await recordEvent();
      return { applied: false };
    }
    const changes = await updateInvoiceRow(
      row.id,
      {
        status,
        accessKey: data.access_key,
        protocol: data.protocol,
        cStat: data.c_stat,
        number: data.number,
        serie: data.series,
      },
      row.status,
    );
    if (changes > 0) {
      await recordEvent();
      return { applied: true };
    }
    // Outro webhook alterou o status entre a leitura e a escrita: reavalia.
  }
  await recordEvent();
  return { applied: false, conflict: true };
}
