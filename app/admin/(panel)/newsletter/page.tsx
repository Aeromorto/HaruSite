import Link from "next/link";
import { listNewsletterPage, newsletterStatusCounts } from "@/app/_lib/store";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  unsubscribed: "Descadastrado",
};

export default async function NewsletterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (key: string) => (Array.isArray(sp[key]) ? sp[key][0] : sp[key]) || "";
  const q = pick("q").trim().slice(0, 120);
  const status = pick("status");
  const page = Math.max(1, Number.parseInt(pick("page"), 10) || 1);
  const [result, counts] = await Promise.all([
    listNewsletterPage({ q, status, page, pageSize: 50 }),
    newsletterStatusCounts(),
  ]);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  const exportHref = `/api/admin/export/newsletter${params.toString() ? `?${params}` : ""}`;
  const pageHref = (target: number) => {
    const next = new URLSearchParams(params);
    if (target > 1) next.set("page", String(target));
    const query = next.toString();
    return query ? `/newsletter?${query}` : "/newsletter";
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">Newsletter</h1>
        <a href={exportHref} className="text-sm underline">
          Exportar CSV
        </a>
      </div>

      <section className="admin-cards">
        {Object.entries(STATUS_LABEL).map(([key, label]) => (
          <article key={key} className="border border-black/10 p-4">
            <p className="text-sm">{label}</p>
            <p className="text-3xl">{counts[key] || 0}</p>
          </article>
        ))}
      </section>

      <form className="admin-filters flex flex-wrap items-end gap-3 text-sm" method="get" action="/newsletter">
        <label className="flex flex-col gap-1">
          Buscar
          <input
            className="input input-bordered input-sm bg-white"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="E-mail"
          />
        </label>
        <label className="flex flex-col gap-1">
          Status
          <select className="select select-bordered select-sm bg-white" name="status" defaultValue={status}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-sm bg-olive-deep text-white">
          Filtrar
        </button>
        <Link href="/newsletter" className="text-sm underline">
          Limpar
        </Link>
      </form>

      <p className="text-sm">
        {result.total} inscrição(ões) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10">
              <th className="py-2 pr-3">E-mail</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Idioma</th>
              <th className="py-2 pr-3">Inscrição</th>
              <th className="py-2 pr-3">Confirmação</th>
            </tr>
          </thead>
          <tbody>
            {result.signups.map((signup) => (
              <tr key={signup.id} className="border-b border-black/10">
                <td className="py-2 pr-3">{signup.email}</td>
                <td className="py-2 pr-3">{STATUS_LABEL[signup.status] || signup.status}</td>
                <td className="py-2 pr-3">{signup.lang.toUpperCase()}</td>
                <td className="py-2 pr-3">{new Date(signup.createdAt).toLocaleString("pt-BR")}</td>
                <td className="py-2 pr-3">
                  {signup.confirmedAt ? new Date(signup.confirmedAt).toLocaleString("pt-BR") : "—"}
                </td>
              </tr>
            ))}
            {result.signups.length === 0 && (
              <tr>
                <td colSpan={5} className="py-3 text-sm">Nenhuma inscrição encontrada.</td>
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
