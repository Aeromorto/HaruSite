import { PRODUCTS, getProduct } from "@/app/_data/products";
import { db } from "./db";
import { HttpError } from "./http";
import { environment, post, realShippingConfigured } from "./melhor-envio";

export interface QuoteItem {
  slug: string;
  quantity: number;
}

export interface ShippableItem {
  slug: string;
  name: string;
  priceCents: number;
  quantity: number;
  weightG: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface RemotePackage {
  weight: string | number;
  dimensions: {
    height: string | number;
    width: string | number;
    length: string | number;
  };
}

interface RemoteRate {
  id: number;
  name: string;
  error?: string;
  price?: string;
  custom_price?: string;
  delivery_time?: number;
  custom_delivery_time?: number;
  delivery_range?: { min: number; max: number };
  custom_delivery_range?: { min: number; max: number };
  company?: { name?: string };
  packages?: RemotePackage[];
}

export interface ShippingRate {
  serviceId: string;
  name: string;
  company: string;
  priceCents: number;
  minDays: number;
  maxDays: number;
}

export interface DetailedRate extends ShippingRate {
  packages: RemotePackage[];
}

/** Dados da cotação escolhida no checkout, guardados no pedido. */
export interface QuoteSnapshot {
  serviceId: string;
  name: string;
  company: string;
  priceCents: number;
  minDays: number;
  maxDays: number;
  packages: RemotePackage[];
  quotedAt: string;
}

export function quoteSnapshot(rate: DetailedRate): QuoteSnapshot {
  return {
    serviceId: rate.serviceId,
    name: rate.name,
    company: rate.company,
    priceCents: rate.priceCents,
    minDays: rate.minDays,
    maxDays: rate.maxDays,
    packages: rate.packages,
    quotedAt: new Date().toISOString(),
  };
}

export function parseQuoteSnapshot(value: string | null | undefined): QuoteSnapshot | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<QuoteSnapshot>;
    if (
      typeof parsed.serviceId !== "string" ||
      !Number.isFinite(Number(parsed.priceCents)) ||
      !Array.isArray(parsed.packages)
    ) {
      return null;
    }
    return {
      serviceId: parsed.serviceId,
      name: String(parsed.name ?? ""),
      company: String(parsed.company ?? ""),
      priceCents: Number(parsed.priceCents),
      minDays: Number(parsed.minDays ?? 0),
      maxDays: Number(parsed.maxDays ?? 0),
      packages: parsed.packages as RemotePackage[],
      quotedAt: String(parsed.quotedAt ?? ""),
    };
  } catch {
    return null;
  }
}

export interface ShippingQuote {
  rates: ShippingRate[];
  live: boolean;
}

const CACHE_SECONDS = 10 * 60;

const ZONE_RATE: Record<
  string,
  { pac: number; sedex: number; pacDays: [number, number]; sedexDays: [number, number] }
> = {
  se: { pac: 1490, sedex: 2490, pacDays: [4, 7], sedexDays: [1, 3] },
  s: { pac: 1890, sedex: 2990, pacDays: [5, 8], sedexDays: [2, 4] },
  co: { pac: 2290, sedex: 3490, pacDays: [6, 10], sedexDays: [3, 5] },
  ne: { pac: 2790, sedex: 4290, pacDays: [7, 12], sedexDays: [4, 6] },
  n: { pac: 3290, sedex: 4990, pacDays: [8, 14], sedexDays: [5, 8] },
};

/** Estimativa sem credenciais: usa a primeira faixa do CEP para aproximar a região. */
function zoneFromCep(cep: string): string {
  const first = cep.slice(0, 1);
  if (first === "8" || first === "9") return "s";
  if (first === "7") return "co";
  if (first === "4" || first === "5") return "ne";
  if (first === "6") return "n";
  return "se";
}

