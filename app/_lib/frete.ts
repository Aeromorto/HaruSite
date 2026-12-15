export interface FreteItem {
  slug: string;
  qty: number;
}

export interface FreteRate {
  id: string;
  name: string;
  price: number;
  min: number;
  max: number;
}

export interface FreteQuote {
  rates: FreteRate[];
  /** true quando o preço veio do Melhor Envio; false na estimativa por zona. */
  live: boolean;
}

interface ApiRate {
  serviceId: string;
  name: string;
  company: string;
  priceCents: number;
  minDays: number;
  maxDays: number;
}

async function request(cep: string, uf: string, items: FreteItem[]): Promise<FreteQuote> {
  const response = await fetch("/api/shipping/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Haru-Request": "1" },
    body: JSON.stringify({
      cep,
      uf,
      items: items.map((item) => ({ slug: item.slug, quantity: item.qty })),
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("frete");
  const data = (await response.json()) as { rates: ApiRate[]; live?: boolean };
  return {
    live: data.live === true,
    rates: (data.rates ?? []).map((rate) => ({
      id: rate.serviceId,
      name: rate.company ? `${rate.company} ${rate.name}` : rate.name,
      price: rate.priceCents / 100,
      min: rate.minDays,
      max: rate.maxDays,
    })),
  };
}

// O cabeçalho e a página de produto podem consultar o mesmo CEP ao mesmo tempo:
// a mesma consulta sai uma vez só.
const pending = new Map<string, Promise<FreteQuote>>();

export async function quoteFrete(
  cep: string,
  uf: string,
  items: FreteItem[],
): Promise<FreteQuote> {
  const key = freteKey(cep, uf, items);
  let current = pending.get(key);
  if (!current) {
    current = request(cep, uf, items).finally(() => pending.delete(key));
    pending.set(key, current);
  }
  return current;
}

export function freteKey(cep: string, uf: string, items: FreteItem[]): string {
  return [cep, uf, ...items.map((item) => `${item.slug}:${item.qty}`)].join("|");
}

export const moneyBr = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
