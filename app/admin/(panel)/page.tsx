import Link from "next/link";
import {
  countVisitSessions,
  getOrderStats,
  listOrdersPage,
} from "@/app/_lib/store";
import { PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const [stats, latest, visitCount] = await Promise.all([
    getOrderStats(),
    listOrdersPage({ pageSize: 8 }),
    countVisitSessions(),
  ]);
  const ticket = stats.paidCount > 0 ? Math.round(stats.paidCents / stats.paidCount) : 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Resumo</h1>
        <Link href="/orders" className="text-sm underline">
          Ver todos os pedidos
        </Link>
      </div>

      <section className="admin-cards">
        <article className="border border-black/10 p-4">
          <p className="text-sm">Aprovado neste mês</p>
          <p className="text-3xl">{brl(stats.monthPaidCents)}</p>
          <p className="text-xs">{stats.monthPaidCount} pedido(s)</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Aguardando pagamento</p>
          <p className="text-3xl">{stats.pendingPayment}</p>
          <Link href="/orders?payment=pending" className="text-xs underline">
            Ver pedidos
          </Link>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Pagos para enviar</p>
          <p className="text-3xl">{stats.toShip}</p>
          <Link href="/orders?payment=approved&shipping=pending" className="text-xs underline">
            Ver pedidos
          </Link>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Ticket médio</p>
          <p className="text-3xl">{brl(ticket)}</p>
          <p className="text-xs">{stats.paidCount} pedido(s) pagos</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Sessões que abriram o site</p>
          <p className="text-3xl">{visitCount}</p>
          <Link href="/analytics" className="text-xs underline">
            Cestas e visitas
          </Link>
        </article>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Últimos pedidos</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10">
                <th className="py-2 pr-3">Quando</th>
                <th className="py-2 pr-3">Referência</th>
                <th className="py-2 pr-3">Cliente</th>
                <th className="py-2 pr-3">Pagamento</th>
                <th className="py-2 pr-3">Envio</th>
                <th className="py-2 pr-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {latest.orders.map((order) => (
                <tr key={order.id} className="border-b border-black/10">
                  <td className="py-2 pr-3">
                    <Link href={`/orders/${order.id}`} className="underline">
                      {new Date(order.createdAt).toLocaleString("pt-BR")}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{order.reference}</td>
                  <td className="py-2 pr-3">
                    {order.name || "—"}
                    {order.email ? <><br />{order.email}</> : null}
                  </td>
                  <td className="py-2 pr-3">{PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}</td>
                  <td className="py-2 pr-3">{SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}</td>
                  <td className="py-2 pr-3">{brl(order.totalCents)}</td>
                </tr>
              ))}
              {latest.orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-3 text-sm">Nenhum pedido ainda.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-split">
        <div>
          <h2 className="mb-3 text-lg">Por pagamento</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {stats.byPayment.map((row) => (
              <li key={row.status} className="flex justify-between border-b border-black/10 py-1">
                <Link href={`/orders?payment=${row.status}`}>{PAYMENT_LABEL[row.status] || row.status}</Link>
                <span>{row.count}</span>
              </li>
            ))}
            {stats.byPayment.length === 0 && <li>Nenhum pedido ainda.</li>}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-lg">Por envio</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {stats.byShipping.map((row) => (
              <li key={row.status} className="flex justify-between border-b border-black/10 py-1">
                <Link href={`/orders?shipping=${row.status}`}>
                  {SHIPPING_LABEL[row.status] || row.status}
                </Link>
                <span>{row.count}</span>
              </li>
            ))}
            {stats.byShipping.length === 0 && <li>Nenhum pedido ainda.</li>}
          </ul>
        </div>
      </section>
    </>
  );
}
