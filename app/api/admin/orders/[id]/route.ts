import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { prisma } from "@/app/_lib/db";

const SHIPPING = new Set(["pending", "preparing", "shipped", "delivered", "cancelled"]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { id } = await context.params;
  const data = (await request.json().catch(() => null)) as { shippingStatus?: unknown } | null;
  const shippingStatus = String(data?.shippingStatus || "");
  if (!SHIPPING.has(shippingStatus)) {
    return NextResponse.json({ ok: false, error: "status" }, { status: 400 });
  }
  const order = await prisma.order.update({
    where: { id },
    data: { shippingStatus },
  }).catch(() => null);
  if (!order) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, shippingStatus: order.shippingStatus });
}
