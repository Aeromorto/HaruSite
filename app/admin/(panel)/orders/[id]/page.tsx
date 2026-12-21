import Link from "next/link";
import { notFound } from "next/navigation";
import { findOrderById, findShipmentRecord } from "@/app/_lib/store";
import ShippingForm from "../../../_components/shippingForm";
import { PAYMENT_LABEL, SHIPPING_LABEL, brl } from "../../../_components/adminChrome";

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

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await findOrderById(id);
  if (!order) notFound();
  const shipment = await findShipmentRecord(order.reference).catch(() => undefined);
  const items = parseJson<Line[]>(order.itemsJson, []);
  const address = parseJson<Address>(order.addressJson, {});

  return (
    <>
      <Link href="/orders" className="text-sm underline">
        Voltar aos pedidos
      </Link>
      <h1 className="font-[Cormorant_Garamond_Variable] text-5xl">{order.reference}</h1>
      <p className="text-sm">
        {PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}
        {order.statusDetail ? ` · ${order.statusDetail}` : ""}
        {order.live ? " · produção" : " · teste"}
      </p>
      <p className="text-xs">
        Criado em {new Date(order.createdAt).toLocaleString("pt-BR")} · atualizado em{" "}
        {new Date(order.updatedAt).toLocaleString("pt-BR")}
        {order.customerId ? (
          <>
            {" · "}
            <Link href={`/customers/${order.customerId}`} className="underline">
              Ver cliente
            </Link>
          </>
        ) : null}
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
          <div className="mt-3 flex flex-col gap-1 text-sm">
            {order.discountCents > 0 && (
              <p className="flex justify-between">
                <span>Desconto{order.coupon ? ` (${order.coupon})` : ""}</span>
                <span>-{brl(order.discountCents)}</span>
              </p>
            )}
            {order.shippingCents > 0 && (
              <p className="flex justify-between">
                <span>
                  Frete{order.shippingName ? ` · ${order.shippingName}` : ""}
                </span>
                <span>{brl(order.shippingCents)}</span>
              </p>
            )}
            <p className="flex justify-between font-medium">
              <span>Total</span>
              <span>{brl(order.totalCents)}</span>
            </p>
          </div>
        </div>
      </section>
      <p className="text-sm">
        Envio: {SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}
      </p>
      {shipment ? (
        <section className="flex flex-col gap-1 text-sm">
          <h2 className="text-lg">Etiqueta</h2>
          <p>Status: {shipment.status}</p>
          {shipment.tracking ? (
            <p>
              Rastreio:{" "}
              <a
                href={`https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(shipment.tracking)}`}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {shipment.tracking}
              </a>
            </p>
          ) : (
            <p>Rastreio ainda não disponível.</p>
          )}
          {shipment.priceCents != null ? <p>Custo da etiqueta: {brl(shipment.priceCents)}</p> : null}
          <p className="text-xs">
            Atualizado em {new Date(shipment.updatedAt).toLocaleString("pt-BR")} · {shipment.environment}
          </p>
        </section>
      ) : null}
      <ShippingForm id={order.id} current={order.shippingStatus} />
    </>
  );
}
