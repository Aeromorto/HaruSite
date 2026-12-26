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
// Só os scopes usados pela loja (a documentação pede o mínimo necessário).
const SCOPES =
  "shipping-calculate cart-read cart-write shipping-checkout shipping-generate shipping-print shipping-cancel shipping-tracking orders-read";
const DAY = 86400000;
const REFRESH_VALID_DAYS = 45;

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
  refreshed_at: number | null;
  refresh_expires_at: number | null;
  refresh_lock_until: number;
}

export interface MelhorEnvioStatus {
  environment: keyof typeof HOSTS;
  configured: boolean;
  connected: boolean;
  needsReconnect: boolean;
  accessExpiresAt: number | null;
  refreshExpiresAt: number | null;
  senderConfigured: boolean;
  redirectUri: string;
  userAgentConfigured: boolean;
}

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const env = (name: string) => (process.env[name] || "").trim();
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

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
  const value = process.env[credentialName("CLIENT_SECRET")];
  return value?.trim() || undefined;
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
  const now = Date.now();
  await db.batch([
    { sql: "DELETE FROM oauth_states WHERE expires_at<?", params: [now] },
    {
      sql: "INSERT INTO oauth_states(state_hash,expires_at) VALUES(?,?)",
      params: [sha(`${current}:${state}`), now + 600000],
    },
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

/** Remove os tokens do ambiente atual para permitir nova autorização. */
export async function disconnect(): Promise<void> {
  const current = environment();
  await db.batch([
    { sql: "DELETE FROM oauth_tokens WHERE environment=?", params: [current] },
    { sql: "DELETE FROM oauth_states" },
  ]);
}

function describeError(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const body = data as { message?: unknown; errors?: unknown };
  const parts: string[] = [];
  if (typeof body.message === "string") parts.push(body.message);
  if (body.errors && typeof body.errors === "object") {
    for (const [field, value] of Object.entries(body.errors as Record<string, unknown>)) {
      const messages = (Array.isArray(value) ? value : [value])
        .map((entry) => String(entry))
        .slice(0, 2);
      parts.push(`${field}: ${messages.join(" ")}`);
    }
  }
  const text = parts.join(" · ").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 300) : undefined;
}

async function requestToken(fields: Record<string, string>): Promise<string> {
  const current = environment();
  tokenKey();
  let data: { access_token?: string; refresh_token?: string; expires_in?: number | string };
  let failure = "";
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
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      failure = describeError(body) ?? `HTTP ${response.status}`;
      throw new Error("oauth");
    }
    data = (await response.json()) as typeof data;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error(`Melhor Envio: falha ao obter token (${failure || "sem resposta"})`);
    throw new HttpError(503, "oauth", "Reconecte o Melhor Envio no painel");
  }
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token;
  const expiresIn = Number(data.expires_in);
  if (!accessToken || !refreshToken) {
    throw new HttpError(503, "oauth", "Resposta de autorização inválida");
  }
  const now = Date.now();
  const lifetime = Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn * 1000 : 30 * DAY;
  await db.run(
    `INSERT INTO oauth_tokens
       (environment,access_token,refresh_token,expires_at,refreshed_at,refresh_expires_at,refresh_lock_until)
     VALUES(?,?,?,?,?,?,0)
     ON CONFLICT(environment) DO UPDATE SET access_token=excluded.access_token,
       refresh_token=excluded.refresh_token, expires_at=excluded.expires_at,
       refreshed_at=excluded.refreshed_at, refresh_expires_at=excluded.refresh_expires_at,
       refresh_lock_until=0`,
    [
      current,
      encryptToken(accessToken),
      encryptToken(refreshToken),
      now + lifetime,
      now,
      now + REFRESH_VALID_DAYS * DAY,
    ],
  );
  return accessToken;
}

let refreshing: Promise<string> | undefined;

/**
 * Renova o token com trava no banco. Em Workers, várias instâncias podem
 * chamar a API ao mesmo tempo; só quem pega a trava fala com o /oauth/token.
 * As demais esperam o token novo aparecer no D1.
 */
