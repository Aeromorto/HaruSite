import Link from "next/link";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import { listCustomersPage } from "@/app/_lib/store";
import { brl } from "../../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const pick = (key: string) => (Array.isArray(sp[key]) ? sp[key][0] : sp[key]) || "";
  const q = pick("q").trim().slice(0, 120);
  const page = Math.max(1, Number.parseInt(pick("page"), 10) || 1);
  const result = await listCustomersPage({ q, page, pageSize: 25 });

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  const exportHref = `/api/admin/export/customers${params.toString() ? `?${params}` : ""}`;
  const pageHref = (target: number) => {
    const next = new URLSearchParams(params);
    if (target > 1) next.set("page", String(target));
    const query = next.toString();
    return query ? `/customers?${query}` : "/customers";
  };

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
          Clientes
        </h1>
        <a
          href={exportHref}
          className="btn btn-outline btn-sm w-fit border-olive-deep text-xs uppercase tracking-widest text-olive-deep hover:bg-olive-deep hover:text-white"
        >
          Exportar CSV
        </a>
      </div>

      <form
        className="flex flex-col gap-3 border border-black/10 bg-white/40 p-4 text-sm sm:flex-row sm:flex-wrap sm:items-end"
        method="get"
        action="/customers"
      >
        <label className="flex w-full flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:max-w-sm">
          Buscar
          <input
            className="input input-bordered input-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Nome, e-mail ou WhatsApp"
          />
        </label>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="btn btn-sm bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest"
          >
            Filtrar
          </button>
          <Link href="/customers" className="btn btn-ghost btn-sm text-xs uppercase tracking-widest text-muted">
            Limpar
          </Link>
        </div>
      </form>

      <p className="text-sm text-muted">
        {result.total} cliente(s) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto border border-black/10 bg-white/40">
        <table className="table table-sm w-full min-w-[820px] text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wider text-muted">
              <th className="py-3 pl-4">Cliente</th>
              <th className="text-right">Pedidos</th>
              <th className="text-right">Pagos</th>
              <th className="text-right">Total gasto</th>
              <th className="hidden md:table-cell">Último pedido</th>
              <th className="hidden pr-4 lg:table-cell">Cadastro</th>
            </tr>
          </thead>
          <tbody>
            {result.customers.map((customer) => (
              <tr key={customer.id} className="border-black/10 hover:bg-cream/40">
                <td className="py-3 pl-4">
                  <Link
                    href={`/customers/${customer.id}`}
                    className="text-olive-deep underline underline-offset-4"
                  >
                    {customer.name || customer.email}
                  </Link>
                  <span className="block text-xs text-muted">{customer.email}</span>
                  {customer.whatsapp ? <span className="block text-xs text-muted">{customer.whatsapp}</span> : null}
                </td>
                <td className="whitespace-nowrap text-right">{customer.ordersCount}</td>
                <td className="whitespace-nowrap text-right">{customer.paidOrders}</td>
                <td className="whitespace-nowrap text-right">{brl(customer.totalSpentCents)}</td>
                <td className="hidden whitespace-nowrap text-muted md:table-cell">
                  {customer.lastOrderAt ? new Date(customer.lastOrderAt).toLocaleString("pt-BR") : "—"}
                </td>
                <td className="hidden whitespace-nowrap pr-4 text-muted lg:table-cell">
                  {new Date(customer.createdAt).toLocaleDateString("pt-BR")}
                </td>
              </tr>
            ))}
            {result.customers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 pl-4 text-sm text-muted">Nenhum cliente encontrado.</td>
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
