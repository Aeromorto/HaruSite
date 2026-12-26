import Link from "next/link";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import { listNewsletterPage, newsletterStatusCounts } from "@/app/_lib/store";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  unsubscribed: "Descadastrado",
};

const STATUS_BADGE: Record<string, string> = {
  pending: "badge-warning",
  confirmed: "badge-success",
  unsubscribed: "badge-neutral",
};

export default async function NewsletterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
          Newsletter
        </h1>
        <a
          href={exportHref}
          className="btn btn-outline btn-sm w-fit border-olive-deep text-xs uppercase tracking-widest text-olive-deep hover:bg-olive-deep hover:text-white"
        >
          Exportar CSV
        </a>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Object.entries(STATUS_LABEL).map(([key, label]) => (
          <article key={key} className="border border-black/10 bg-white/50 p-4 sm:p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-muted">{label}</p>
            <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
              {counts[key] || 0}
            </p>
          </article>
        ))}
      </section>

      <form
        className="flex flex-col gap-3 border border-black/10 bg-white/40 p-4 text-sm sm:flex-row sm:flex-wrap sm:items-end"
        method="get"
        action="/newsletter"
      >
        <label className="flex w-full flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:max-w-sm">
          Buscar
          <input
            className="input input-bordered input-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="E-mail"
          />
        </label>
        <label className="flex w-full flex-col gap-1 text-xs uppercase tracking-wider text-muted sm:w-auto">
          Status
          <select
            className="select select-bordered select-sm w-full bg-white/80 text-sm normal-case tracking-normal text-text sm:w-auto"
            name="status"
            defaultValue={status}
          >
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="btn btn-sm bg-olive-deep text-xs font-light uppercase tracking-widest text-white hover:bg-forest"
          >
            Filtrar
          </button>
          <Link href="/newsletter" className="btn btn-ghost btn-sm text-xs uppercase tracking-widest text-muted">
            Limpar
          </Link>
        </div>
      </form>

      <p className="text-sm text-muted">
        {result.total} inscrição(ões) · página {result.page} de {result.pages}
      </p>

      <div className="overflow-x-auto border border-black/10 bg-white/40">
        <table className="table table-sm w-full min-w-[700px] text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wider text-muted">
              <th className="py-3 pl-4">E-mail</th>
              <th>Status</th>
              <th>Idioma</th>
              <th>Inscrição</th>
              <th className="pr-4">Confirmação</th>
            </tr>
          </thead>
          <tbody>
            {result.signups.map((signup) => (
              <tr key={signup.id} className="border-black/10 hover:bg-cream/40">
                <td className="py-3 pl-4">{signup.email}</td>
                <td>
                  <span className={`badge badge-sm whitespace-nowrap ${STATUS_BADGE[signup.status] || "badge-ghost"}`}>
                    {STATUS_LABEL[signup.status] || signup.status}
                  </span>
                </td>
                <td>{signup.lang.toUpperCase()}</td>
                <td className="whitespace-nowrap text-muted">
                  {new Date(signup.createdAt).toLocaleString("pt-BR")}
                </td>
                <td className="whitespace-nowrap pr-4 text-muted">
                  {signup.confirmedAt ? new Date(signup.confirmedAt).toLocaleString("pt-BR") : "—"}
                </td>
              </tr>
            ))}
            {result.signups.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 pl-4 text-sm text-muted">Nenhuma inscrição encontrada.</td>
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