function refresh(row: TokenRow): Promise<string> {
  refreshing ??= (async () => {
    const current = environment();
    const lockUntil = Date.now() + 15000;
    const acquired = await db.run(
      "UPDATE oauth_tokens SET refresh_lock_until=? WHERE environment=? AND refresh_lock_until<=?",
      [lockUntil, current, Date.now()],
    );
    if (!acquired.changes) {
      for (let attempt = 0; attempt < 15; attempt += 1) {
        await sleep(400);
        const latest = await tokenRow();
        if (
          latest &&
          latest.access_token !== row.access_token &&
          latest.expires_at > Date.now() + DAY
        ) {
          return latest.access_token;
        }
        if (!latest || Date.now() >= latest.refresh_lock_until) break;
      }
      const latest = await tokenRow();
      if (latest && latest.access_token !== row.access_token) return latest.access_token;
      throw new HttpError(503, "oauth", "Renovação do Melhor Envio em andamento");
    }
    try {
      const latest = await tokenRow();
      if (
        latest &&
        latest.access_token !== row.access_token &&
        latest.expires_at > Date.now() + DAY
      ) {
        return latest.access_token;
      }
      return await requestToken({
        grant_type: "refresh_token",
        refresh_token: (latest ?? row).refresh_token,
      });
    } finally {
      await db
        .run("UPDATE oauth_tokens SET refresh_lock_until=0 WHERE environment=?", [current])
        .catch(() => {});
    }
  })().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

async function tokenRow(): Promise<TokenRow | undefined> {
  const current = environment();
  const row = await db.first<TokenRow>(
    `SELECT access_token,refresh_token,expires_at,refreshed_at,refresh_expires_at,refresh_lock_until
     FROM oauth_tokens WHERE environment=?`,
    [current],
  );
  if (!row) return undefined;
  const access = decryptToken(row.access_token);
  const refreshToken = decryptToken(row.refresh_token);
  if (row.access_token !== access || row.refresh_token !== refreshToken) {
    // Migra registros legados em texto puro assim que são lidos.
    await db.run(
      "UPDATE oauth_tokens SET access_token=?,refresh_token=? WHERE environment=?",
      [encryptToken(access), encryptToken(refreshToken), current],
    );
  }
  return { ...row, access_token: access, refresh_token: refreshToken };
}

async function token(): Promise<string> {
  const fixed = fixedToken();
  if (fixed) return fixed;
  const row = await tokenRow();
  if (!row) throw new HttpError(503, "not_connected", "Melhor Envio não conectado");
  // Renova com folga: o refresh token vale mais que o de acesso, mas também expira.
  return row.expires_at - Date.now() < 5 * DAY ? refresh(row) : row.access_token;
}

export async function connectionStatus(): Promise<MelhorEnvioStatus> {
  let current: keyof typeof HOSTS = "sandbox";
  try {
    current = environment();
  } catch {
    /* ambiente inválido aparece como não configurado */
  }
  const redirectUri = env("MELHOR_ENVIO_REDIRECT_URI");
  const userAgent = env("MELHOR_ENVIO_USER_AGENT");
  const senderConfigured = Boolean(
    env("SHIP_FROM_CEP").replace(/\D/g, "").length === 8 &&
      (env("SHIP_FROM_DOCUMENT") || env("SHIP_FROM_COMPANY_DOCUMENT")),
  );
  const base = {
    environment: current,
    configured: realShippingConfigured(),
    senderConfigured,
    redirectUri,
    userAgentConfigured: Boolean(userAgent),
  };
  let fixed: string | undefined;
  try {
    fixed = fixedToken();
  } catch {
    fixed = undefined;
  }
  if (fixed) {
    return {
      ...base,
      connected: true,
      needsReconnect: false,
      accessExpiresAt: null,
      refreshExpiresAt: null,
    };
  }
  let row: TokenRow | undefined;
  try {
    row = await tokenRow();
  } catch {
    row = undefined;
  }
  if (!row) {
    return {
      ...base,
      connected: false,
      needsReconnect: false,
      accessExpiresAt: null,
      refreshExpiresAt: null,
    };
  }
  const refreshExpiresAt =
    row.refresh_expires_at ??
    (row.refreshed_at != null ? row.refreshed_at + REFRESH_VALID_DAYS * DAY : null);
  const now = Date.now();
  const needsReconnect =
    (refreshExpiresAt != null && refreshExpiresAt <= now) ||
    (row.expires_at <= now && refreshExpiresAt == null);
  return {
    ...base,
    connected: true,
    needsReconnect,
    accessExpiresAt: row.expires_at,
    refreshExpiresAt,
  };
}

function sameOutcome(status: number, idempotent: boolean): boolean {
  return status === 429 || (idempotent && status >= 500);
}

export async function post<T>(
  path: string,
  body: unknown,
  options: { idempotent?: boolean } = {},
): Promise<T> {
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
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new UnknownOutcomeError("Melhor Envio não respondeu");
    }
  };
  const attempt = async (accessToken: string) => {
    let response = await send(accessToken);
    if (response.status === 401 && !fixedToken()) {
      const row = await tokenRow();
      if (!row) throw new HttpError(503, "not_connected", "Melhor Envio não conectado");
      // Outra requisição pode já ter renovado enquanto esta esperava.
      response = await send(row.access_token !== accessToken ? row.access_token : await refresh(row));
    }
    return response;
  };

  let used = await token();
  let response = await attempt(used);
  for (let retry = 0; retry < 1; retry += 1) {
    if (!sameOutcome(response.status, Boolean(options.idempotent))) break;
    const header = Number(response.headers.get("retry-after"));
    const wait = Number.isFinite(header) && header > 0 ? Math.min(2000, header * 1000) : 400;
    await sleep(wait);
    used = await token();
    response = await attempt(used);
  }

  if (response.status >= 500) {
    console.error(`Melhor Envio ${response.status} em ${path}`);
    throw new UnknownOutcomeError("Melhor Envio indisponível");
  }
  const text = await response.text().catch(() => "");
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (response.status === 401) {
    throw new HttpError(503, "oauth", "Reconecte o Melhor Envio no painel");
  }
  if (response.status === 400 || response.status === 422) {
    const detail = describeError(data);
    console.warn(`Melhor Envio recusou os dados em ${path} (HTTP ${response.status})`, detail ?? "");
    throw new HttpError(422, "upstream", detail ?? "Melhor Envio recusou os dados");
  }
  if (!response.ok) {
    console.warn(`Melhor Envio HTTP ${response.status} em ${path}`, describeError(data) ?? "");
    throw new HttpError(503, "upstream", "Melhor Envio recusou a requisição");
  }
  if (data === null) throw new UnknownOutcomeError("Resposta inválida do Melhor Envio");
  return data as T;
}
