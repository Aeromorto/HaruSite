import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { db } from "./db";
import { HttpError } from "./http";

const HOSTS = {
  sandbox: "https://sandbox.melhorenvio.com.br",
  production: "https://melhorenvio.com.br",
} as const;
const SCOPES =
  "shipping-calculate cart-read cart-write shipping-checkout shipping-generate shipping-print shipping-tracking orders-read";
const DAY = 86400000;

/** A requisição pode ter sido processada do outro lado: não repetir sem conferir. */
export class UnknownOutcomeError extends HttpError {
  constructor(message: string) {
    super(503, "unknown_outcome", message);
  }
}

interface TokenRow {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const env = (name: string) => (process.env[name] || "").trim();

function tokenKey(): Buffer {
  const raw = env("TOKEN_ENCRYPTION_KEY") || env("ADMIN_SESSION_SECRET");
  if (!raw) {
    throw new HttpError(503, "config", "TOKEN_ENCRYPTION_KEY não configurada");
  }
  return createHash("sha256").update(`haru-oauth:${raw}`).digest();
}

/** Tokens OAuth nunca ficam em texto puro no banco. */
export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptToken(value: string): string {
  if (!value.startsWith("enc:v1:")) return value;
  const parts = value.split(":");
  if (parts.length !== 5) throw new HttpError(503, "config", "Token OAuth inválido");
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    const data = Buffer.from(parts[4], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", tokenKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, "config", "Falha ao decifrar token OAuth");
  }
}

export function environment(): keyof typeof HOSTS {
  const value = env("MELHOR_ENVIO_ENV") || "sandbox";
  if (value !== "sandbox" && value !== "production") {
    throw new HttpError(503, "config", "MELHOR_ENVIO_ENV inválida");
  }
  return value;
}

function required(name: string): string {
  const value = env(name);
  if (!value) throw new HttpError(503, "config", `${name} não configurada`);
  return value;
}

function credentialName(name: "CLIENT_ID" | "CLIENT_SECRET"): string {
  const prefix = environment() === "production" ? "MELHOR_ENVIO_PRODUCTION" : "MELHOR_ENVIO";
  return `${prefix}_${name}`;
}

export function webhookSecret(): string | undefined {
  return process.env[credentialName("CLIENT_SECRET")] || undefined;
}

function fixedToken(): string | undefined {
  return environment() === "sandbox" ? env("MELHOR_ENVIO_TOKEN") || undefined : undefined;
}

/** Sem credenciais ou remetente configurados a loja usa a estimativa por zona. */
export function realShippingConfigured(): boolean {
  let current: keyof typeof HOSTS;
  try {
    current = environment();
  } catch {
    return true;
  }
  const agent = env("MELHOR_ENVIO_USER_AGENT");
  const from = env("SHIP_FROM_CEP").replace(/\D/g, "");
  if (!agent || from.length !== 8) return false;
  if (current === "sandbox" && env("MELHOR_ENVIO_TOKEN")) return true;
  const prefix = current === "production" ? "MELHOR_ENVIO_PRODUCTION" : "MELHOR_ENVIO";
  return Boolean(env(`${prefix}_CLIENT_ID`) && env(`${prefix}_CLIENT_SECRET`));
}

/** Início do OAuth. O state é de uso único e expira em dez minutos. */
export async function authorizeUrl(): Promise<string> {
  const current = environment();
  const clientId = required(credentialName("CLIENT_ID"));
  required(credentialName("CLIENT_SECRET"));
  const redirectUri = required("MELHOR_ENVIO_REDIRECT_URI");
  const state = randomBytes(32).toString("hex");
  await db.run("DELETE FROM oauth_states WHERE expires_at<?", [Date.now()]);
  await db.run("INSERT INTO oauth_states(state_hash,expires_at) VALUES(?,?)", [
    sha(`${current}:${state}`),
    Date.now() + 600000,
  ]);
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    state,
    scope: SCOPES,
  });
  return `${HOSTS[current]}/oauth/authorize?${query}`;
}

export async function finishAuthorization(code: string, state: string): Promise<void> {
  const current = environment();
  const { changes } = await db.run(
    "DELETE FROM oauth_states WHERE state_hash=? AND expires_at>=?",
    [sha(`${current}:${state}`), Date.now()],
  );
  if (!changes) throw new HttpError(400, "state", "Autorização inválida ou expirada");
  await requestToken({
    grant_type: "authorization_code",
    redirect_uri: required("MELHOR_ENVIO_REDIRECT_URI"),
    code,
  });
}

