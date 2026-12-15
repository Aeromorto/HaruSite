import { db } from "./db";
import { HttpError } from "./http";
import { environment, post, UnknownOutcomeError } from "./melhor-envio";
import { detailedQuote, shippableItems, type QuoteItem } from "./shipping";

export interface Recipient {
  name: string;
  document: string;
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
    state_register: commercial ? e.SHIP_FROM_STATE_REGISTER : undefined,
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
    "SELECT reference,environment,melhor_envio_id,status,tracking,price_cents FROM shipments WHERE reference=? AND environment=?",
    [reference, environment()],
  );
  if (!row) throw new HttpError(404, "not_found", "Envio não encontrado");
  return row;
}

async function setStatus(reference: string, status: string) {
  await db.run(
    "UPDATE shipments SET status=?,updated_at=datetime('now') WHERE reference=?",
    [status, reference],
  );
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
  const rate = (await detailedQuote(to.cep, input, true)).find(
    (item) => item.serviceId === serviceId,
  );
  if (!rate) throw new HttpError(400, "service", "Serviço indisponível para este envio");
  // Correios, J&T e Loggi aceitam um volume por etiqueta.
  if (rate.packages.length !== 1) {
    throw new HttpError(400, "volume", "O envio precisa caber em um único volume");
  }
  const box = rate.packages[0];
  const { changes } = await db.run(
    "INSERT INTO shipments(reference,environment,status) VALUES(?,?,'creating') ON CONFLICT DO NOTHING",
    [reference, environment()],
  );
  if (!changes) throw new HttpError(409, "exists", "Pedido já tem envio");
  try {
    const created = await post<{ id?: string; price?: string | number }>("cart", {
      service: Number(serviceId),
      agency: agency(),
      from,
      to: {
        name: to.name,
        document: to.document,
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
    if (!created.id) throw new UnknownOutcomeError("Resposta sem id do envio");
    await db.run(
      "UPDATE shipments SET melhor_envio_id=?,status='cart',price_cents=?,updated_at=datetime('now') WHERE reference=?",
      [created.id, Math.round(Number(created.price ?? 0) * 100), reference],
    );
  } catch (error) {
    // Recusa clara libera nova tentativa; resultado incerto fica travado para conferência.
    if (error instanceof UnknownOutcomeError) await setStatus(reference, "unknown");
    else await db.run("DELETE FROM shipments WHERE reference=?", [reference]);
    throw error;
  }
  return findShipment(reference);
}

/** Compra a etiqueta com o saldo da carteira. A troca de status impede compra dupla. */
export async function buyShipment(reference: string) {
  const row = await findShipment(reference);
  const { changes } = await db.run(
    "UPDATE shipments SET status='buying',updated_at=datetime('now') WHERE reference=? AND status='cart'",
    [reference],
  );
  if (!changes) throw new HttpError(409, "status", `Envio está em "${row.status}"`);
  try {
    await post("shipment/checkout", { orders: [row.melhor_envio_id] });
  } catch (error) {
    // Sem resposta, a compra pode ter ocorrido: use a sincronização antes de repetir.
    if (!(error instanceof UnknownOutcomeError)) await setStatus(reference, "cart");
    throw error;
  }
  await setStatus(reference, "released");
  return findShipment(reference);
}

async function remoteId(reference: string): Promise<string> {
  const row = await findShipment(reference);
  if (!row.melhor_envio_id) {
    throw new HttpError(409, "missing_id", "Envio sem id: confira no painel do Melhor Envio");
  }
  return row.melhor_envio_id;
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
  const { url } = await post<{ url: string }>("shipment/print", {
    mode: "private",
    orders: [await remoteId(reference)],
  });
  return { url };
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
  await db.run(
    `UPDATE shipments SET status=?,tracking=COALESCE(?,tracking),updated_at=datetime('now')
     WHERE melhor_envio_id=? AND environment=? AND status NOT IN ('delivered','canceled','cancelled')`,
    [status, data.tracking ?? null, id, environment()],
  );
}
