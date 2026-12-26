import { db } from "./db";
import { HttpError } from "./http";
import { environment, post, UnknownOutcomeError } from "./melhor-envio";
import {
  detailedQuote,
  parseQuoteSnapshot,
  shippableItems,
  type QuoteItem,
} from "./shipping";
import { findOrderByReference } from "./store";

export interface Recipient {
  name: string;
  document: string;
  companyDocument?: string;
  stateRegister?: string;
  phone?: string;
  email?: string;
  address: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  uf: string;
  cep: string;
}

export interface Shipment {
  reference: string;
  environment: string;
  melhor_envio_id: string | null;
  status: string;
  tracking: string | null;
  price_cents: number | null;
  service_id: string | null;
  quote_cents: number | null;
  cost_diff_cents: number | null;
  cart_expires_at: string | null;
}

interface RemoteStatus {
  status?: string;
  tracking?: string | null;
}

/**
 * Etiquetas. Cada passo é uma chamada administrativa separada, porque comprar
 * gasta saldo da carteira: nada aqui roda sozinho a partir do checkout.
 */
function sender(commercial: boolean) {
  const e = process.env;
  const from = {
    name: e.SHIP_FROM_NAME,
    phone: e.SHIP_FROM_PHONE,
    email: e.SHIP_FROM_EMAIL,
    // A API pede um ou outro: CNPJ para empresa, CPF para pessoa física.
    document: e.SHIP_FROM_COMPANY_DOCUMENT ? undefined : e.SHIP_FROM_DOCUMENT,
    company_document: e.SHIP_FROM_COMPANY_DOCUMENT || undefined,
    // Envio não comercial de PJ deve ir como isento de inscrição estadual.
    state_register: commercial
      ? e.SHIP_FROM_STATE_REGISTER
      : e.SHIP_FROM_COMPANY_DOCUMENT
        ? "ISENTO"
        : undefined,
    address: e.SHIP_FROM_ADDRESS,
    number: e.SHIP_FROM_NUMBER,
    district: e.SHIP_FROM_DISTRICT,
    city: e.SHIP_FROM_CITY,
    state_abbr: e.SHIP_FROM_UF,
    postal_code: e.SHIP_FROM_CEP?.replace(/\D/g, ""),
    country_id: "BR",
  };
  const missing = (
    ["name", "address", "number", "district", "city", "state_abbr", "postal_code"] as const
  ).filter((key) => !from[key]);
  if (missing.length || (!from.document && !from.company_document)) {
    throw new HttpError(503, "config", "Remetente incompleto: confira as variáveis SHIP_FROM_*");
  }
  if (commercial && (!from.company_document || !from.state_register)) {
    throw new HttpError(503, "config", "Configure o CNPJ e a inscrição estadual do remetente");
  }
  return from;
}

/**
 * O sandbox responde 500 a envios dos Correios sem agência; com a agência 1
 * aceita. Em produção a documentação pede para não informar.
 */
function agency(): number | undefined {
  const id = Number(process.env.MELHOR_ENVIO_SANDBOX_AGENCY);
  return environment() === "sandbox" && id > 0 ? id : undefined;
}

export async function findShipment(reference: string): Promise<Shipment> {
  const row = await db.first<Shipment>(
    `SELECT reference,environment,melhor_envio_id,status,tracking,price_cents,
       service_id,quote_cents,cost_diff_cents,cart_expires_at
     FROM shipments WHERE reference=?`,
    [reference],
  );
  if (!row || row.environment !== environment()) {
    throw new HttpError(404, "not_found", "Envio não encontrado");
  }
  return row;
}

function cartExpired(row: Pick<Shipment, "cart_expires_at">): boolean {
  return Boolean(row.cart_expires_at && Date.parse(row.cart_expires_at) <= Date.now());
}