async function requestToken(fields: Record<string, string>): Promise<string> {
  const current = environment();
  tokenKey();
  let data: { access_token?: string; refresh_token?: string; expires_in?: number };
  try {
    const response = await fetch(`${HOSTS[current]}/oauth/token`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": required("MELHOR_ENVIO_USER_AGENT"),
      },
      body: JSON.stringify({
        client_id: required(credentialName("CLIENT_ID")),
        client_secret: required(credentialName("CLIENT_SECRET")),
        ...fields,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("oauth");
    data = (await response.json()) as typeof data;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, "oauth", "Autorização do Melhor Envio falhou");
  }
  if (!data.access_token || !data.refresh_token || !data.expires_in) {
    throw new HttpError(503, "oauth", "Resposta de autorização inválida");
  }
  await db.run(
    `INSERT INTO oauth_tokens(environment,access_token,refresh_token,expires_at) VALUES(?,?,?,?)
     ON CONFLICT(environment) DO UPDATE SET access_token=excluded.access_token,
     refresh_token=excluded.refresh_token, expires_at=excluded.expires_at`,
    [
      current,
      encryptToken(data.access_token),
      encryptToken(data.refresh_token),
      Date.now() + data.expires_in * 1000,
    ],
  );
  return data.access_token;
}

let refreshing: Promise<string> | undefined;

/**
 * Uma renovação por vez: o refresh token pode ser trocado a cada uso.
 * A trava vale por processo; duas instâncias renovando juntas fazem uma falhar
 * uma vez, e a próxima requisição já lê o token novo do banco.
 */
function refresh(row: TokenRow): Promise<string> {
  refreshing ??= requestToken({
    grant_type: "refresh_token",
    refresh_token: row.refresh_token,
  }).finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

async function tokenRow(): Promise<TokenRow | undefined> {
  const current = environment();
  const row = await db.first<TokenRow>(
    "SELECT access_token,refresh_token,expires_at FROM oauth_tokens WHERE environment=?",
    [current],
  );
  if (!row) return undefined;
  const access = decryptToken(row.access_token);
  const refresh = decryptToken(row.refresh_token);
  if (row.access_token !== access || row.refresh_token !== refresh) {
    // Migra registros legados em texto puro assim que são lidos.
    await db.run(
      "UPDATE oauth_tokens SET access_token=?,refresh_token=? WHERE environment=?",
      [encryptToken(access), encryptToken(refresh), current],
    );
  }
  return { access_token: access, refresh_token: refresh, expires_at: row.expires_at };
}

async function token(): Promise<string> {
  const fixed = fixedToken();
  if (fixed) return fixed;
  const row = await tokenRow();
  if (!row) throw new HttpError(503, "not_connected", "Melhor Envio não conectado");
  // Renova com folga: o refresh token vale mais que o de acesso, mas também expira.
  return row.expires_at - Date.now() < 5 * DAY ? refresh(row) : row.access_token;
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const current = environment();
  const agent = required("MELHOR_ENVIO_USER_AGENT");
  const send = async (accessToken: string) => {
    try {
      return await fetch(`${HOSTS[current]}/api/v2/me/${path}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          "User-Agent": agent,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new UnknownOutcomeError("Melhor Envio não respondeu");
    }
  };
  const used = await token();
  let response = await send(used);
  if (response.status === 401 && !fixedToken()) {
    const row = await tokenRow();
    if (!row) throw new HttpError(503, "not_connected", "Melhor Envio não conectado");
    // Outra requisição pode já ter renovado enquanto esta esperava.
    response = await send(
      row.access_token !== used ? row.access_token : await refresh(row),
    );
  }
  if (response.status >= 500) {
    console.error(`Melhor Envio ${response.status} em ${path}`);
    throw new UnknownOutcomeError("Melhor Envio indisponível");
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new UnknownOutcomeError("Resposta inválida do Melhor Envio");
  }
  if (response.status === 400 || response.status === 422) {
    console.warn(`Melhor Envio recusou os dados em ${path} (HTTP ${response.status})`);
    throw new HttpError(422, "upstream", "Melhor Envio recusou os dados");
  }
  if (!response.ok) throw new HttpError(503, "upstream", "Melhor Envio recusou a requisição");
  return data as T;
}
