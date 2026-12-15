import { NextResponse } from "next/server";
import { isAdmin } from "@/app/_lib/adminAuth";
import { updateShippingStatus } from "@/app/_lib/store";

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
  try {
    const updated = await updateShippingStatus(id, shippingStatus);
    if (!updated) return NextResponse.json({ ok: false }, { status: 404 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true, shippingStatus });
}
