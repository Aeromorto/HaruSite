import { NextResponse } from "next/server";
import { credentialState, originOk, PayError, payErrorBody, quoteOrder } from "@/app/_lib/pay";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const data = (await request.json().catch(() => null)) as { items?: unknown; coupon?: unknown } | null;
  if (!data) return NextResponse.json({ ok: false, error: "payer" }, { status: 400 });
  try {
    const state = credentialState();
    const order = quoteOrder(data.items, String(data.coupon || ""), Boolean(state.live));
    return NextResponse.json({
      ok: true,
      subtotal: order.subtotal,
      discount: order.discount,
      total: order.total,
      ...(order.coupon ?? {}),
    });
  } catch (err) {
    if (err instanceof PayError) {
      return NextResponse.json(payErrorBody(err), { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "gateway" }, { status: 500 });
  }
}
