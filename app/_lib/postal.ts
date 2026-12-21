import { HttpError } from "./http";

export interface PostalAddress {
  cep: string;
  street: string;
  district: string;
  city: string;
  state: string;
  shippingAvailable: boolean;
}

const FOUND_SECONDS = 30 * 86400;
const MISSING_SECONDS = 86400;

const store = globalThis as typeof globalThis & {
  __haruPostal?: Map<string, { until: number; value: PostalAddress | { missing: true } }>;
};
const cache = (store.__haruPostal ??= new Map());
const pending = new Map<string, Promise<PostalAddress>>();

function read<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.until < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}

function write(key: string, value: PostalAddress | { missing: true }, seconds: number) {
  if (cache.size >= 500) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { until: Date.now() + seconds * 1000, value });
}

/** Consulta endereço, não frete. Host fixo e validação impedem URLs arbitrárias. */
export async function lookupCep(cep: string): Promise<PostalAddress> {
  if (!/^\d{8}$/.test(cep)) throw new HttpError(400, "cep", "CEP deve conter oito números");
  // CEP quase nunca muda de cidade: guarda 30 dias. Inexistente, só um dia.
  const key = `cep:${cep}`;
  const hit = read<PostalAddress | { missing: true }>(key);
  if (hit && "missing" in hit) throw new HttpError(404, "not_found", "CEP não encontrado");
  if (hit) return hit;
  const current = pending.get(key);
  if (current) return current;
  const request = fetchCep(cep, key).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

async function fetchCep(cep: string, key: string): Promise<PostalAddress> {
  try {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("upstream");
    const data = (await response.json()) as {
      erro?: unknown;
      logradouro?: unknown;
      bairro?: unknown;
      localidade?: unknown;
      uf?: unknown;
    };
    if (data.erro) {
      write(key, { missing: true }, MISSING_SECONDS);
      throw new HttpError(404, "not_found", "CEP não encontrado");
    }
    if (typeof data.localidade !== "string" || !/^[A-Z]{2}$/.test(String(data.uf)))
      throw new Error("invalid response");
    const address: PostalAddress = {
      cep,
      street: typeof data.logradouro === "string" ? data.logradouro : "",
      district: typeof data.bairro === "string" ? data.bairro : "",
      city: data.localidade,
      state: String(data.uf),
      shippingAvailable: false,
    };
    write(key, address, FOUND_SECONDS);
    return address;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, "upstream", "Consulta de CEP indisponível. Tente novamente.");
  }
}
