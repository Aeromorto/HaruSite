import Link from "next/link";
import { PAYMENT_FILTERS, PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../../_components/adminChrome";

export const dynamic = "force-dynamic";

interface OrderListItem {
  id: string;
  createdAt: Date;
  name: string;
  email: string;
  whatsapp: string;
  totalCents: number;
  paymentStatus: string;
  shippingStatus: string;
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const current = status && PAYMENT_FILTERS.includes(status) ? status : "";
  const orders: OrderListItem[] = [];

  return (
    <>
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Pedidos</h1>
      <nav className="admin-filters">
        {PAYMENT_FILTERS.map((value) => (
          <Link
            key={value || "all"}
            href={value ? `/admin/orders?status=${value}` : "/admin/orders"}
            aria-current={value === current ? "page" : undefined}
          >
            {value ? PAYMENT_LABEL[value] || value : "Todos"}
          </Link>
        ))}
      </nav>
      <p className="text-sm">{orders.length} nesta lista.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10">
              <th className="py-2 pr-3">Quando</th>
              <th className="py-2 pr-3">Cliente</th>
              <th className="py-2 pr-3">Total</th>
              <th className="py-2 pr-3">Pagamento</th>
              <th className="py-2 pr-3">Envio</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-black/10">
                <td className="py-2 pr-3">
                  <Link href={`/admin/orders/${order.id}`} className="underline">
                    {order.createdAt.toLocaleString("pt-BR")}
                  </Link>
                </td>
                <td className="py-2 pr-3">
                  {order.name || "—"}
                  <br />
                  {order.email}
                  {order.whatsapp ? <><br />{order.whatsapp}</> : null}
                </td>
                <td className="py-2 pr-3">{brl(order.totalCents)}</td>
                <td className="py-2 pr-3">{PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}</td>
                <td className="py-2 pr-3">{SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
