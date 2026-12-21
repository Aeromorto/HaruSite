import Link from "next/link";

export const PAYMENT_LABEL: Record<string, string> = {
  pending: "Pendente",
  in_process: "Em análise",
  in_mediation: "Em mediação",
  approved: "Aprovado",
  authorized: "Autorizado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
  charged_back: "Contestado",
};

export const SHIPPING_LABEL: Record<string, string> = {
  pending: "A enviar",
  preparing: "Em preparo",
  shipped: "Enviado",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

export const PAYMENT_FILTERS = ["", "pending", "in_process", "approved", "rejected", "cancelled", "refunded"];

export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function AdminNav({ siteUrl }: { siteUrl: string }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 px-6 py-4">
      <p className="font-[Cormorant_Garamond_Variable] text-3xl">HARU admin</p>
      <nav className="flex flex-wrap gap-4 text-sm">
        <Link href="/">Resumo</Link>
        <Link href="/orders">Pedidos</Link>
        <Link href="/customers">Clientes</Link>
        <Link href="/newsletter">Newsletter</Link>
        <Link href="/analytics">Cestas e visitas</Link>
        <a href={siteUrl}>Ver a loja</a>
        <form action="/api/admin/logout" method="post">
          <button type="submit" className="underline">
            Sair
          </button>
        </form>
      </nav>
    </header>
  );
}
