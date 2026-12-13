import Link from "next/link";
import { notFound } from "next/navigation";
import ShippingForm from "../../../_components/shippingForm";
import { PAYMENT_LABEL, brl } from "../../../_components/adminChrome";

export const dynamic = "force-dynamic";

interface Line {
  id?: string;
  title?: string;
  quantity?: number;
  unit_price?: number;
}

interface Address {
  name?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  uf?: string;
  whatsapp?: string;
}

interface OrderRecord {
  id: string;
  reference: string;
  paymentStatus: string;
  statusDetail: string;
  live: boolean;
  itemsJson: string;
  addressJson: string;
  name: string;
  email: string;
  whatsapp: string;
  totalCents: number;
  shippingStatus: string;
}

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  void id;
  const order = null as OrderRecord | null;
  if (!order) notFound();
  const items = JSON.parse(order.itemsJson) as Line[];
  const address = JSON.parse(order.addressJson) as Address;

  return (
    <>
      <Link href="/admin/orders" className="text-sm underline">
        Voltar aos pedidos
      </Link>
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">{order.reference}</h1>
      <p className="text-sm">
        {PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}
        {order.statusDetail ? ` · ${order.statusDetail}` : ""}
        {order.live ? " · produção" : " · teste"}
      </p>
      <section className="admin-split">
        <div className="flex flex-col gap-1 text-sm">
          <h2 className="text-lg">Cliente</h2>
          <p>{address.name || order.name}</p>
          <p>{order.email}</p>
          <p>WhatsApp: {order.whatsapp || address.whatsapp || "—"}</p>
          <p>
            {address.street} {address.number}
            {address.complement ? `, ${address.complement}` : ""}
          </p>
          <p>
            {address.district} · {address.city}/{address.uf} · {address.cep}
          </p>
        </div>
        <div>
          <h2 className="mb-2 text-lg">Itens</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {items.map((item, index) => (
              <li key={`${item.id}-${index}`} className="flex justify-between border-b border-black/10 py-1">
                <span>
                  {item.title} × {item.quantity}
                </span>
                <span>{item.unit_price != null ? brl(Math.round(item.unit_price * 100) * (item.quantity || 1)) : ""}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">Total {brl(order.totalCents)}</p>
        </div>
      </section>
      <ShippingForm id={order.id} current={order.shippingStatus} />
    </>
  );
}