const STATUS_RANK: Record<string, number> = {
  creating: 0,
  unknown: 0,
  pending: 1,
  cart: 1,
  buying: 1.5,
  released: 2,
  generated: 3,
  received: 4,
  posted: 5,
  paused: 5.2,
  suspended: 5.3,
  undelivered: 5.4,
  delivered: 6,
  canceled: 7,
  cancelled: 7,
};

const STATUS_RANK_SQL = `CASE status
  WHEN 'creating' THEN 0 WHEN 'unknown' THEN 0
  WHEN 'pending' THEN 1 WHEN 'cart' THEN 1 WHEN 'buying' THEN 1.5 WHEN 'released' THEN 2
  WHEN 'generated' THEN 3 WHEN 'received' THEN 4 WHEN 'posted' THEN 5
  WHEN 'paused' THEN 5.2 WHEN 'suspended' THEN 5.3 WHEN 'undelivered' THEN 5.4
  WHEN 'delivered' THEN 6 WHEN 'canceled' THEN 7 WHEN 'cancelled' THEN 7
  ELSE 0 END`;

const FINAL_STATUSES = "('delivered','canceled','cancelled')";

async function setStatus(reference: string, status: string, from?: string) {
  const at = new Date().toISOString();
  if (from) {
    const { changes } = await db.run(
      "UPDATE shipments SET status=?,updated_at=? WHERE reference=? AND status=?",
      [status, at, reference, from],
    );
    return changes > 0;
  }
  const rank = STATUS_RANK[status] ?? 0;
  const { changes } = await db.run(
    `UPDATE shipments SET status=?,updated_at=?
     WHERE reference=?
       AND (status=? OR (status NOT IN ${FINAL_STATUSES}
         AND (${STATUS_RANK_SQL}) <= ?))`,
    [status, at, reference, status, rank],
  );
  return changes > 0;
}

