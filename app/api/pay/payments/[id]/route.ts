import { NextResponse } from "next/server";
import { prisma } from "@/app/_lib/db";
import { credentialState, mpPaymentUrl, mpRequest, originOk, PayError, payErrorBody } from "@/app/_lib/pay";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: "unknown" }, { status: 404 });
  }
  const known = await prisma.order.findFirst({ where: { paymentId: id } });
  if (!known) return NextResponse.json({ ok: false, error: "unknown" }, { status: 404 });
  const state = credentialState();
  if (!state.token) {
    return NextResponse.json({ ok: false, error: state.error || "missing_credentials" }, { status: 503 });
  }
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(id), state.token);
    const status = String(payment.status || "");
    const detail = String(payment.status_detail || "");
    await prisma.order.update({
      where: { id: known.id },
      data: { paymentStatus: status, statusDetail: detail },
    });
    return NextResponse.json({ ok: true, id: payment.id, status, status_detail: detail });
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
