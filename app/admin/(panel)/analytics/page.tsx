import { prisma } from "@/app/_lib/db";

export const dynamic = "force-dynamic";

const OPEN = new Set(["approved", "authorized", "pending", "in_process", "in_mediation"]);

interface CartLine {
  id?: string;
  slug?: string;
  qty?: number;
}

export default async function AnalyticsPage() {
  const [visits, views, carts, orders, contacts] = await Promise.all([
    prisma.visit.findMany({ where: { kind: "visit" }, distinct: ["sessionId"], select: { sessionId: true } }),
    prisma.visit.findMany({ where: { kind: "product_view" }, orderBy: { createdAt: "desc" }, take: 5000 }),
    prisma.visit.findMany({ where: { kind: "cart" }, orderBy: { createdAt: "desc" }, take: 5000 }),
    prisma.order.findMany({ select: { sessionId: true, paymentStatus: true, email: true, whatsapp: true } }),
    prisma.visit.findMany({
      where: { OR: [{ email: { not: "" } }, { whatsapp: { not: "" } }] },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
  ]);

  const bought = new Set(orders.filter((order) => OPEN.has(order.paymentStatus)).map((order) => order.sessionId));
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
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Cestas e visitas</h1>
      <section className="grid gap-4 sm:grid-cols-3">
        <article className="border border-black/10 p-4">
          <p className="text-sm">Sessões no site</p>
          <p className="text-3xl">{visits.length}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Cestas sem compra</p>
          <p className="text-3xl">{abandoned.length}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Viram produto e não compraram</p>
          <p className="text-3xl">{looked.length}</p>
        </article>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Produtos deixados na cesta</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {abandoned.map(([sessionId, lines]) => (
            <li key={sessionId} className="border-b border-black/10 pb-2">
              <p>{emailOf.get(sessionId) || "sem e-mail"} · {phoneOf.get(sessionId) || "sem WhatsApp"}</p>
              <p>{lines.map((line) => `${line.slug || line.id} × ${line.qty}`).join(", ")}</p>
            </li>
          ))}
          {abandoned.length === 0 && <li>Nenhuma cesta abandonada.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Quem viu um produto e não comprou</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {looked.map(([sessionId, products]) => (
            <li key={sessionId} className="border-b border-black/10 pb-2">
              <p>{emailOf.get(sessionId) || "sem e-mail"} · {phoneOf.get(sessionId) || "sem WhatsApp"}</p>
              <p>{[...products].join(", ")}</p>
            </li>
          ))}
          {looked.length === 0 && <li>Nenhuma visita sem compra.</li>}
        </ul>
      </section>
    </>
  );
}