export async function createShipment(
  reference: string,
  serviceId: string,
  to: Recipient,
  input: QuoteItem[],
  { invoiceKey, nonCommercial }: { invoiceKey?: string; nonCommercial?: boolean } = {},
) {
  if (invoiceKey && nonCommercial) {
    throw new HttpError(400, "invoice", "Informe nota fiscal ou declaração de conteúdo");
  }
  if (
    !invoiceKey &&
    (nonCommercial === false ||
      (environment() === "production" && !nonCommercial))
  ) {
    throw new HttpError(
      400,
      "invoice",
      "Informe a chave da nota fiscal ou selecione declaração de conteúdo quando aplicável",
    );
  }
  const from = sender(Boolean(invoiceKey));
  const items = await shippableItems(input);
  const order = await findOrderByReference(reference);
  if (!order) throw new HttpError(404, "not_found", "Pedido não encontrado");
  const snapshot = parseQuoteSnapshot(order.shippingQuoteJson);
  const saved =
    snapshot && snapshot.serviceId === serviceId && snapshot.packages.length > 0
      ? snapshot
      : null;
  const rate =
    saved ??
    (await detailedQuote(to.cep, input, true)).find(
      (item) => item.serviceId === serviceId,
    );
  if (!rate) throw new HttpError(400, "service", "Serviço indisponível para este envio");
  // Correios, J&T e Loggi aceitam um volume por etiqueta.
  if (rate.packages.length !== 1) {
    throw new HttpError(400, "volume", "O envio precisa caber em um único volume");
  }
  const box = rate.packages[0];
  const currentEnvironment = environment();
  const existing = await db.first<{
    status: string;
    cart_expires_at: string | null;
    environment: string;
  }>(
    "SELECT status,cart_expires_at,environment FROM shipments WHERE reference=?",
    [reference],
  );
  if (existing) {
    if (existing.environment !== currentEnvironment) {
      throw new HttpError(409, "exists", "Pedido já tem envio em outro ambiente");
    }
    const reusable =
      ["cancelled", "canceled"].includes(existing.status) ||
      (existing.status === "cart" && cartExpired({ cart_expires_at: existing.cart_expires_at }));
    if (!reusable) throw new HttpError(409, "exists", "Pedido já tem envio");
    // Reivindica a linha existente de forma condicional: dois cliques
    // simultâneos não podem apagar/recriar o envio um do outro.
    const at = new Date().toISOString();
    const { changes } = await db.run(
      `UPDATE shipments
       SET environment=?,melhor_envio_id=NULL,status='creating',tracking=NULL,
           price_cents=NULL,service_id=NULL,quote_cents=NULL,cost_diff_cents=NULL,
           cart_expires_at=NULL,updated_at=?
       WHERE reference=? AND environment=?
         AND (status IN ('cancelled','canceled')
           OR (status='cart' AND cart_expires_at IS NOT NULL AND cart_expires_at<=?))`,
      [currentEnvironment, at, reference, currentEnvironment, at],
    );
    if (!changes) throw new HttpError(409, "exists", "Pedido já tem envio");
  } else {
    const { changes } = await db.run(
      "INSERT INTO shipments(reference,environment,status) VALUES(?,?,'creating') ON CONFLICT DO NOTHING",
      [reference, currentEnvironment],
    );
    if (!changes) throw new HttpError(409, "exists", "Pedido já tem envio");
  }

  let created: { id?: string; price?: string | number };
  try {
    created = await post<{ id?: string; price?: string | number }>("cart", {
      service: Number(serviceId),
      agency: agency(),
      from,
      to: {
        name: to.name,
        ...(to.companyDocument
          ? {
              company_document: to.companyDocument,
              state_register: to.stateRegister,
            }
          : {
              document: to.document,
              state_register: to.stateRegister || (!invoiceKey ? "ISENTO" : undefined),
            }),
        phone: to.phone,
        email: to.email,
        address: to.address,
        number: to.number,
        complement: to.complement,
        district: to.district,
        city: to.city,
        state_abbr: to.uf,
        postal_code: to.cep,
        country_id: "BR",
      },
      products: items.map((item) => ({
        name: item.name,
        quantity: String(item.quantity),
        unitary_value: (item.priceCents / 100).toFixed(2),
      })),
      volumes: [
        {
          height: Number(box.dimensions.height),
          width: Number(box.dimensions.width),
          length: Number(box.dimensions.length),
          weight: Number(box.weight),
        },
      ],
      options: {
        insurance_value:
          items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0) / 100,
        receipt: false,
        own_hand: false,
        reverse: false,
        non_commercial: !invoiceKey,
        invoice: invoiceKey ? { key: invoiceKey } : undefined,
        tags: [{ tag: reference, url: null }],
      },
    });
  } catch (error) {
    // Recusa clara libera nova tentativa; resultado incerto fica para conferência.
    if (error instanceof UnknownOutcomeError) {
      await setStatus(reference, "unknown", "creating");
    } else {
      await db.run(
        "DELETE FROM shipments WHERE reference=? AND status='creating' AND melhor_envio_id IS NULL",
        [reference],
      );
    }
    throw error;
  }

  if (!created.id) {
    await setStatus(reference, "unknown", "creating");
    throw new UnknownOutcomeError("Resposta sem id do envio");
  }

  const priceCents = Math.round(Number(created.price ?? 0) * 100);
  const cartExpiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  try {
    const { changes: saved } = await db.run(
      `UPDATE shipments
       SET melhor_envio_id=?,status='cart',price_cents=?,service_id=?,quote_cents=?,
         cost_diff_cents=?,cart_expires_at=?,updated_at=?
       WHERE reference=? AND status='creating'`,
      [
        created.id,
        priceCents,
        serviceId,
        rate.priceCents,
        priceCents - rate.priceCents,
        cartExpiresAt,
        new Date().toISOString(),
        reference,
      ],
    );
    if (!saved) {
      console.error("Envio criado no Melhor Envio sem linha local em 'creating':", reference, created.id);
    }
  } catch (error) {
    // O envio remoto já existe: nunca apaga a linha local. Tenta ao menos guardar
    // o ID para permitir sincronização/recovery depois.
    console.error(
      "Envio criado no Melhor Envio, mas falhou ao gravar no banco:",
      reference,
      created.id,
      error instanceof Error ? error.message : "erro",
    );
    await db
      .run(
        `UPDATE shipments
         SET melhor_envio_id=COALESCE(melhor_envio_id,?),
             status=CASE WHEN status='creating' THEN 'unknown' ELSE status END,
             updated_at=?
         WHERE reference=?`,
        [created.id, new Date().toISOString(), reference],
      )
      .catch(() => undefined);
    throw error;
  }
  return findShipment(reference);
}

