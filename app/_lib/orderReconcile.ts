import { createOrder, findOrderByReference, updateOrderPayment } from "./store";
import { sendOrderEmail } from "./email";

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

/**
 * Aplica o status de um pagamento ao pedido. Se o webhook chegar antes (ou a
 * gravação do checkout tiver falhado), reconstrói o pedido a partir dos dados
 * que o próprio Mercado Pago devolve.
 */
export async function reconcilePayment(payment: Record<string, unknown>): Promise<boolean> {
  const reference = text(payment.external_reference, 80);
  if (!/^haru-[a-f0-9]{12,40}$/.test(reference)) return false;
  const paymentId = text(payment.id, 40);
  if (!paymentId) return false;
  const status = text(payment.status || "pending", 40);
  const detail = text(payment.status_detail, 180);
  const paidCents = cents(payment.transaction_amount);
  const currency = text(payment.currency_id, 8).toUpperCase();
  if (currency && currency !== "BRL") return false;

  const existing = await findOrderByReference(reference);
  if (existing) {
    if (paidCents !== existing.totalCents) return false;
    if (existing.paymentId && existing.paymentId !== paymentId) return false;
    if ((payment.live_mode === true) !== existing.live) return false;
    if (
      existing.paymentStatus === status &&
      existing.statusDetail === detail &&
      (!existing.paymentId || existing.paymentId === paymentId)
    ) {
      return true;
    }
    const updated = await updateOrderPayment({ reference }, status, detail, paymentId);
    if (updated > 0) {
      if (status === "approved" && existing.paymentStatus !== "approved") {
        await notifyPaid(reference);
      }
      return true;
    }
    return false;
  }

  if (paidCents <= 0) return false;

  const payer = record(payment.payer);
  const info = record(payment.additional_info);
  const receiver = record(record(info.shipments).receiver_address);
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
  const address = {
    name,
    cep: text(receiver.zip_code, 8).replace(/\D/g, ""),
    street: text(receiver.street_name, 80),
    number: text(receiver.street_number, 16),
    complement: "",
    district: text(receiver.neighborhood, 60),
    city: text(receiver.city_name ?? receiver.city, 60),
    uf: text(receiver.state_name ?? receiver.state, 2).toUpperCase(),
    whatsapp: "",
  };
  const input = {
    reference,
    paymentId,
    email: text(payer.email, 180).toLowerCase(),
    whatsapp: "",
    name,
    address,
    items: lines,
    subtotalCents,
    discountCents,
    shippingCents,
    shippingName: shippingCents > 0 ? "Frete" : "",
    totalCents,
    paymentStatus: status,
    statusDetail: detail,
    live: payment.live_mode === true,
  };

  try {
    await createOrder(input);
  } catch {
    // Outra requisição pode ter criado o pedido no mesmo instante.
    await updateOrderPayment({ reference }, status, detail, paymentId);
  }
  if (status === "approved") await notifyPaid(reference);
  return true;
}
