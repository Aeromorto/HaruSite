import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { PRODUCTS } from "@/app/_data/products";
import type { AccountAddress, AccountCartLine, AccountProfile } from "./accountTypes";
import { db } from "./db";
import { cleanAddress } from "./pay";

export type AccountLang = "pt" | "en";

export const LOGIN_TOKEN_MINUTES = 30;
export const LOGIN_CODE_MINUTES = 10;
const LOGIN_CODE_ATTEMPTS = 5;
export const SESSION_DAYS = 30;
const RESEND_COOLDOWN_MS = 60_000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const nowIso = () => new Date().toISOString();

export interface Customer {
  id: string;
  email: string;
  name: string;
  whatsapp: string;
  address: AccountAddress;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSession {
  sessionId: string;
  customer: Customer;
}

export interface LoginTokenPreview {
  valid: boolean;
  lang: AccountLang;
}

export interface StartedLogin {
  token: string;
  /** Código de 6 dígitos que vai no mesmo e-mail do link. */
  code: string;
  lang: AccountLang;
  send: boolean;
}

export interface StartedSession {
  token: string;
  expiresAt: string;
}

interface CustomerRow {
  id: string;
  email: string;
  name: string;
  whatsapp: string;
  address_json: string;
  created_at: string;
  updated_at: string;
}

interface LoginTokenRow {
  id: string;
  email: string;
  whatsapp: string;
  lang: string;
  expires_at: string;
  created_at: string;
}

interface SessionCustomerRow extends CustomerRow {
  session_id: string;
  session_expires_at: string;
  session_last_seen_at: string;
}

const LAST_SEEN_UPDATE_MS = 60 * 60_000;

const CUSTOMER_COLUMNS = "id,email,name,whatsapp,address_json,created_at,updated_at";

export function normalizeEmail(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 180);
}

export function validEmail(email: string): boolean {
  return email.length > 0 && email.length <= 180 && EMAIL_RE.test(email);
}

export function normalizeWhatsapp(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "").slice(0, 15);
}