/** Compra a etiqueta com o saldo da carteira. A troca de status impede compra dupla. */
export async function buyShipment(reference: string) {
  const row = await findShipment(reference);
  if (row.status === "cart" && cartExpired(row)) {
    throw new HttpError(
      409,
      "cart_expired",
      "O carrinho do Melhor Envio expirou (7 dias); crie o envio novamente",
    );
  }
  const { changes } = await db.run(
    "UPDATE shipments SET status='buying',updated_at=? WHERE reference=? AND status='cart'",
    [new Date().toISOString(), reference],
  );
  if (!changes) throw new HttpError(409, "status", `Envio está em "${row.status}"`);
  try {
    await post("shipment/checkout", { orders: [row.melhor_envio_id] });
  } catch (error) {
    // Sem resposta, a compra pode ter ocorrido: use a sincronização antes de repetir.
    if (!(error instanceof UnknownOutcomeError)) {
      await setStatus(reference, "cart", "buying");
    }
    throw error;
  }
  await setStatus(reference, "released", "buying");
  return findShipment(reference);
}

async function remoteId(reference: string): Promise<string> {
  const row = await findShipment(reference);
  if (!row.melhor_envio_id) {
    throw new HttpError(409, "missing_id", "Envio sem id: confira no painel do Melhor Envio");
  }
  return row.melhor_envio_id;
}

/**
 * Libera uma nova tentativa quando não há ID remoto (falha/corte durante a
 * criação). O admin precisa conferir o painel do Melhor Envio antes: um
 * carrinho remoto pode ter sido criado sem termos recebido o ID.
 */
export async function resetShipment(reference: string) {
  const row = await findShipment(reference);
  if (!["creating", "unknown"].includes(row.status) || row.melhor_envio_id) {
    throw new HttpError(
      409,
      "status",
      `Envio está em "${row.status}" e não pode ser liberado sem conferência`,
    );
  }
  const { changes } = await db.run(
    `DELETE FROM shipments
     WHERE reference=? AND environment=? AND status IN ('creating','unknown')
       AND melhor_envio_id IS NULL`,
    [reference, environment()],
  );
  if (!changes) throw new HttpError(409, "status", "Envio mudou de estado; recarregue a página");
}

export async function generateShipment(reference: string) {
  const id = await remoteId(reference);
  const result = await post<Record<string, { status?: boolean; message?: string }>>(
    "shipment/generate",
    { orders: [id] },
  );
  if (!result[id]?.status) {
    throw new HttpError(409, "generate", result[id]?.message ?? "Etiqueta não gerada");
  }
  await setStatus(reference, "generated");
  return findShipment(reference);
}

export async function printShipment(reference: string) {
  const row = await findShipment(reference);
  const { url } = await post<{ url: string }>("shipment/print", {
    // Link público funciona sem sessão do Melhor Envio no navegador do admin.
    mode: process.env.MELHOR_ENVIO_PRINT_MODE === "private" ? "private" : "public",
    orders: [await remoteId(reference)],
  });
  return { url, status: row.status };
}

