import { NextResponse } from "next/server";
import { credentialState, mpPaymentUrl, mpRequest, originOk, PayError, payErrorBody } from "@/app/_lib/pay";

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
    const reference = String(payment.external_reference || "");
    if (!reference.startsWith("haru-")) {
      return NextResponse.json({ ok: false, error: "unknown" }, { status: 404 });
    }
    const status = String(payment.status || "");
    const detail = String(payment.status_detail || "");
    return NextResponse.json({ ok: true, id: payment.id, status, status_detail: detail });
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
