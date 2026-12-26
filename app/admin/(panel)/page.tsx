import Link from "next/link";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import {
  countVisitSessions,
  getOrderStats,
  listOrdersPage,
} from "@/app/_lib/store";
import {
  PAYMENT_LABEL,
  SHIPPING_LABEL,
  brl,
  paymentBadge,
  shippingBadge,
} from "../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireAdmin();
  const [stats, latest, visitCount] = await Promise.all([
    getOrderStats(),
    listOrdersPage({ pageSize: 8 }),
    countVisitSessions(),
  ]);
  const ticket = stats.paidCount > 0 ? Math.round(stats.paidCents / stats.paidCount) : 0;

  const cards = [
    {
      label: "Aprovado neste mês",
      value: brl(stats.monthPaidCents),
      note: `${stats.monthPaidCount} pedido(s)`,
    },
    {
      label: "Aguardando pagamento",
      value: String(stats.pendingPayment),
      href: "/orders?payment=pending",
      linkLabel: "Ver pedidos",
    },
    {
      label: "Pagos para enviar",
      value: String(stats.toShip),
      href: "/orders?payment=approved&shipping=pending",
      linkLabel: "Ver pedidos",
    },
    {
      label: "Ticket médio",
      value: brl(ticket),
      note: `${stats.paidCount} pedido(s) pagos`,
    },
    {
      label: "Sessões que abriram o site",
      value: String(visitCount),
      href: "/analytics",
      linkLabel: "Cestas e visitas",
    },
  ];

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
          Resumo
        </h1>
        <Link
          href="/orders"
          className="btn btn-outline btn-sm w-fit border-olive-deep text-xs uppercase tracking-widest text-olive-deep hover:bg-olive-deep hover:text-white"
        >
          Ver todos os pedidos
        </Link>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {cards.map((card) => (
          <article key={card.label} className="flex flex-col border border-black/10 bg-white/50 p-4 sm:p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-muted">{card.label}</p>
            <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
              {card.value}
            </p>
            {card.note ? <p className="mt-1 text-xs text-muted">{card.note}</p> : null}
            {card.href ? (
              <Link href={card.href} className="mt-1 w-fit text-xs text-olive-deep underline underline-offset-4">
                {card.linkLabel}
              </Link>
            ) : null}
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
          Últimos pedidos
        </h2>
        <div className="overflow-x-auto border border-black/10 bg-white/40">
          <table className="table table-sm w-full min-w-[760px] text-left">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-muted">
                <th className="py-3 pl-4">Quando</th>
                <th>Referência</th>
                <th>Cliente</th>
                <th>Pagamento</th>
                <th>Envio</th>
                <th className="pr-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {latest.orders.map((order) => (
                <tr key={order.id} className="border-black/10 hover:bg-cream/40">
                  <td className="whitespace-nowrap py-3 pl-4">
                    <Link href={`/orders/${order.id}`} className="text-olive-deep underline underline-offset-4">
                      {new Date(order.createdAt).toLocaleString("pt-BR")}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{order.reference}</td>
                  <td>
                    {order.name || "—"}
                    {order.email ? <span className="block text-xs text-muted">{order.email}</span> : null}
                  </td>
                  <td>
                    <span className={paymentBadge(order.paymentStatus)}>
                      {PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}
                    </span>
                  </td>
                  <td>
                    <span className={shippingBadge(order.shippingStatus)}>
                      {SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}
                    </span>
                  </td>
                  <td className="whitespace-nowrap pr-4 text-right">{brl(order.totalCents)}</td>
                </tr>
              ))}
              {latest.orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 pl-4 text-sm text-muted">Nenhum pedido ainda.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="border border-black/10 bg-white/40 p-4 sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            Por pagamento
          </h2>
          <ul className="mt-3 flex flex-col text-sm">
            {stats.byPayment.map((row) => (
              <li key={row.status} className="flex items-center justify-between gap-3 border-b border-black/10 py-2 last:border-b-0">
                <Link href={`/orders?payment=${row.status}`} className="text-olive-deep underline underline-offset-4">
                  {PAYMENT_LABEL[row.status] || row.status}
                </Link>
                <span>{row.count}</span>
              </li>
            ))}
            {stats.byPayment.length === 0 && <li className="text-muted">Nenhum pedido ainda.</li>}
          </ul>
        </div>
        <div className="border border-black/10 bg-white/40 p-4 sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            Por envio
          </h2>
          <ul className="mt-3 flex flex-col text-sm">
            {stats.byShipping.map((row) => (
              <li key={row.status} className="flex items-center justify-between gap-3 border-b border-black/10 py-2 last:border-b-0">
                <Link href={`/orders?shipping=${row.status}`} className="text-olive-deep underline underline-offset-4">
                  {SHIPPING_LABEL[row.status] || row.status}
                </Link>
                <span>{row.count}</span>
              </li>
            ))}
            {stats.byShipping.length === 0 && <li className="text-muted">Nenhum pedido ainda.</li>}
          </ul>
        </div>
      </section>
    </>
  );
}