export async function cancelShipment(
  reference: string,
  description = "Cancelamento solicitado pela loja",
) {
  const row = await findShipment(reference);
  if (["delivered", "canceled", "cancelled"].includes(row.status)) {
    throw new HttpError(409, "status", `Envio está em "${row.status}"`);
  }
  const id = await remoteId(reference);
  const result = await post<Record<string, { canceled?: boolean }>>("shipment/cancel", {
    order: { id, reason_id: "2", description },
  });
  if (result[id]?.canceled === false) {
    throw new HttpError(409, "cancel", "A transportadora não permitiu o cancelamento");
  }
  if (await setStatus(reference, "cancelled")) {
    await db.run(
      "UPDATE orders SET shipping_status='cancelled',updated_at=? WHERE reference=? AND shipping_status NOT IN ('delivered','cancelled')",
      [new Date().toISOString(), reference],
    );
  }
  return findShipment(reference);
}

export async function syncShipment(reference: string) {
  const id = await remoteId(reference);
  const data = await post<Record<string, RemoteStatus>>("shipment/tracking", {
    orders: [id],
  });
  await applyShipment(id, data[id], true);
  return findShipment(reference);
}

/** Webhooks podem repetir ou chegar fora de ordem; o estado final não volta atrás. */
export async function applyShipment(id: string, data?: RemoteStatus, confirmed = false) {
  if (typeof data?.status !== "string") return;
  // Um "pending" atrasado reabriria a compra: só vale quando consultado agora.
  if (data.status === "pending" && !confirmed) return;
  const status = data.status === "pending" ? "cart" : data.status;
  const row = await db.first<{ status: string; reference: string }>(
    "SELECT status,reference FROM shipments WHERE melhor_envio_id=? AND environment=?",
    [id, environment()],
  );
  if (!row) return;
  const currentRank = STATUS_RANK[row.status];
  const nextRank = STATUS_RANK[status];
  if (nextRank == null) return;
  // Compra com resultado incerto pode ser confirmada como ainda no carrinho
  // pela sincronização: nesse caso o admin pode tentar comprar de novo.
  const confirmedRecovery =
    confirmed && row.status === "buying" && (status === "cart" || data.status === "pending");
  if (!confirmedRecovery && currentRank != null && nextRank < currentRank) return;
  // delivered/cancelado são finais: não regride, mas repete o mesmo estado para
  // reconciliar o pedido se uma tentativa anterior falhou no meio.
  if (["delivered", "canceled", "cancelled"].includes(row.status) && row.status !== status) {
    return;
  }
  const at = new Date().toISOString();
  const rankForSql = confirmedRecovery
    ? Math.max(nextRank, currentRank ?? nextRank)
    : nextRank;
  // Condição no próprio UPDATE evita que um webhook atrasado sobrescreva uma
  // transição mais avançada gravada entre a leitura e a escrita.
  const { changes } = await db.run(
    `UPDATE shipments SET status=?,tracking=COALESCE(?,tracking),updated_at=?
     WHERE melhor_envio_id=? AND environment=?
       AND (status=? OR (status NOT IN ${FINAL_STATUSES}
         AND (${STATUS_RANK_SQL}) <= ?))`,
    [status, data.tracking ?? null, at, id, environment(), status, rankForSql],
  );
  if (!changes) return;
  if (status === "posted") {
    await db.run(
      `UPDATE orders SET shipping_status='shipped',updated_at=?,shipped_at=COALESCE(shipped_at,?)
       WHERE reference=? AND shipping_status IN ('pending','preparing')`,
      [at, at, row.reference],
    );
  } else if (status === "delivered") {
    await db.run(
      `UPDATE orders SET shipping_status='delivered',updated_at=?,delivered_at=COALESCE(delivered_at,?)
       WHERE reference=? AND shipping_status NOT IN ('cancelled','delivered')`,
      [at, at, row.reference],
    );
  } else if (status === "canceled" || status === "cancelled") {
    await db.run(
      "UPDATE orders SET shipping_status='cancelled',updated_at=? WHERE reference=? AND shipping_status NOT IN ('delivered','cancelled')",
      [at, row.reference],
    );
  }
}
