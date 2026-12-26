import { createOrder, findOrderByReference, updateOrderPayment, type OrderRecord } from "./store";
import { sendOrderEmail } from "./email";
import { findCustomerByEmail, findCustomerById, type Customer } from "./customers";
import { parseQuoteSnapshot } from "./shipping";

export interface ReconcileResult {
  ok: boolean;
  reason: string;
}

/** E-mail de pagamento aprovado é best-effort: o status já foi gravado. */
async function notifyPaid(reference: string) {
  try {
    const order = await findOrderByReference(reference);
    if (order) await sendOrderEmail("paid", order);
  } catch (error) {
    console.error("Falha ao enviar e-mail de pagamento aprovado:", error);
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown, limit = 180): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
}

function cents(value: unknown): number {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

const ACTIVE_RANK: Record<string, number> = {
  pending: 1,
  in_process: 2,
  authorized: 3,
};
const TERMINAL = new Set(["rejected", "cancelled", "refunded", "charged_back"]);

export function isPaidStatus(status: string) {
  return status === "approved" || status === "authorized";
}

/**
 * Impede que notificações fora de ordem ou requisições concorrentes façam o
 * status regredir. Depois de aprovado, só aceita estorno/contestado/mediação.
 */
export function canApplyPaymentStatus(current: string, next: string): boolean {
  if (!next) return false;
  if (current === next) return true;
  if (!current) return true;
  if (current === "approved") {
    return next === "refunded" || next === "charged_back" || next === "in_mediation";
  }
  if (current === "in_mediation") {
    return next !== "pending" && next !== "in_process";
  }
  if (TERMINAL.has(current)) return false;
  const currentRank = ACTIVE_RANK[current] || 0;
  const nextRank = ACTIVE_RANK[next] || 0;
  if (currentRank > 0) {
    if (nextRank > 0) return nextRank >= currentRank;
    return true;
  }
  return true;
}

async function applyToExisting(
  initial: OrderRecord,
  reference: string,
  paymentId: string,
  status: string,
  detail: string,
  paidCents: number,
  liveMode: boolean | undefined,
): Promise<ReconcileResult> {
  let existing = initial;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (paidCents !== existing.totalCents) return { ok: false, reason: "amount" };
    if (existing.paymentId && existing.paymentId !== paymentId) {
      return { ok: false, reason: "payment_id" };
    }
    if (liveMode !== undefined && liveMode !== existing.live) {
      return { ok: false, reason: "live_mode" };
    }
    if (!canApplyPaymentStatus(existing.paymentStatus, status)) {
      console.warn(
        "Reconciliação ignorou status regressivo:",
        reference,
        existing.paymentStatus,
        "->",
        status,
      );
      return { ok: true, reason: "stale_status" };
    }
    if (
      existing.paymentStatus === status &&
      existing.statusDetail === detail &&
      (!existing.paymentId || existing.paymentId === paymentId)
    ) {
      return { ok: true, reason: "unchanged" };
    }
    const updated = await updateOrderPayment(
      { reference },
      status,
      detail,
      paymentId,
      existing.paymentStatus,
    );
    if (updated > 0) {
      if (isPaidStatus(status) && !isPaidStatus(existing.paymentStatus)) {
        await notifyPaid(reference);
      }
      return { ok: true, reason: "updated" };
    }
    const next = await findOrderByReference(reference);
    if (!next) return { ok: false, reason: "missing" };
    existing = next;
  }
  return { ok: false, reason: "update" };
}

/**
 * Aplica o status de um pagamento ao pedido. Se o webhook chegar antes (ou a
 * gravação do checkout tiver falhado), reconstrói o pedido a partir dos dados
 * que o próprio Mercado Pago devolve.
 */
