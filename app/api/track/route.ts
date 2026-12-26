import { NextResponse } from "next/server";
import { PRODUCTS } from "@/app/_data/products";
import { analyticsSessionId } from "@/app/_lib/analyticsSession";
import { currentCustomerSession } from "@/app/_lib/customerSession";
import { createVisit, type VisitInput } from "@/app/_lib/store";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

const KINDS = new Set(["visit", "product_view", "cart", "checkout"]);
const PRODUCT_IDS = new Set<string>(PRODUCTS.map((product) => product.id));

interface VisitCartLine {
  id: string;
  slug: string;
  qty: number;
}

function sanitizeCart(raw: unknown): VisitCartLine[] {
  if (!Array.isArray(raw)) return [];
  const bySlug = new Map<string, VisitCartLine>();
  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== "object") continue;
    const src = entry as { slug?: unknown; qty?: unknown };
    const slug = typeof src.slug === "string" ? src.slug : "";
    const product = PRODUCTS.find((item) => item.slug === slug && item.available);
    if (!product) continue;
    const qty = Math.floor(Number(src.qty));
    if (!Number.isFinite(qty) || qty < 1) continue;
    const prior = bySlug.get(product.slug)?.qty || 0;
    bySlug.set(product.slug, {
      id: product.id,
      slug: product.slug,
      qty: Math.min(9, prior + qty),
    });
  }
  return [...bySlug.values()];
}

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const sessionId = analyticsSessionId(request);
  if (!sessionId) return NextResponse.json({ ok: false, error: "session" }, { status: 403 });
  const ipLimited = await rateLimit(`track:${clientIp(request)}`, 120, 60_000);
  if (!ipLimited.ok) return tooManyRequests("rate", ipLimited.retryAfter);
  const sessionLimited = await rateLimit(`track:session:${sessionId}`, 90, 60_000);
  if (!sessionLimited.ok) return tooManyRequests("rate", sessionLimited.retryAfter);

  const data = (await request.json().catch(() => null)) as {
    kind?: unknown;
    productId?: unknown;
    path?: unknown;
    cart?: unknown;
  } | null;
  if (!data || typeof data.kind !== "string" || !KINDS.has(data.kind)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const kind = data.kind as VisitInput["kind"];
  const productId =
    typeof data.productId === "string" && PRODUCT_IDS.has(data.productId) ? data.productId : "";
  const rawPath = typeof data.path === "string" ? data.path : "";
  const path =
    rawPath.startsWith("/") && !/[\u0000-\u001f]/.test(rawPath) ? rawPath.slice(0, 180) : "";
  const cart = sanitizeCart(data.cart);

  // Dados de contato nunca vêm do corpo público: só do cliente autenticado.
  let email = "";
  let whatsapp = "";
  if (kind === "checkout") {
    const session = await currentCustomerSession();
    if (session) {
      email = session.customer.email;
      whatsapp = String(session.customer.whatsapp || "").replace(/\D/g, "").slice(0, 15);
    }
  }

  try {
    await createVisit({
      sessionId,
      kind,
      productId,
      path,
      cart,
      email,
      whatsapp,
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
