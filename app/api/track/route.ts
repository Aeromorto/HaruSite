import { NextResponse } from "next/server";
import { prisma } from "@/app/_lib/db";

const KINDS = new Set(["visit", "product_view", "cart", "checkout"]);

export async function POST(request: Request) {
  const data = (await request.json().catch(() => null)) as {
    sessionId?: unknown;
    kind?: unknown;
    productId?: unknown;
    path?: unknown;
    cart?: unknown;
    email?: unknown;
    whatsapp?: unknown;
  } | null;
  if (!data || typeof data.kind !== "string" || !KINDS.has(data.kind)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const sessionId = String(data.sessionId || "").slice(0, 80);
  if (!sessionId) return NextResponse.json({ ok: false }, { status: 400 });
  const cart = Array.isArray(data.cart) ? data.cart.slice(0, 20) : [];
  try {
    await prisma.visit.create({
      data: {
        sessionId,
        kind: data.kind,
        productId: String(data.productId || "").slice(0, 40),
        path: String(data.path || "").slice(0, 180),
        cartJson: JSON.stringify(cart).slice(0, 4000),
        email: String(data.email || "").slice(0, 180),
        whatsapp: String(data.whatsapp || "").replace(/\D/g, "").slice(0, 15),
      },
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
