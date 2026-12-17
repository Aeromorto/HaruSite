import { randomUUID } from "node:crypto";
import { db } from "./db";

export type NewsletterLang = "pt" | "en";
export type NewsletterStatus = "pending" | "confirmed" | "unsubscribed";

export interface NewsletterSignup {
  id: string;
  email: string;
  lang: NewsletterLang;
  status: NewsletterStatus;
  token: string;
  updatedAt: string;
}

interface SignupRow {
  id: string;
  email: string;
  lang: string;
  status: string;
  token: string;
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Um clique duplo ou dois envios seguidos não disparam outro e-mail.
const RESEND_COOLDOWN_MS = 60_000;

const nowIso = () => new Date().toISOString();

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
    token: row.token,
    updatedAt: row.updated_at,
  };
}

const COLUMNS = "id,email,lang,status,token,updated_at";

async function byEmail(email: string) {
  const row = await db.first<SignupRow>(
    `SELECT ${COLUMNS} FROM newsletter_signups WHERE email=?`,
    [email],
  );
  return row ? mapRow(row) : undefined;
}

async function byToken(token: string) {
  const row = await db.first<SignupRow>(
    `SELECT ${COLUMNS} FROM newsletter_signups WHERE token=?`,
    [token],
  );
  return row ? mapRow(row) : undefined;
}

/**
 * Inicia a inscrição: grava/renova o token pendente e devolve o que o chamador
 * precisa para mandar o link de confirmação. E-mail já confirmado não reenvia.
 */
export async function startNewsletterSignup(
  email: string,
  lang: NewsletterLang,
): Promise<StartSignupResult> {
  const existing = await byEmail(email);
  if (existing?.status === "confirmed") {
    return { token: existing.token, lang: existing.lang, alreadyConfirmed: true, send: false };
  }
  if (
    existing?.status === "pending" &&
    Date.now() - Date.parse(existing.updatedAt) < RESEND_COOLDOWN_MS
  ) {
    return { token: existing.token, lang: existing.lang, alreadyConfirmed: false, send: false };
  }

  const token = randomUUID();
  const at = nowIso();
  if (existing) {
    await db.run(
      "UPDATE newsletter_signups SET status='pending',token=?,lang=?,updated_at=? WHERE id=?",
      [token, lang, at, existing.id],
    );
  } else {
    try {
      await db.run(
        `INSERT INTO newsletter_signups (id,email,lang,status,token,created_at,updated_at)
         VALUES (?,?,?,'pending',?,?,?)`,
        [randomUUID(), email, lang, token, at, at],
      );
    } catch {
      // Corrida com outro pedido do mesmo e-mail: reaproveita a linha existente.
      const again = await byEmail(email);
      if (!again) throw new Error("newsletter: insert falhou");
      if (again.status === "confirmed") {
        return { token: again.token, lang: again.lang, alreadyConfirmed: true, send: false };
      }
      await db.run(
        "UPDATE newsletter_signups SET status='pending',token=?,lang=?,updated_at=? WHERE id=?",
        [token, lang, at, again.id],
      );
    }
  }
  return { token, lang, alreadyConfirmed: false, send: true };
}

/** Confirma a inscrição pelo token do link. Idempotente para token já confirmado. */
export async function confirmNewsletterSignup(token: string): Promise<ConfirmResult> {
  const clean = String(token || "").trim();
  if (!clean || clean.length > 80) return { ok: false, lang: "pt" };
  const signup = await byToken(clean);
  if (!signup) return { ok: false, lang: "pt" };
  if (signup.status === "confirmed") return { ok: true, lang: signup.lang };
  if (signup.status !== "pending") return { ok: false, lang: signup.lang };
  const at = nowIso();
  await db.run(
    "UPDATE newsletter_signups SET status='confirmed',confirmed_at=?,updated_at=? WHERE id=? AND status='pending'",
    [at, at, signup.id],
  );
  return { ok: true, lang: signup.lang };
}
