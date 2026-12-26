import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import { findAdminCustomer, listOrdersByCustomer } from "@/app/_lib/store";
import {
  PAYMENT_LABEL,
  SHIPPING_LABEL,
  brl,
  paymentBadge,
  shippingBadge,
} from "../../../_components/adminChrome";

export const dynamic = "force-dynamic";

function parseAddress(value: string) {
  try {
    const parsed = JSON.parse(value) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const customer = await findAdminCustomer(id);
  if (!customer) notFound();
  const orders = await listOrdersByCustomer(customer.id);
  const address = parseAddress(customer.addressJson);

  return (
    <>
      <Link href="/customers" className="btn btn-ghost btn-sm -ml-3 w-fit text-xs uppercase tracking-widest text-muted">
        ← Voltar aos clientes
      </Link>

      <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
        {customer.name || customer.email}
      </h1>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">Contato</h2>
          <p>{customer.email}</p>
          <p>WhatsApp: {customer.whatsapp || "—"}</p>
          <p className="text-muted">Cadastro: {new Date(customer.createdAt).toLocaleString("pt-BR")}</p>
          <p className="text-muted">Atualizado: {new Date(customer.updatedAt).toLocaleString("pt-BR")}</p>
        </div>
        <div className="flex flex-col gap-2 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">Endereço</h2>
          <p className="font-medium">{customer.name || "—"}</p>
          <p>
            {address.street || ""} {address.number || ""}
            {address.complement ? `, ${address.complement}` : ""}
          </p>
          <p>
            {address.district || ""}
            {address.city ? ` · ${address.city}/${address.uf || ""}` : ""}
          </p>
          <p>{address.cep || ""}</p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Pedidos</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {customer.ordersCount}
          </p>
        </article>
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Pagos</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {customer.paidOrders}
          </p>
        </article>
        <article className="border border-black/10 bg-white/50 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-muted">Total gasto</p>
          <p className="mt-2 font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-4xl">
            {brl(customer.totalSpentCents)}
          </p>
        </article>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
          Pedidos do cliente
        </h2>
        <div className="overflow-x-auto border border-black/10 bg-white/40">
          <table className="table table-sm w-full min-w-[720px] text-left">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-muted">
                <th className="py-3 pl-4">Quando</th>
                <th>Referência</th>
                <th>Pagamento</th>
                <th>Envio</th>
                <th className="pr-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-black/10 hover:bg-cream/40">
                  <td className="whitespace-nowrap py-3 pl-4">
                    <Link href={`/orders/${order.id}`} className="text-olive-deep underline underline-offset-4">
                      {new Date(order.createdAt).toLocaleString("pt-BR")}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{order.reference}</td>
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
              {orders.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 pl-4 text-sm text-muted">
                    Nenhum pedido vinculado a este cliente.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
