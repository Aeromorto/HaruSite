import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "./db";

export type NewsletterLang = "pt" | "en";
export type NewsletterStatus = "pending" | "confirmed" | "unsubscribed";

export interface NewsletterSignup {
  id: string;
  email: string;
  lang: NewsletterLang;
  status: NewsletterStatus;
  updatedAt: string;
}

interface SignupRow {
  id: string;
  email: string;
  lang: string;
  status: string;
  token_hash: string | null;
  expires_at: string | null;
  updated_at: string;
}

export interface StartSignupResult {
  token: string;
  lang: NewsletterLang;
  /** Já existe inscrição confirmada para este e-mail. */
  alreadyConfirmed: boolean;
  /** false quando um pedido recente já gerou o link (evita reenvio em rajada). */
  send: boolean;
}

export interface ConfirmResult {
  ok: boolean;
  lang: NewsletterLang;
}

export interface PreviewResult {
  valid: boolean;
  lang: NewsletterLang;
  alreadyConfirmed: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_MS = 60_000;
export const NEWSLETTER_TOKEN_HOURS = 48;

const nowIso = () => new Date().toISOString();
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export function normalizeEmail(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 180);
}

export function validEmail(email: string): boolean {
  return email.length > 0 && email.length <= 180 && EMAIL_RE.test(email);
}

function langOf(value: string): NewsletterLang {
  return value === "en" ? "en" : "pt";
}

function statusOf(value: string): NewsletterStatus {
  return value === "confirmed" || value === "unsubscribed" ? value : "pending";
}

function mapRow(row: SignupRow): NewsletterSignup {
  return {
    id: row.id,
    email: row.email,
    lang: langOf(row.lang),
    status: statusOf(row.status),
    updatedAt: row.updated_at,
  };
}

const COLUMNS = "id,email,lang,status,token_hash,expires_at,updated_at";

async function byEmail(email: string) {
  const row = await db.first<SignupRow>(
    `SELECT ${COLUMNS} FROM newsletter_signups WHERE email=?`,
    [email],
  );
  return row ? mapRow(row) : undefined;
}

async function byToken(token: string) {
  const clean = String(token || "").trim();
  if (!clean || clean.length > 200) return undefined;
  const row = await db.first<SignupRow & { token_hash: string; expires_at: string }>(
    `SELECT ${COLUMNS} FROM newsletter_signups WHERE token_hash=?`,
    [hashToken(clean)],
  );
  return row ? row : undefined;
}

/**
 * Inicia a inscrição: grava/renova o hash do token pendente e devolve o token
 * em claro apenas para o chamador enviar no e-mail.
 */
export async function startNewsletterSignup(
  email: string,
  lang: NewsletterLang,
): Promise<StartSignupResult> {
  const existing = await byEmail(email);
  if (existing?.status === "confirmed") {
    return { token: "", lang: existing.lang, alreadyConfirmed: true, send: false };
  }
  if (
    existing?.status === "pending" &&
    Date.now() - Date.parse(existing.updatedAt) < RESEND_COOLDOWN_MS
  ) {
    return { token: "", lang: existing.lang, alreadyConfirmed: false, send: false };
  }

  const token = newToken();
  const tokenHash = hashToken(token);
  const at = nowIso();
  const expiresAt = new Date(Date.now() + NEWSLETTER_TOKEN_HOURS * 3600_000).toISOString();
  if (existing) {
    await db.run(
      "UPDATE newsletter_signups SET status='pending',token_hash=?,expires_at=?,lang=?,updated_at=? WHERE id=?",
      [tokenHash, expiresAt, lang, at, existing.id],
    );
  } else {
    try {
      await db.run(
        `INSERT INTO newsletter_signups (id,email,lang,status,token_hash,expires_at,created_at,updated_at)
         VALUES (?,?,?,'pending',?,?,?,?)`,
        [randomUUID(), email, lang, tokenHash, expiresAt, at, at],
      );
    } catch {
      // Corrida com outro pedido do mesmo e-mail: reaproveita a linha existente.
      const again = await byEmail(email);
      if (!again) throw new Error("newsletter: insert falhou");
      if (again.status === "confirmed") {
        return { token: "", lang: again.lang, alreadyConfirmed: true, send: false };
      }
      await db.run(
        "UPDATE newsletter_signups SET status='pending',token_hash=?,expires_at=?,lang=?,updated_at=? WHERE id=?",
        [tokenHash, expiresAt, lang, at, again.id],
      );
    }
  }
  return { token, lang, alreadyConfirmed: false, send: true };
}

/** Confirma por POST (nunca em GET). Idempotente para token já confirmado. */
export async function confirmNewsletterSignup(token: string): Promise<ConfirmResult> {
  const row = await byToken(token);
  if (!row) return { ok: false, lang: "pt" };
  const lang = langOf(row.lang);
  if (row.status === "confirmed") return { ok: true, lang };
  if (row.status !== "pending") return { ok: false, lang };
  if (!row.expires_at || row.expires_at <= nowIso()) return { ok: false, lang };
  const at = nowIso();
  await db.run(
    "UPDATE newsletter_signups SET status='confirmed',confirmed_at=?,updated_at=? WHERE id=? AND status='pending'",
    [at, at, row.id],
  );
  return { ok: true, lang };
}

/** GET só valida o link e mostra o botão; não altera o status. */
export async function previewNewsletterSignup(token: string): Promise<PreviewResult> {
  const row = await byToken(token);
  if (!row) return { valid: false, lang: "pt", alreadyConfirmed: false };
  const lang = langOf(row.lang);
  if (row.status === "confirmed") {
    return { valid: false, lang, alreadyConfirmed: true };
  }
  const valid =
    row.status === "pending" &&
    Boolean(row.expires_at) &&
    String(row.expires_at) > nowIso();
  return { valid, lang, alreadyConfirmed: false };
}
