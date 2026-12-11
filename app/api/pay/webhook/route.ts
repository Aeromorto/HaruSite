import { NextResponse } from "next/server";
import { prisma } from "@/app/_lib/db";
import { credentialState, mpPaymentUrl, mpRequest, webhookTrusted } from "@/app/_lib/pay";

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
  if (!webhookTrusted(request)) return NextResponse.json({ ok: false }, { status: 401 });
  const state = credentialState();
  if (!state.token) return NextResponse.json({ ok: true });
  try {
    const payment = await mpRequest("GET", mpPaymentUrl(paymentId), state.token);
    const reference = String(payment.external_reference || "");
    if (!reference.startsWith("haru-")) return NextResponse.json({ ok: true });
    const status = {
      paymentId,
      paymentStatus: String(payment.status || ""),
      statusDetail: String(payment.status_detail || ""),
    };
    const updated = await prisma.order.updateMany({
      where: { OR: [{ paymentId }, { reference }] },
      data: status,
    });
    if (updated.count === 0) {
      const payer = payment.payer && typeof payment.payer === "object" ? (payment.payer as { email?: string }) : {};
      const info = payment.additional_info && typeof payment.additional_info === "object"
        ? (payment.additional_info as { items?: unknown })
        : {};
      const amount = Number(payment.transaction_amount);
      await prisma.order.create({
        data: {
          reference,
          paymentId,
          email: String(payer.email || "").toLowerCase(),
          addressJson: "{}",
          itemsJson: JSON.stringify(Array.isArray(info.items) ? info.items : []),
          totalCents: Number.isFinite(amount) ? Math.round(amount * 100) : 0,
          paymentStatus: status.paymentStatus,
          statusDetail: status.statusDetail,
          live: state.live,
        },
      }).catch(() => prisma.order.updateMany({
        where: { reference },
        data: status,
      }));
    }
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