function estimateRates(cep: string, items: QuoteItem[]): ShippingRate[] {
  const base = ZONE_RATE[zoneFromCep(cep)];
  const weight = items.reduce(
    (sum, item) => sum + (getProduct(item.slug)?.weight ?? 1) * item.quantity,
    0,
  );
  const factor = weight <= 1 ? 1 : weight <= 2 ? 1.15 : weight <= 4 ? 1.28 : 1.4;
  return [
    {
      serviceId: "estimate-pac",
      name: "PAC",
      company: "",
      priceCents: Math.round(base.pac * factor),
      minDays: base.pacDays[0],
      maxDays: base.pacDays[1],
    },
    {
      serviceId: "estimate-sedex",
      name: "SEDEX",
      company: "",
      priceCents: Math.round(base.sedex * factor),
      minDays: base.sedexDays[0],
      maxDays: base.sedexDays[1],
    },
  ];
}

export function validateQuoteItems(input: unknown): QuoteItem[] {
  if (!Array.isArray(input) || input.length === 0 || input.length > 20) {
    throw new HttpError(400, "items", "Informe de um a vinte produtos");
  }
  const seen = new Set<string>();
  return input.map((raw) => {
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const slug = String(row.slug || "");
    if (!/^[a-z0-9-]{1,60}$/.test(slug)) throw new HttpError(400, "items", "Produto inválido");
    const product = getProduct(slug);
    if (!product || !product.available) {
      throw new HttpError(400, "product", "Produto indisponível");
    }
    if (seen.has(slug)) throw new HttpError(400, "items", "Produto repetido");
    seen.add(slug);
    const quantity = Number(row.quantity ?? row.qty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9) {
      throw new HttpError(400, "items", "Quantidade inválida");
    }
    return { slug, quantity };
  });
}

/** Converte as linhas do catálogo de pagamento (p1, p2...) para os slugs do frete. */
export function catalogQuoteItems(
  lines: { id: string; quantity: number }[],
): QuoteItem[] {
  return lines.map((line) => {
    const product = PRODUCTS.find((item) => item.id === line.id);
    if (!product?.available) throw new HttpError(400, "product", "Produto indisponível");
    return { slug: product.slug, quantity: line.quantity };
  });
}

export function normalizeCep(value: unknown): string {
  const cep = String(value || "").replace(/\D/g, "");
  if (cep.length !== 8) throw new HttpError(400, "cep", "CEP deve conter oito números");
  return cep;
}

/** Preço e dados do produto vêm do catálogo; do banco vêm só as medidas. */
export async function shippableItems(input: QuoteItem[]): Promise<ShippableItem[]> {
  const current = environment();
  const result: ShippableItem[] = [];
  for (const { slug, quantity } of input) {
    const product = getProduct(slug);
    if (!product || !product.available) {
      throw new HttpError(400, "product", "Produto indisponível");
    }
    const row = await db.first<{
      weight_g: number | null;
      width_cm: number | null;
      height_cm: number | null;
      length_cm: number | null;
      package_verified: number;
    }>(
      `SELECT weight_g,width_cm,height_cm,length_cm,package_verified
       FROM product_packages WHERE slug=?`,
      [slug],
    );
    if (!row) throw new HttpError(503, "package", `Embalagem não cadastrada: ${slug}`);
    if (!row.weight_g || !row.width_cm || !row.height_cm || !row.length_cm) {
      throw new HttpError(503, "package", `Produto sem peso ou medidas: ${slug}`);
    }
    if (current === "production" && !row.package_verified) {
      throw new HttpError(503, "package", `Medidas de envio ainda não confirmadas: ${slug}`);
    }
    result.push({
      slug: product.slug,
      name: product.title,
      priceCents: Math.round(product.price * 100),
      quantity,
      weightG: row.weight_g,
      widthCm: row.width_cm,
      heightCm: row.height_cm,
      lengthCm: row.length_cm,
    });
  }
  return result;
}

interface CacheEntry {
  until: number;
  rates: DetailedRate[];
}

const cacheStore = globalThis as typeof globalThis & {
  __haruShipping?: Map<string, CacheEntry>;
};
const cache = (cacheStore.__haruShipping ??= new Map());

