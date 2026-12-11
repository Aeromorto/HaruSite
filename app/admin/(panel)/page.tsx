import Link from "next/link";
import { prisma } from "@/app/_lib/db";
import { PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const [orders, visits] = await Promise.all([
    prisma.order.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.visit.findMany({ where: { kind: "visit" }, distinct: ["sessionId"], select: { sessionId: true } }),
  ]);
  const byPayment = new Map<string, number>();
  const byShipping = new Map<string, number>();
  let cents = 0;
  for (const order of orders) {
    byPayment.set(order.paymentStatus, (byPayment.get(order.paymentStatus) || 0) + 1);
    byShipping.set(order.shippingStatus, (byShipping.get(order.shippingStatus) || 0) + 1);
    if (order.paymentStatus === "approved" || order.paymentStatus === "authorized") cents += order.totalCents;
  }

  return (
    <>
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Resumo</h1>
      <section className="grid gap-4 sm:grid-cols-3">
        <article className="border border-black/10 p-4">
          <p className="text-sm">Pedidos</p>
          <p className="text-3xl">{orders.length}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Aprovado</p>
          <p className="text-3xl">{brl(cents)}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Sessões que abriram o site</p>
          <p className="text-3xl">{visits.length}</p>
        </article>
      </section>
      <section className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="mb-3 text-lg">Por pagamento</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {[...byPayment.entries()].map(([status, count]) => (
              <li key={status} className="flex justify-between border-b border-black/10 py-1">
                <Link href={`/admin/orders?status=${status}`}>{PAYMENT_LABEL[status] || status}</Link>
                <span>{count}</span>
              </li>
            ))}
            {byPayment.size === 0 && <li>Nenhum pedido ainda.</li>}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-lg">Por envio</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {[...byShipping.entries()].map(([status, count]) => (
              <li key={status} className="flex justify-between border-b border-black/10 py-1">
                <span>{SHIPPING_LABEL[status] || status}</span>
                <span>{count}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
