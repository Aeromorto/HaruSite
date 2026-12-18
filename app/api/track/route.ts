import { NextResponse } from "next/server";
import { createVisit, type VisitInput } from "@/app/_lib/store";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

const KINDS = new Set(["visit", "product_view", "cart", "checkout"]);

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const limited = await rateLimit(`track:${clientIp(request)}`, 120, 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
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
    await createVisit({
      sessionId,
      kind: data.kind as VisitInput["kind"],
      productId: String(data.productId || "").slice(0, 40),
      path: String(data.path || "").slice(0, 180),
      cart,
      email: String(data.email || "").slice(0, 180),
      whatsapp: String(data.whatsapp || "").replace(/\D/g, "").slice(0, 15),
    });
  } catch (error) {
    // Analítica é best-effort: uma falha de banco não deve aparecer como erro
    // de console no navegador nem interromper a navegação, mas fica visível
    // nos logs do servidor para diagnóstico.
    console.error("Falha ao registrar visita:", error);
    return NextResponse.json({ ok: true }, { status: 202 });
  }
  return NextResponse.json({ ok: true });
}
