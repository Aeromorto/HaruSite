import { requireAdmin } from "@/app/_lib/requireAdmin";
import {
  countVisitSessions,
  listContactVisits,
  listOrderSummaries,
  listVisitsByKind,
} from "@/app/_lib/store";

export const dynamic = "force-dynamic";

const BOUGHT = new Set(["approved", "authorized"]);

interface CartLine {
  id?: string;
  slug?: string;
  qty?: number;
}

export default async function AnalyticsPage() {
  await requireAdmin();
  const [visitCount, views, carts, orders, contacts] = await Promise.all([
    countVisitSessions(),
    listVisitsByKind("product_view"),
    listVisitsByKind("cart"),
    listOrderSummaries(),
    listContactVisits(),
  ]);

  const bought = new Set(
    orders.filter((order) => order.sessionId && BOUGHT.has(order.paymentStatus)).map((order) => order.sessionId),
  );
  const emailOf = new Map<string, string>();
  const phoneOf = new Map<string, string>();
  for (const row of [...contacts].reverse()) {
    if (row.email) emailOf.set(row.sessionId, row.email);
    if (row.whatsapp) phoneOf.set(row.sessionId, row.whatsapp);
  }
  for (const order of orders) {
    if (order.email) emailOf.set(order.sessionId, order.email);
    if (order.whatsapp) phoneOf.set(order.sessionId, order.whatsapp);
  }

  const latestCart = new Map<string, CartLine[]>();
  for (const row of carts) {
    if (latestCart.has(row.sessionId)) continue;
    try {
      const parsed = JSON.parse(row.cartJson) as CartLine[];
      latestCart.set(row.sessionId, Array.isArray(parsed) ? parsed : []);
    } catch {
      latestCart.set(row.sessionId, []);
    }
  }
  const abandoned = [...latestCart.entries()].filter(([, lines]) => {
    return lines.some((line) => (line.qty || 0) > 0);
  }).filter(([sessionId]) => !bought.has(sessionId));

  const seen = new Map<string, Set<string>>();
  for (const row of views) {
    const set = seen.get(row.sessionId) || new Set<string>();
    if (row.productId) set.add(row.productId);
    seen.set(row.sessionId, set);
  }
  const looked = [...seen.entries()].filter(([sessionId]) => !bought.has(sessionId));

  return (
    <>
      <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
        Cestas e visitas
      </h1>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Sessões no site</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {visitCount}
          </p>
        </article>
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Cestas sem compra</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {abandoned.length}
          </p>
        </article>
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Viram produto e não compraram</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {looked.length}
          </p>
        </article>
      </section>

      <section className="flex flex-col gap-3 border border-black/10 bg-white/40 p-4 sm:p-5">
        <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
          Produtos deixados na cesta
        </h2>
        <ul className="flex flex-col gap-3 text-sm">
          {abandoned.map(([sessionId, lines]) => (
            <li key={sessionId} className="break-words border-b border-black/10 pb-3 last:border-b-0 last:pb-0">
              <p>{emailOf.get(sessionId) || "sem e-mail"} · {phoneOf.get(sessionId) || "sem WhatsApp"}</p>
              <p className="text-muted">{lines.map((line) => `${line.slug || line.id} × ${line.qty}`).join(", ")}</p>
            </li>
          ))}
          {abandoned.length === 0 && <li className="text-muted">Nenhuma cesta abandonada.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-3 border border-black/10 bg-white/40 p-4 sm:p-5">
        <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
          Quem viu um produto e não comprou
        </h2>
        <ul className="flex flex-col gap-3 text-sm">
          {looked.map(([sessionId, products]) => (
            <li key={sessionId} className="break-words border-b border-black/10 pb-3 last:border-b-0 last:pb-0">
              <p>{emailOf.get(sessionId) || "sem e-mail"} · {phoneOf.get(sessionId) || "sem WhatsApp"}</p>
              <p className="text-muted">{[...products].join(", ")}</p>
            </li>
          ))}
          {looked.length === 0 && <li className="text-muted">Nenhuma visita sem compra.</li>}
        </ul>
      </section>
    </>
  );
}
