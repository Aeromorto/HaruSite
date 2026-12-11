import { NextResponse } from "next/server";
import { prisma } from "@/app/_lib/db";
import { credentialState, mpPaymentUrl, mpRequest } from "@/app/_lib/pay";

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
  if (!paymentId) return NextResponse.json({ ok: true });
  const state = credentialState();
  if (!state.token) return NextResponse.json({ ok: true });
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(paymentId), state.token);
    const reference = String(payment.external_reference || "");
    if (!reference.startsWith("haru-")) return NextResponse.json({ ok: true });
    await prisma.order.updateMany({
      where: { OR: [{ paymentId }, { reference }] },
      data: {
        paymentId,
        paymentStatus: String(payment.status || ""),
        statusDetail: String(payment.status_detail || ""),
      },
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(request: Request) {
  return sync(request, {});
}

export async function POST(request: Request) {
  const data = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return sync(request, data && typeof data === "object" ? data : {});
}