export async function reconcilePayment(payment: Record<string, unknown>): Promise<ReconcileResult> {
  const reference = text(payment.external_reference, 80);
  if (!/^haru-[a-f0-9]{12,40}$/.test(reference)) return { ok: false, reason: "reference" };
  const paymentId = text(payment.id, 40);
  if (!paymentId) return { ok: false, reason: "payment_id" };
  const status = text(payment.status || "pending", 40);
  const detail = text(payment.status_detail, 180);
  const paidCents = cents(payment.transaction_amount);
  const currency = text(payment.currency_id, 8).toUpperCase();
  if (currency && currency !== "BRL") return { ok: false, reason: "currency" };
  const liveMode = typeof payment.live_mode === "boolean" ? payment.live_mode : undefined;

  const existing = await findOrderByReference(reference);
  if (existing) {
    return applyToExisting(existing, reference, paymentId, status, detail, paidCents, liveMode);
  }

  if (paidCents <= 0) return { ok: false, reason: "amount" };

  const payer = record(payment.payer);
  const info = record(payment.additional_info);
  const receiver = record(record(info.shipments).receiver_address);
  const meta = record(payment.metadata);
  const rawItems = Array.isArray(info.items) ? info.items : [];

  const lines: { id: string; title: string; quantity: number; unit_price: number }[] = [];
  let productCents = 0;
  let shippingCents = 0;
  for (const raw of rawItems.slice(0, 20)) {
    const item = record(raw);
    const id = text(item.id, 40);
    const title = text(item.title, 120);
    const quantity = Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1)));
    const unitCents = cents(item.unit_price);
    if (id === "shipping") {
      shippingCents += unitCents * quantity;
    } else {
      productCents += unitCents * quantity;
      lines.push({ id, title, quantity, unit_price: unitCents / 100 });
    }
  }

  const totalCents = paidCents || productCents + shippingCents;
  if (totalCents > productCents + shippingCents) {
    shippingCents += totalCents - (productCents + shippingCents);
  }
  const subtotalCents = lines.length ? productCents : Math.max(0, totalCents - shippingCents);
  const discountCents = Math.max(0, subtotalCents + shippingCents - totalCents);
  const name = text(
    [payer.first_name, payer.last_name].filter(Boolean).join(" ") || receiver.name,
    80,
  );
  const email = text(payer.email, 180).toLowerCase();
  const metaCustomer = text(meta.customer_id, 64);
  let customerId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    metaCustomer,
  )
    ? metaCustomer
    : "";
  let customer: Customer | undefined;
  try {
    // Metadados do pagamento são a fonte autoritativa; o e-mail é só fallback.
    if (customerId) {
      customer = await findCustomerById(customerId);
      if (!customer) customerId = "";
    }
    if (!customer && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      customer = await findCustomerByEmail(email);
      if (customer) customerId = customer.id;
    }
  } catch {
    // Cadastro do cliente é opcional; o pedido ainda pode ser reconstruído.
  }
  const whatsapp = customer?.whatsapp || "";
  const snapshot = parseQuoteSnapshot(text(meta.shipping_quote, 1200));
  const shippingService = text(meta.shipping_service, 80) || snapshot?.serviceId || "";
  const shippingName =
    text(meta.shipping_name, 80) ||
    (snapshot
      ? snapshot.company
        ? `${snapshot.company} ${snapshot.name}`
        : snapshot.name
      : shippingCents > 0
        ? "Frete"
        : "");
  const address = {
    name,
    cep: text(receiver.zip_code, 8).replace(/\D/g, ""),
    street: text(receiver.street_name, 80),
    number: text(receiver.street_number, 16),
    complement: text(receiver.apartment ?? meta.address_complement, 40),
    district: text(receiver.neighborhood, 60),
    city: text(receiver.city_name ?? receiver.city, 60),
    uf: text(receiver.state_name ?? receiver.state, 2).toUpperCase(),
    whatsapp,
  };
  const input = {
    reference,
    paymentId,
    email,
    whatsapp,
    name,
    address,
    items: lines,
    subtotalCents,
    discountCents,
    shippingCents,
    shippingService,
    shippingName,
    shippingQuoteJson: snapshot ? JSON.stringify(snapshot) : undefined,
    totalCents,
    paymentStatus: status,
    statusDetail: detail,
    live: liveMode === true,
    sessionId: text(meta.session_id, 80),
    coupon: text(meta.coupon, 40),
    customerId,
  };

  try {
    await createOrder(input);
  } catch (error) {
    // Outra requisição pode ter criado o pedido no mesmo instante.
    const raced = await findOrderByReference(reference);
    if (raced) {
      return applyToExisting(raced, reference, paymentId, status, detail, paidCents, liveMode);
    }
    console.error(
      "Reconciliação não conseguiu criar pedido:",
      reference,
      error instanceof Error ? error.message : "erro",
    );
    return { ok: false, reason: "create" };
  }
  if (isPaidStatus(status)) await notifyPaid(reference);
  return { ok: true, reason: "created" };
}
