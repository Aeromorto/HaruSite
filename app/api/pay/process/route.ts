import { after, NextResponse } from "next/server";
import {
  addressReady,
  cleanAddress,
  credentialState,
  idempotencyKey,
  MP_PAYMENTS,
  mpRequest,
  originOk,
  PayError,
  payErrorBody,
  paymentBody,
  quoteOrder,
} from "@/app/_lib/pay";
import { errorBody, HttpError } from "@/app/_lib/http";
import { currentCustomerSession } from "@/app/_lib/customerSession";
import { createOrder, findOrderByReference } from "@/app/_lib/store";
import { sendOrderEmail } from "@/app/_lib/email";
import {
  catalogQuoteItems,
  quoteSnapshot,
  selectedShipping,
} from "@/app/_lib/shipping";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`pay-process:${clientIp(request)}`, 20, 10 * 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const session = await currentCustomerSession().catch(() => null);
  if (!session) {
    return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
  }
  const customer = session.customer;
  const data = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) return NextResponse.json({ ok: false, error: "payer" }, { status: 400 });

  const state = credentialState();
  if (!state.ok) {
    return NextResponse.json({ ok: false, error: state.error }, { status: 503 });
  }

  const reference = `haru-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const notice = state.publicBase ? `${state.publicBase}/api/pay/webhook` : "";
  try {
    const address = cleanAddress({
      ...(data.address && typeof data.address === "object" ? data.address : {}),
      whatsapp: data.whatsapp,
    });
    if (!address.whatsapp) {
      address.whatsapp = String(data.whatsapp || "").replace(/\D/g, "").slice(0, 15);
    }
    if (!addressReady(address)) throw new PayError("address");

    // O frete é recotado aqui. O preço e o serviço vêm do CEP confirmado no
    // endereço, nunca de um valor de frete enviado pelo navegador.
    const shippingInput =
      data.shipping && typeof data.shipping === "object"
        ? (data.shipping as Record<string, unknown>)
        : {};
    const serviceId = String(shippingInput.serviceId || "");
    const base = quoteOrder(data.items, String(data.coupon || ""), state.live);
    // A V7.0 cobra o total do catálogo quando o checkout não escolhe um serviço.
    const rate = serviceId
      ? await selectedShipping(
          address.cep,
          address.uf,
          catalogQuoteItems(base.lines),
          serviceId,
          true,
        )
      : null;
    const snapshot = rate ? quoteSnapshot(rate) : null;

    const order = rate
      ? quoteOrder(data.items, String(data.coupon || ""), state.live, rate.priceCents)
      : base;
    const form =
      data.formData && typeof data.formData === "object"
        ? (data.formData as Record<string, unknown>)
        : {};
    const body = paymentBody(form, order, customer.email, address, reference, notice);
    const payment = await mpRequest(
      "POST",
      MP_PAYMENTS,
      state.token,
      body,
      idempotencyKey(data.idempotencyKey),
    );
    const paymentId = payment.id != null ? String(payment.id) : "";
    try {
      await createOrder({
        reference,
        paymentId,
        email: customer.email,
        whatsapp: address.whatsapp,
        name: address.name,
        address,
        items: order.lines,
        subtotalCents: Math.round(order.subtotal * 100),
        discountCents: Math.round(order.discount * 100),
        shippingCents: order.shipping_cents,
        shippingService: rate?.serviceId || "",
        shippingName: rate ? (rate.company ? `${rate.company} ${rate.name}` : rate.name) : "",
        shippingQuoteJson: snapshot ? JSON.stringify(snapshot) : "",
        totalCents: order.total_cents,
        paymentStatus: String(payment.status || "pending"),
        statusDetail: String(payment.status_detail || ""),
        live: state.live,
        sessionId: String(data.sessionId || "").slice(0, 80),
        coupon: order.coupon?.code || "",
        customerId: customer.id,
      });
    } catch {
      /* o pagamento já existe no Mercado Pago; o painel reconcilia pelo webhook */
    }
    // E-mail é best-effort: não atrasa nem derruba a resposta do checkout.
    const paymentStatus = String(payment.status || "pending");
    after(async () => {
      try {
        const order = await findOrderByReference(reference);
        if (!order) return;
        if (paymentStatus === "approved") {
          await sendOrderEmail("paid", order);
        } else if (paymentStatus === "pending" || paymentStatus === "in_process") {
          await sendOrderEmail("received", order);
        }
      } catch (error) {
        console.error("Falha ao enviar e-mail do pedido:", error);
      }
    });
    return NextResponse.json({
      ok: true,
      id: payment.id ?? null,
      status: payment.status || "",
      status_detail: payment.status_detail || "",
      reference,
      live: state.live,
    });
  } catch (err) {
    // Só o código e o detalhe público do erro: nada do cartão nem do comprador.
    if (err instanceof PayError) {
      console.warn("pay/process recusado:", err.code, err.detail);
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    if (err instanceof HttpError) {
      console.warn("pay/process recusado:", err.status, err.code);
      return NextResponse.json(errorBody(err), { status: err.status });
    }
    console.error("pay/process falhou:", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
