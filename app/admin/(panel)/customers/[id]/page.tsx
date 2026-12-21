import Link from "next/link";
import { notFound } from "next/navigation";
import { findAdminCustomer, listOrdersByCustomer } from "@/app/_lib/store";
import { PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../../../_components/adminChrome";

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
  const { id } = await params;
  const customer = await findAdminCustomer(id);
  if (!customer) notFound();
  const orders = await listOrdersByCustomer(customer.id);
  const address = parseAddress(customer.addressJson);

  return (
    <>
      <Link href="/customers" className="text-sm underline">
        Voltar aos clientes
      </Link>
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">{customer.name || customer.email}</h1>
      <section className="admin-split text-sm">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg">Contato</h2>
          <p>{customer.email}</p>
          <p>WhatsApp: {customer.whatsapp || "—"}</p>
          <p>Cadastro: {new Date(customer.createdAt).toLocaleString("pt-BR")}</p>
          <p>Atualizado: {new Date(customer.updatedAt).toLocaleString("pt-BR")}</p>
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg">Endereço</h2>
          <p>{address.name || "—"}</p>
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

      <section className="admin-cards">
        <article className="border border-black/10 p-4">
          <p className="text-sm">Pedidos</p>
          <p className="text-3xl">{customer.ordersCount}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Pagos</p>
          <p className="text-3xl">{customer.paidOrders}</p>
        </article>
        <article className="border border-black/10 p-4">
          <p className="text-sm">Total gasto</p>
          <p className="text-3xl">{brl(customer.totalSpentCents)}</p>
        </article>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Pedidos do cliente</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10">
                <th className="py-2 pr-3">Quando</th>
                <th className="py-2 pr-3">Referência</th>
                <th className="py-2 pr-3">Pagamento</th>
                <th className="py-2 pr-3">Envio</th>
                <th className="py-2 pr-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-black/10">
                  <td className="py-2 pr-3">
                    <Link href={`/orders/${order.id}`} className="underline">
                      {new Date(order.createdAt).toLocaleString("pt-BR")}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{order.reference}</td>
                  <td className="py-2 pr-3">{PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}</td>
                  <td className="py-2 pr-3">{SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}</td>
                  <td className="py-2 pr-3">{brl(order.totalCents)}</td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3 text-sm">Nenhum pedido vinculado a este cliente.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