function cached(key: string): DetailedRate[] | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.until < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.rates;
}

function put(key: string, rates: DetailedRate[]) {
  if (cache.size >= 200) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { until: Date.now() + CACHE_SECONDS * 1000, rates });
}

export async function detailedQuote(
  cep: string,
  input: QuoteItem[],
  fresh = false,
): Promise<DetailedRate[]> {
  const from = (process.env.SHIP_FROM_CEP || "").replace(/\D/g, "");
  if (from.length !== 8) throw new HttpError(503, "config", "SHIP_FROM_CEP não configurada");
  const items = await shippableItems(input);
  const payload = {
    from: { postal_code: from },
    to: { postal_code: cep },
    products: items
      .map((item) => ({
        id: item.slug,
        width: item.widthCm,
        height: item.heightCm,
        length: item.lengthCm,
        weight: item.weightG / 1000,
        insurance_value: item.priceCents / 100,
        quantity: item.quantity,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    options: { receipt: false, own_hand: false },
    ...(process.env.MELHOR_ENVIO_SERVICES
      ? { services: process.env.MELHOR_ENVIO_SERVICES }
      : {}),
  };
  const key = `quote:${environment()}:${JSON.stringify(payload)}`;
  if (!fresh) {
    const hit = cached(key);
    if (hit) return hit;
  }

  const data = await post<RemoteRate[]>("shipment/calculate", payload, { idempotent: true });
  if (!Array.isArray(data)) throw new HttpError(503, "upstream", "Cotação inválida");
  const rates: DetailedRate[] = [];
  for (const rate of data) {
    const price = Number(rate.custom_price ?? rate.price);
    const range = rate.custom_delivery_range ?? rate.delivery_range;
    const days = rate.custom_delivery_time ?? rate.delivery_time;
    const min = range?.min ?? days;
    const max = range?.max ?? days;
    // Transportadora que não atende o trecho não tem preço: sai da lista.
    if (rate.error || !(price > 0) || min == null || max == null) continue;
    rates.push({
      serviceId: String(rate.id),
      name: rate.name,
      company: rate.company?.name ?? "",
      priceCents: Math.round(price * 100),
      minDays: min,
      maxDays: max,
      packages: rate.packages ?? [],
    });
  }
  rates.sort((a, b) => a.priceCents - b.priceCents);
  // Lista vazia costuma ser falha temporária da transportadora: não fixar por 10 min.
  if (rates.length > 0) put(key, rates);
  return rates;
}

export async function quoteShipping(
  cep: string,
  uf: string,
  input: QuoteItem[],
): Promise<ShippingQuote> {
  if (!realShippingConfigured()) {
    return { rates: estimateRates(cep, input), live: false };
  }
  const rates = await detailedQuote(cep, input);
  return {
    // O carrinho só monta uma etiqueta de um volume por envio (Correios, J&T e
    // Loggi não aceitam múltiplos volumes; a loja não usa multi-volume).
    rates: rates
      .filter(({ packages }) => packages.length === 1)
      .map(({ serviceId, name, company, priceCents, minDays, maxDays }) => ({
        serviceId,
        name,
        company,
        priceCents,
        minDays,
        maxDays,
      })),
    live: true,
  };
}

/** O servidor recalcula o frete: o preço enviado pelo navegador nunca é usado. */
export async function selectedShipping(
  cep: string,
  uf: string,
  input: QuoteItem[],
  serviceId: string,
  fresh = false,
): Promise<DetailedRate> {
  if (!realShippingConfigured()) {
    const estimate = estimateRates(cep, input).find((item) => item.serviceId === serviceId);
    if (!estimate) throw new HttpError(400, "shipping", "Serviço de envio indisponível");
    return { ...estimate, packages: [] };
  }
  const rates = await detailedQuote(cep, input, fresh);
  const rate = rates.find(
    (item) => item.serviceId === serviceId && item.packages.length === 1,
  );
  if (!rate) throw new HttpError(400, "shipping", "Serviço de envio indisponível");
  return rate;
}
