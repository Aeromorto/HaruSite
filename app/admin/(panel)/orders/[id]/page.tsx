import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/app/_lib/requireAdmin";
import { findOrderById, findShipmentRecord } from "@/app/_lib/store";
import { environment as shipmentEnvironment } from "@/app/_lib/melhor-envio";
import ShippingForm from "../../../_components/shippingForm";
import ShipmentActions from "../../../_components/shipmentActions";
import InvoiceActions from "../../../_components/invoiceActions";
import { findInvoice, nfeloConfig } from "@/app/_lib/nfelo";
import {
  PAYMENT_LABEL,
  SHIPPING_LABEL,
  brl,
  paymentBadge,
  shippingBadge,
} from "../../../_components/adminChrome";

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

const INVOICE_LABEL: Record<string, string> = {
  queued: "na fila",
  sending: "enviando à SEFAZ",
  authorized: "autorizada",
  rejected: "rejeitada",
  error: "erro",
  cancelled: "cancelada",
};

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const order = await findOrderById(id);
  if (!order) notFound();
  const shipment = await findShipmentRecord(order.reference, shipmentEnvironment()).catch(
    () => undefined,
  );
  const nfe = nfeloConfig();
  const invoice = nfe.ok ? await findInvoice(order.id, nfe.ambiente).catch(() => undefined) : undefined;
  const items = parseJson<Line[]>(order.itemsJson, []);
  const address = parseJson<Address>(order.addressJson, {});

  return (
    <>
      <Link href="/orders" className="btn btn-ghost btn-sm -ml-3 w-fit text-xs uppercase tracking-widest text-muted">
        ← Voltar aos pedidos
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-[Cormorant_Garamond_Variable] text-3xl font-medium text-olive-deep sm:text-5xl">
            {order.reference}
          </h1>
          <span className={paymentBadge(order.paymentStatus)}>
            {PAYMENT_LABEL[order.paymentStatus] || order.paymentStatus}
          </span>
          <span className={shippingBadge(order.shippingStatus)}>
            {SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}
          </span>
          <span className="badge badge-sm badge-ghost whitespace-nowrap">
            {order.live ? "produção" : "teste"}
          </span>
        </div>
        <p className="text-sm text-muted">
          {order.statusDetail ? `${order.statusDetail} · ` : ""}
          Criado em {new Date(order.createdAt).toLocaleString("pt-BR")} · atualizado em{" "}
          {new Date(order.updatedAt).toLocaleString("pt-BR")}
          {order.customerId ? (
            <>
              {" · "}
              <Link href={`/customers/${order.customerId}`} className="text-olive-deep underline underline-offset-4">
                Ver cliente
              </Link>
            </>
          ) : null}
        </p>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">Cliente</h2>
          <p className="font-medium">{address.name || order.name || "—"}</p>
          <p>{order.email}</p>
          <p>WhatsApp: {order.whatsapp || address.whatsapp || "—"}</p>
          <p className="mt-2 text-muted">
            {address.street} {address.number}
            {address.complement ? `, ${address.complement}` : ""}
          </p>
          <p className="text-muted">
            {address.district} · {address.city}/{address.uf} · {address.cep}
          </p>
        </div>

        <div className="flex flex-col gap-2 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            Itens e totais
          </h2>
          <ul className="flex flex-col gap-1">
            {items.map((item, index) => (
              <li key={`${item.id}-${index}`} className="flex justify-between gap-3 border-b border-black/10 py-1.5">
                <span>
                  {item.title} × {item.quantity}
                </span>
                <span className="whitespace-nowrap">
                  {item.unit_price != null ? brl(Math.round(item.unit_price * 100) * (item.quantity || 1)) : ""}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-col gap-1">
            {order.discountCents > 0 && (
              <p className="flex justify-between gap-3">
                <span>Desconto{order.coupon ? ` (${order.coupon})` : ""}</span>
                <span>-{brl(order.discountCents)}</span>
              </p>
            )}
            {order.shippingCents > 0 && (
              <p className="flex justify-between gap-3">
                <span>
                  Frete{order.shippingName ? ` · ${order.shippingName}` : ""}
                </span>
                <span>{brl(order.shippingCents)}</span>
              </p>
            )}
            <p className="flex justify-between gap-3 font-medium text-olive-deep">
              <span>Total</span>
              <span>{brl(order.totalCents)}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            Envio e etiqueta
          </h2>
          <span className={shippingBadge(order.shippingStatus)}>
            {SHIPPING_LABEL[order.shippingStatus] || order.shippingStatus}
          </span>
        </div>
        {shipment ? (
          <div className="flex flex-col gap-1">
            <p>Status da etiqueta: {shipment.status}</p>
            {shipment.tracking ? (
              <p>
                Rastreio:{" "}
                <a
                  href={`https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(shipment.tracking)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-olive-deep underline underline-offset-4"
                >
                  {shipment.tracking}
                </a>
              </p>
            ) : (
              <p className="text-muted">Rastreio ainda não disponível.</p>
            )}
            {shipment.priceCents != null ? <p>Custo da etiqueta: {brl(shipment.priceCents)}</p> : null}
            <p className="text-xs text-muted">
              Atualizado em {new Date(shipment.updatedAt).toLocaleString("pt-BR")} · {shipment.environment}
            </p>
            <div className="mt-2">
              <ShipmentActions
                reference={shipment.reference}
                status={shipment.status}
                hasId={Boolean(shipment.melhorEnvioId)}
              />
            </div>
          </div>
        ) : (
          <p className="text-muted">Nenhuma etiqueta registrada para este pedido.</p>
        )}
        <ShippingForm id={order.id} current={order.shippingStatus} />
      </section>
      <section className="flex flex-col gap-3 border border-black/10 bg-white/40 p-4 text-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            Nota fiscal
          </h2>
          {nfe.ok ? (
            <span className="badge badge-sm badge-ghost whitespace-nowrap">
              {nfe.ambiente === 1 ? "produção" : "homologação"}
            </span>
          ) : null}
        </div>
        {!nfe.ok ? (
          <p className="text-muted">NFelo não configurado (falta NFELO_API_KEY).</p>
        ) : (
          <>
            {invoice ? (
              <div className="flex flex-col gap-1">
                <p>
                  Status: {INVOICE_LABEL[invoice.status] || invoice.status}
                  {invoice.number != null ? ` · nº ${invoice.number}, série ${invoice.serie ?? "—"}` : ""}
                </p>
                {invoice.xMotivo ? (
                  <p className="text-muted">
                    SEFAZ {invoice.cStat}: {invoice.xMotivo}
                  </p>
                ) : null}
                {invoice.accessKey ? <p className="break-all text-xs">Chave: {invoice.accessKey}</p> : null}
                <p className="text-xs text-muted">
                  Atualizado em {new Date(invoice.updatedAt).toLocaleString("pt-BR")} · DANFE e XML no painel do NFelo
                </p>
              </div>
            ) : (
              <p className="text-muted">Nenhuma nota emitida para este pedido.</p>
            )}
            <InvoiceActions
              orderId={order.id}
              status={invoice?.nfeloId ? invoice.status : ""}
              hasDocument={Boolean(order.paymentId)}
            />
          </>
        )}
      </section>
    </>
  );
}
