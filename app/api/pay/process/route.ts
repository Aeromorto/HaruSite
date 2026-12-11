import { NextResponse } from "next/server";
import { prisma } from "@/app/_lib/db";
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

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const data = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) return NextResponse.json({ ok: false, error: "payer" }, { status: 400 });

  const state = credentialState();
  if (!state.ok) {
    return NextResponse.json({ ok: false, error: state.error }, { status: 503 });
  }

  const reference = `haru-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const notice = state.publicBase ? `${state.publicBase}/api/pay/webhook` : "";
  try {
    const order = quoteOrder(data.items, String(data.coupon || ""), state.live);
    const address = cleanAddress({
      ...(data.address && typeof data.address === "object" ? data.address : {}),
      whatsapp: data.whatsapp,
    });
    if (!address.whatsapp) {
      address.whatsapp = String(data.whatsapp || "").replace(/\D/g, "").slice(0, 15);
    }
    if (!addressReady(address)) throw new PayError("address");
    const form = data.formData && typeof data.formData === "object" ? (data.formData as Record<string, unknown>) : {};
    const body = paymentBody(form, order, String(data.email || ""), address, reference, notice);
    const payment = await mpRequest(
      "POST",
      MP_PAYMENTS,
      state.token,
      body,
      idempotencyKey(data.idempotencyKey),
    );
    const paymentId = payment.id != null ? String(payment.id) : "";
    const payer = body.payer && typeof body.payer === "object" ? (body.payer as { email?: string }) : {};
    try {
      await prisma.order.create({
        data: {
          reference,
          paymentId: paymentId || null,
          email: String(payer.email || data.email || "").toLowerCase(),
          whatsapp: address.whatsapp,
          name: address.name,
          addressJson: JSON.stringify(address),
          itemsJson: JSON.stringify(order.lines),
          totalCents: order.total_cents,
          paymentStatus: String(payment.status || "pending"),
          statusDetail: String(payment.status_detail || ""),
          live: state.live,
          sessionId: String(data.sessionId || "").slice(0, 80),
          coupon: order.coupon?.code || "",
        },
      });
    } catch {
      /* o pagamento já existe no Mercado Pago; o painel pode reconciliar pelo webhook */
    }
    return NextResponse.json({
      ok: true,
      id: payment.id ?? null,
      status: payment.status || "",
      status_detail: payment.status_detail || "",
      reference,
      live: state.live,
    });
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