export function normalizeLang(value: unknown): AccountLang {
  return value === "en" ? "en" : "pt";
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// O código é curto: o hash leva o id do token para não ser igual entre logins.
function codeHash(tokenId: string, code: string): string {
  return createHash("sha256").update(`${tokenId}:${code}`).digest("hex");
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

function parseAddress(value: string): AccountAddress {
  try {
    const parsed: unknown = JSON.parse(value || "{}");
    return cleanAddress(parsed);
  } catch {
    return cleanAddress({});
  }
}

/** Nome e WhatsApp ficam nas colunas de customers, não duplicados no JSON. */
function serializeAddress(address: AccountAddress): string {
  return JSON.stringify({
    cep: address.cep,
    street: address.street,
    number: address.number,
    complement: address.complement,
    district: address.district,
    city: address.city,
    uf: address.uf,
  });
}

function mapCustomer(row: CustomerRow): Customer {
  const address = parseAddress(row.address_json);
  const name = row.name || address.name;
  const whatsapp = row.whatsapp || address.whatsapp;
  return {
    id: row.id,
    email: row.email,
    name,
    whatsapp,
    address: { ...address, name, whatsapp },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function profileFromCustomer(customer: Customer): AccountProfile {
  return {
    email: customer.email,
    name: customer.name,
    whatsapp: customer.whatsapp,
    address: {
      ...customer.address,
      name: customer.name || customer.address.name,
      whatsapp: customer.whatsapp || customer.address.whatsapp,
    },
  };
}

async function findCustomerRowById(id: string): Promise<CustomerRow | undefined> {
  return db.first<CustomerRow>(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE id=?`,
    [id],
  );
}

async function findCustomerRowByEmail(email: string): Promise<CustomerRow | undefined> {
  return db.first<CustomerRow>(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE email=?`,
    [email],
  );
}

export async function findCustomerByEmail(email: string): Promise<Customer | undefined> {
  const row = await findCustomerRowByEmail(email);
  return row ? mapCustomer(row) : undefined;
}

export async function findCustomerById(id: string): Promise<Customer | undefined> {
  const row = await findCustomerRowById(id);
  return row ? mapCustomer(row) : undefined;
}

/**
 * Cria o token de acesso (gravado só como hash). Retorna `send: false` quando
 * outro pedido para o mesmo e-mail foi feito há menos de 60 s.
 */
export async function startLoginToken(input: {
  email: string;
  whatsapp: string;
  lang: AccountLang;
}): Promise<StartedLogin> {
  const at = nowIso();
  const recent = await db.first<{ created_at: string }>(
    "SELECT created_at FROM customer_login_tokens WHERE email=? ORDER BY created_at DESC LIMIT 1",
    [input.email],
  );
  if (recent && Date.now() - Date.parse(recent.created_at) < RESEND_COOLDOWN_MS) {
    return { token: "", code: "", lang: input.lang, send: false };
  }

  const token = newToken();
  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeExpiresAt = new Date(Date.now() + LOGIN_CODE_MINUTES * 60_000).toISOString();
  const expiresAt = new Date(Date.now() + LOGIN_TOKEN_MINUTES * 60_000).toISOString();
  // Um link novo invalida os anteriores ainda pendentes do mesmo e-mail; o
  // lote garante que nunca existam dois links válidos ao mesmo tempo.
  await db.batch([
    {
      sql: "UPDATE customer_login_tokens SET used_at=? WHERE email=? AND used_at IS NULL",
      params: [at, input.email],
    },
    {
      sql: `INSERT INTO customer_login_tokens
         (id,token_hash,email,whatsapp,lang,expires_at,created_at,code_hash,code_expires_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      params: [
        id,
        hashToken(token),
        input.email,
        input.whatsapp,
        input.lang,
        expiresAt,
        at,
        codeHash(id, code),
        codeExpiresAt,
      ],
    },
  ]);
  return { token, code, lang: input.lang, send: true };
}

/** Confere se o link ainda vale sem consumi-lo (para a página do botão Entrar). */
export async function previewLoginToken(token: string): Promise<LoginTokenPreview> {
  if (!token || token.length > 200) return { valid: false, lang: "pt" };
  const row = await db.first<{ lang: string }>(
    `SELECT lang FROM customer_login_tokens
     WHERE token_hash=? AND used_at IS NULL AND expires_at > ?`,
    [hashToken(token), nowIso()],
  );
  if (!row) return { valid: false, lang: "pt" };
  return { valid: true, lang: normalizeLang(row.lang) };
}

async function findOrCreateCustomerForLogin(email: string, whatsapp: string) {
  let row = await findCustomerRowByEmail(email);
  if (!row) {
    const at = nowIso();
    try {
      await db.run(
        `INSERT INTO customers (id,email,name,whatsapp,address_json,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?)`,
        [randomUUID(), email, "", whatsapp, serializeAddress(cleanAddress({})), at, at],
      );
    } catch {
      /* corrida com outro login do mesmo e-mail: relê abaixo */
    }
    row = await findCustomerRowByEmail(email);
  }
  if (!row) throw new Error("cliente não gravado");
  if (whatsapp && !row.whatsapp) {
    const at = nowIso();
    await db.run(
      "UPDATE customers SET whatsapp=?,updated_at=? WHERE id=?",
      [whatsapp, at, row.id],
    );
    row = (await findCustomerRowById(row.id)) ?? row;
  }
  return mapCustomer(row);
}

async function createCustomerSession(customerId: string): Promise<StartedSession> {
  const token = newToken();
  const at = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await db.run(
    `INSERT INTO customer_sessions (id,token_hash,customer_id,created_at,expires_at,last_seen_at)
     VALUES (?,?,?,?,?,?)`,
    [randomUUID(), hashToken(token), customerId, at, expiresAt, at],
  );
  return { token, expiresAt };
}

/**
 * Consome o token de login de forma atômica (uso único) e abre uma sessão.
 * Retorna null quando o link é inválido, expirou ou já foi usado.
 */
export async function consumeLoginToken(token: string): Promise<
  | {
      sessionToken: string;
      expiresAt: string;
      customer: Customer;
      lang: AccountLang;
    }
  | null
> {
  if (!token || token.length > 200) return null;
  const at = nowIso();
  const row = await db.first<LoginTokenRow>(
    `SELECT id,email,whatsapp,lang,expires_at,created_at FROM customer_login_tokens
     WHERE token_hash=? AND used_at IS NULL AND expires_at > ?`,
    [hashToken(token), at],
  );
  if (!row) return null;
  return openSession(row);
}

type OpenedSession = {
  sessionToken: string;
  expiresAt: string;
  customer: Customer;
  lang: AccountLang;
};

/**
 * Marca o pedido de login como usado e abre a sessão. Cliente e sessão são
 * preparados antes do UPDATE condicional: se o mesmo pedido tiver sido usado em
 * paralelo (link e código ao mesmo tempo), a sessão recém-criada é removida.
 */
async function openSession(row: LoginTokenRow): Promise<OpenedSession | null> {
  const at = nowIso();
  const customer = await findOrCreateCustomerForLogin(row.email, row.whatsapp);
  const session = await createCustomerSession(customer.id);
  const cleanup = () =>
    db.run("DELETE FROM customer_sessions WHERE token_hash=?", [hashToken(session.token)]).catch(
      () => {
        /* a sessão sem uso expira sozinha */
      },
    );
  let changes = 0;
  try {
    const result = await db.run(
      `UPDATE customer_login_tokens SET used_at=?
       WHERE id=? AND used_at IS NULL AND expires_at > ?`,
      [at, row.id, at],
    );
    changes = result.changes;
  } catch (error) {
    await cleanup();
    throw error;
  }
  if (changes <= 0) {
    await cleanup();
    return null;
  }
  return {
    sessionToken: session.token,
    expiresAt: session.expiresAt,
    customer,
    lang: normalizeLang(row.lang),
  };
}

/**
 * Entra com o código de 6 dígitos do último e-mail de acesso. Vale por
 * LOGIN_CODE_MINUTES e aceita LOGIN_CODE_ATTEMPTS tentativas; depois disso é
 * preciso pedir outro e-mail.
 */
export async function consumeLoginCode(
  emailInput: string,
  codeInput: string,
): Promise<{ ok: true; session: OpenedSession } | { ok: false; error: "code" | "expired" | "locked" }> {
  const email = normalizeEmail(emailInput);
  const code = String(codeInput || "").replace(/\D/g, "");
  if (!validEmail(email) || code.length !== 6) return { ok: false, error: "code" };
  const at = nowIso();
  const row = await db.first<LoginTokenRow & { code_hash: string | null; code_expires_at: string | null }>(
    `SELECT id,email,whatsapp,lang,expires_at,created_at,code_hash,code_expires_at
     FROM customer_login_tokens
     WHERE email=? AND used_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`,
    [email, at],
  );
  if (!row?.code_hash || !row.code_expires_at || row.code_expires_at <= at) {
    return { ok: false, error: "expired" };
  }
  // A tentativa conta antes da comparação: duas abas não ganham tentativas extras.
  const counted = await db.run(
    `UPDATE customer_login_tokens SET code_attempts=code_attempts+1
     WHERE id=? AND used_at IS NULL AND code_attempts < ?`,
    [row.id, LOGIN_CODE_ATTEMPTS],
  );
  if (counted.changes <= 0) return { ok: false, error: "locked" };
  const expected = Buffer.from(row.code_hash, "hex");
  const given = Buffer.from(codeHash(row.id, code), "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, error: "code" };
  }
  const session = await openSession(row);
  return session ? { ok: true, session } : { ok: false, error: "expired" };
}

export async function findCustomerSession(token: string): Promise<CustomerSession | null> {
  if (!token || token.length > 200) return null;
  const at = nowIso();
  const row = await db.first<SessionCustomerRow>(
    `SELECT s.id AS session_id, s.expires_at AS session_expires_at,
            s.last_seen_at AS session_last_seen_at,
            c.id,c.email,c.name,c.whatsapp,c.address_json,c.created_at,c.updated_at
     FROM customer_sessions s
     JOIN customers c ON c.id = s.customer_id
     WHERE s.token_hash=? AND s.expires_at > ?`,
    [hashToken(token), at],
  );
  if (!row) return null;
  const lastSeen = Date.parse(row.session_last_seen_at || "");
  if (!Number.isFinite(lastSeen) || Date.now() - lastSeen >= LAST_SEEN_UPDATE_MS) {
    try {
      await db.run("UPDATE customer_sessions SET last_seen_at=? WHERE id=?", [at, row.session_id]);
    } catch {
      /* best-effort: não impede a sessão */
    }
  }
  return { sessionId: row.session_id, customer: mapCustomer(row) };
}

export async function deleteCustomerSession(token: string): Promise<void> {
  if (!token) return;
  await db.run("DELETE FROM customer_sessions WHERE token_hash=?", [hashToken(token)]);
}

/** Mantém só produtos ativos do catálogo, quantidades 1–9, preço/imagem do servidor. */
export function sanitizeCart(raw: unknown): AccountCartLine[] {
  if (!Array.isArray(raw)) return [];
  const bySlug = new Map<string, AccountCartLine>();
  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== "object") continue;
    const src = entry as { slug?: unknown; qty?: unknown };
    const slug = String(src.slug || "");
    const product = PRODUCTS.find((item) => item.slug === slug && item.available);
    if (!product) continue;
    const qty = Math.floor(Number(src.qty));
    if (!Number.isFinite(qty) || qty < 1) continue;
    const current = bySlug.get(product.slug);
    bySlug.set(product.slug, {
      slug: product.slug,
      id: product.id,
      price: product.price,
      image: product.gallery[0],
      qty: Math.min(9, (current?.qty || 0) + qty),
    });
  }
  return [...bySlug.values()];
}

export async function getCustomerCart(customerId: string): Promise<AccountCartLine[]> {
  const row = await db.first<{ items_json: string }>(
    "SELECT items_json FROM customer_carts WHERE customer_id=?",
    [customerId],
  );
  if (!row) return [];
  try {
    return sanitizeCart(JSON.parse(row.items_json || "[]"));
  } catch {
    return [];
  }
}

export async function saveCustomerCart(
  customerId: string,
  raw: unknown,
): Promise<AccountCartLine[]> {
  const items = sanitizeCart(raw);
  const at = nowIso();
  await db.run(
    `INSERT INTO customer_carts (customer_id,items_json,updated_at) VALUES (?,?,?)
     ON CONFLICT(customer_id) DO UPDATE SET items_json=excluded.items_json, updated_at=excluded.updated_at`,
    [customerId, JSON.stringify(items), at],
  );
  return items;
}

export interface ProfileInput {
  name?: unknown;
  whatsapp?: unknown;
  address?: unknown;
}

export async function updateCustomerProfile(
  customerId: string,
  input: ProfileInput,
): Promise<Customer | null> {
  const row = await findCustomerRowById(customerId);
  if (!row) return null;
  const existing = mapCustomer(row);
  const inputAddress =
    input.address && typeof input.address === "object"
      ? (input.address as Record<string, unknown>)
      : {};
  const rawName =
    input.name !== undefined
      ? input.name
      : inputAddress.name !== undefined
        ? inputAddress.name
        : existing.name;
  const rawWhatsapp =
    input.whatsapp !== undefined
      ? input.whatsapp
      : inputAddress.whatsapp !== undefined
        ? inputAddress.whatsapp
        : existing.whatsapp;
  const merged = cleanAddress({
    ...existing.address,
    ...inputAddress,
    name: rawName,
    whatsapp: rawWhatsapp,
  });
  const at = nowIso();
  await db.run(
    "UPDATE customers SET name=?,whatsapp=?,address_json=?,updated_at=? WHERE id=?",
    [merged.name, merged.whatsapp, serializeAddress(merged), at, customerId],
  );
  return {
    ...existing,
    name: merged.name,
    whatsapp: merged.whatsapp,
    address: merged,
    updatedAt: at,
  };
}
