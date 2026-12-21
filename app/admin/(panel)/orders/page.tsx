import Link from "next/link";
import { listOrdersPage } from "@/app/_lib/store";
import { PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../../_components/adminChrome";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanDate(value: string | undefined) {
  return value && DATE_RE.test(value) ? value : "";
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (key: string) => (Array.isArray(sp[key]) ? sp[key][0] : sp[key]) || "";
  const q = pick("q").trim().slice(0, 120);
  const payment = pick("payment");
  const shipping = pick("shipping");
  const from = cleanDate(pick("from"));
  const to = cleanDate(pick("to"));
  const page = Math.max(1, Number.parseInt(pick("page"), 10) || 1);

  const result = await listOrdersPage({
    q,
    paymentStatus: payment,
    shippingStatus: shipping,
    from,
    to,
    page,
    pageSize: 25,
  });

  const filterParams = new URLSearchParams();
  if (q) filterParams.set("q", q);
  if (payment) filterParams.set("payment", payment);
  if (shipping) filterParams.set("shipping", shipping);
  if (from) filterParams.set("from", from);
  if (to) filterParams.set("to", to);
  const exportHref = `/api/admin/export/orders${filterParams.toString() ? `?${filterParams}` : ""}`;

  const pageHref = (target: number) => {
    const params = new URLSearchParams(filterParams);
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `/orders?${query}` : "/orders";
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Pedidos</h1>
        <a href={exportHref} className="text-sm underline">
          Exportar CSV
        </a>
      </div>

      <form className="admin-filters flex flex-wrap items-end gap-3 text-sm" method="get" action="/orders">
        <label className="flex flex-col gap-1">
          Buscar
          <input
            className="input input-bordered input-sm bg-white"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Nome, e-mail, WhatsApp, referência"
          />
        </label>
        <label className="flex flex-col gap-1">
          Pagamento
          <select className="select select-bordered select-sm bg-white" name="payment" defaultValue={payment}>
            <option value="">Todos</option>
            {Object.entries(PAYMENT_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Envio
          <select className="select select-bordered select-sm bg-white" name="shipping" defaultValue={shipping}>
            <option value="">Todos</option>
            {Object.entries(SHIPPING_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          De
          <input className="input input-bordered input-sm bg-white" type="date" name="from" defaultValue={from} />
        </label>
        <label className="flex flex-col gap-1">
          Até
          <input className="input input-bordered input-sm bg-white" type="date" name="to" defaultValue={to} />
        </label>
        <button type="submit" className="btn btn-sm bg-olive-deep text-white">
          Filtrar
        </button>
        <Link href="/orders" className="text-sm underline">
          Limpar
        </Link>
      </form>

      <p className="text-sm">
        {result.total} pedido(s) encontrado(s) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10">
              <th className="py-2 pr-3">Quando</th>
              <th className="py-2 pr-3">Referência</th>
              <th className="py-2 pr-3">Cliente</th>
              <th className="py-2 pr-3">Total</th>
              <th className="py-2 pr-3">Pagamento</th>
              <th className="py-2 pr-3">Envio</th>
            </tr>
          </thead>
          <tbody>
            {result.orders.map((order) => (
              <tr key={order.id} className="border-b border-black/10">
                <td className="py-2 pr-3">
                  <Link href={`/orders/${order.id}`} className="underline">
                    {new Date(order.createdAt).toLocaleString("pt-BR")}
                  </Link>
                </td>
                <td className="py-2 pr-3">{order.reference}</td>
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
            {result.orders.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-sm">Nenhum pedido encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {result.pages > 1 && (
        <nav className="flex items-center gap-4 text-sm">
          {result.page > 1 ? (
            <Link href={pageHref(result.page - 1)} className="underline">← Anterior</Link>
          ) : null}
          <span>Página {result.page} de {result.pages}</span>
          {result.page < result.pages ? (
            <Link href={pageHref(result.page + 1)} className="underline">Próxima →</Link>
          ) : null}
        </nav>
      )}
    </>
  );
}
