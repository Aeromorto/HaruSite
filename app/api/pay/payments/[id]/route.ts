import { NextResponse } from "next/server";
import { credentialState, mpPaymentUrl, mpRequest, PayError, payErrorBody } from "@/app/_lib/pay";
import { reconcilePayment } from "@/app/_lib/orderReconcile";
import { currentCustomerSession } from "@/app/_lib/customerSession";
import { findOrderByPaymentId } from "@/app/_lib/store";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await currentCustomerSession().catch(() => null);
  if (!session) {
    return NextResponse.json({ ok: false, error: "auth" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: "unknown" }, { status: 404, headers: NO_STORE });
  }
  const order = await findOrderByPaymentId(id);
  if (!order || order.customerId !== session.customer.id) {
    return NextResponse.json({ ok: false, error: "unknown" }, { status: 404, headers: NO_STORE });
  }
  const state = credentialState();
  if (!state.token) {
    return NextResponse.json(
      { ok: false, error: state.error || "missing_credentials" },
      { status: 503, headers: NO_STORE },
    );
  }
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(id), state.token);
    if (String(payment.external_reference || "") !== order.reference) {
      return NextResponse.json({ ok: false, error: "unknown" }, { status: 404, headers: NO_STORE });
    }
    const found = await reconcilePayment(payment);
    if (!found) {
      return NextResponse.json({ ok: false, error: "unknown" }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json(
      {
        ok: true,
        id: payment.id,
        status: String(payment.status || ""),
        status_detail: String(payment.status_detail || ""),
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status, headers: NO_STORE });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500, headers: NO_STORE });
  }
}
