import Link from "next/link";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import { listOrdersPage } from "@/app/_lib/store";
import {
  PAYMENT_LABEL,
  SHIPPING_LABEL,
  brl,
  paymentBadge,
  shippingBadge,
} from "../../_components/adminChrome";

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
  await requireAdmin();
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
          Pedidos
        </h1>
        <a
          href={exportHref}
          className="btn btn-outline btn-sm w-fit border-olive-deep text-xs uppercase tracking-widest text-olive-deep hover:bg-olive-deep hover:text-white"
        >
          Exportar CSV
        </a>
      </div>

      <form
        className="grid grid-cols-1 gap-3 border border-black/10 bg-white/40 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 xl:items-end"
        method="get"
        action="/orders"
      >
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:col-span-2">
          Buscar
          <input
            className="input input-bordered input-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Nome, e-mail, WhatsApp, referência"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          Pagamento
          <select
            className="select select-bordered select-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            name="payment"
            defaultValue={payment}
          >
            <option value="">Todos</option>
            {Object.entries(PAYMENT_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          Envio
          <select
            className="select select-bordered select-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            name="shipping"
            defaultValue={shipping}
          >
            <option value="">Todos</option>
            {Object.entries(SHIPPING_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          De
          <input
            className="input input-bordered input-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            type="date"
            name="from"
            defaultValue={from}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          Até
          <input
            className="input input-bordered input-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            type="date"
            name="to"
            defaultValue={to}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            className="btn btn-sm flex-1 bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest sm:flex-none"
          >
            Filtrar
          </button>
          <Link href="/orders" className="btn btn-ghost btn-sm text-xs uppercase tracking-widest text-muted">
            Limpar
          </Link>
        </div>
      </form>

      <p className="text-sm text-muted">
        {result.total} pedido(s) encontrado(s) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto border border-black/10 bg-white/40">
        <table className="table table-sm w-full min-w-[820px] text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wider text-muted">
              <th className="py-3 pl-4">Quando</th>
              <th>Referência</th>
              <th>Cliente</th>
              <th className="text-right">Total</th>
              <th>Pagamento</th>
              <th className="pr-4">Envio</th>
            </tr>
          </thead>
          <tbody>
            {result.orders.map((order) => (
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
                  {order.whatsapp ? <span className="block text-xs text-muted">{order.whatsapp}</span> : null}
                </td>
                <td className="whitespace-nowrap text-right">{brl(order.totalCents)}</td>
                <td>
                  <span className={paymentBadge(order.paymentStatus)}>
                    {PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}
                  </span>
                </td>
                <td className="pr-4">
                  <span className={shippingBadge(order.shippingStatus)}>
                    {SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}
                  </span>
                </td>
              </tr>
            ))}
            {result.orders.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 pl-4 text-sm text-muted">Nenhum pedido encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {result.pages > 1 && (
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          {result.page > 1 ? (
            <Link href={pageHref(result.page - 1)} className="btn btn-ghost btn-sm text-olive-deep">
              ← Anterior
            </Link>
          ) : <span />}
          <span className="text-muted">Página {result.page} de {result.pages}</span>
          {result.page < result.pages ? (
            <Link href={pageHref(result.page + 1)} className="btn btn-ghost btn-sm text-olive-deep">
              Próxima →
            </Link>
          ) : <span />}
        </nav>
      )}
    </>
  );
}
