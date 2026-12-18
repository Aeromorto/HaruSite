import { NextResponse } from "next/server";
import { credentialState, mpPaymentUrl, mpRequest, webhookTrusted } from "@/app/_lib/pay";
import { reconcilePayment } from "@/app/_lib/orderReconcile";

const NO_STORE = { "Cache-Control": "no-store" };

function paymentIdFrom(request: Request, data: Record<string, unknown>) {
  const url = new URL(request.url);
  for (const key of ["data.id", "id"]) {
    const value = url.searchParams.get(key);
    const digits = String(value || "").replace(/\D/g, "");
    if (digits) return digits;
  }
  const nested = data.data;
  if (nested && typeof nested === "object" && "id" in nested) {
    return String((nested as { id?: unknown }).id || "").replace(/\D/g, "");
  }
  if (data.id != null && typeof data.id !== "object") {
    return String(data.id).replace(/\D/g, "");
  }
  return "";
}

async function sync(request: Request, data: Record<string, unknown>) {
  const paymentId = paymentIdFrom(request, data);
  if (!paymentId) return NextResponse.json({ ok: true }, { headers: NO_STORE });
  if (!webhookTrusted(request)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE });
  }
  const state = credentialState();
  if (!state.token) return NextResponse.json({ ok: true }, { headers: NO_STORE });
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(paymentId), state.token);
    await reconcilePayment(payment);
  } catch {
    return NextResponse.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export async function GET(request: Request) {
  return sync(request, {});
}

export async function POST(request: Request) {
  const data = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return sync(request, data && typeof data === "object" ? data : {});
}
