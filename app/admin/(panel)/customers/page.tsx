import Link from "next/link";
import { listCustomersPage } from "@/app/_lib/store";
import { brl } from "../../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Clientes</h1>
        <a href={exportHref} className="text-sm underline">
          Exportar CSV
        </a>
      </div>

      <form className="admin-filters flex flex-wrap items-end gap-3 text-sm" method="get" action="/customers">
        <label className="flex flex-col gap-1">
          Buscar
          <input
            className="input input-bordered input-sm bg-white"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Nome, e-mail ou WhatsApp"
          />
        </label>
        <button type="submit" className="btn btn-sm bg-olive-deep text-white">
          Filtrar
        </button>
        <Link href="/customers" className="text-sm underline">
          Limpar
        </Link>
      </form>

      <p className="text-sm">
        {result.total} cliente(s) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10">
              <th className="py-2 pr-3">Cliente</th>
              <th className="py-2 pr-3">Pedidos</th>
              <th className="py-2 pr-3">Pagos</th>
              <th className="py-2 pr-3">Total gasto</th>
              <th className="py-2 pr-3">Último pedido</th>
              <th className="py-2 pr-3">Cadastro</th>
            </tr>
          </thead>
          <tbody>
            {result.customers.map((customer) => (
              <tr key={customer.id} className="border-b border-black/10">
                <td className="py-2 pr-3">
                  <Link href={`/customers/${customer.id}`} className="underline">
                    {customer.name || customer.email}
                  </Link>
                  <br />
                  {customer.email}
                  {customer.whatsapp ? <><br />{customer.whatsapp}</> : null}
                </td>
                <td className="py-2 pr-3">{customer.ordersCount}</td>
                <td className="py-2 pr-3">{customer.paidOrders}</td>
                <td className="py-2 pr-3">{brl(customer.totalSpentCents)}</td>
                <td className="py-2 pr-3">
                  {customer.lastOrderAt ? new Date(customer.lastOrderAt).toLocaleString("pt-BR") : "—"}
                </td>
                <td className="py-2 pr-3">{new Date(customer.createdAt).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
            {result.customers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-sm">Nenhum cliente encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {result.pages > 1 && (
        <nav className="flex items-center gap-4 text-sm">
          {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="underline">← Anterior</Link> : null}
          <span>Página {result.page} de {result.pages}</span>
          {result.page < result.pages ? <Link href={pageHref(result.page + 1)} className="underline">Próxima →</Link> : null}
        </nav>
      )}
    </>
  );
}
