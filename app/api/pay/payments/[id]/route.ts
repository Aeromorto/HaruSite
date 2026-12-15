import { NextResponse } from "next/server";
import { credentialState, mpPaymentUrl, mpRequest, originOk, PayError, payErrorBody } from "@/app/_lib/pay";
import { reconcilePayment } from "@/app/_lib/orderReconcile";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: "unknown" }, { status: 404 });
  }
  const state = credentialState();
  if (!state.token) {
    return NextResponse.json({ ok: false, error: state.error || "missing_credentials" }, { status: 503 });
  }
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(id), state.token);
    const found = await reconcilePayment(payment);
    if (!found) return NextResponse.json({ ok: false, error: "unknown" }, { status: 404 });
    return NextResponse.json({
      ok: true,
      id: payment.id,
      status: String(payment.status || ""),
      status_detail: String(payment.status_detail || ""),
    });
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
