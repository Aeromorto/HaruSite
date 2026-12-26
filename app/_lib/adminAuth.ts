import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

export const ADMIN_COOKIE = "haru_admin";
export const ADMIN_SESSION_HOURS = 12;

function secret() {
  return process.env.ADMIN_SESSION_SECRET || "";
}

function hashToken(token: string) {
  const key = secret();
  if (!key) return "";
  const password = process.env.ADMIN_PASSWORD || "";
  // Inclui senha e segredo na chave: rotacionar qualquer um dos dois invalida
  // as sessões administrativas já emitidas.
  return createHmac("sha256", key)
    .update("haru-admin-session-v1\0")
    .update(password)
    .update("\0")
    .update(token)
    .digest("hex");
}

export function adminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && secret());
}

export function passwordMatches(input: string) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected || !input) return false;
  const a = createHmac("sha256", "haru-admin-password").update(input).digest();
  const b = createHmac("sha256", "haru-admin-password").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function createAdminSession(): Promise<{ token: string; expiresAt: string }> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_HOURS * 3600_000).toISOString();
  await db.batch([
    { sql: "DELETE FROM admin_sessions WHERE expires_at<=?", params: [nowIso] },
    {
      sql: "INSERT INTO admin_sessions(id,token_hash,expires_at,created_at) VALUES(?,?,?,?)",
      params: [randomUUID(), hashToken(token), expiresAt, nowIso],
    },
  ]);
  return { token, expiresAt };
}

export async function revokeAdminSession(token: string | undefined): Promise<void> {
  if (!token) return;
  const tokenHash = hashToken(token);
  if (!tokenHash) return;
  await db.run("DELETE FROM admin_sessions WHERE token_hash=?", [tokenHash]);
}

export async function tokenValid(token: string | undefined) {
  if (!token || !adminConfigured()) return false;
  const row = await db.first<{ id: string }>(
    "SELECT id FROM admin_sessions WHERE token_hash=? AND expires_at>?",
    [hashToken(token), new Date().toISOString()],
  );
  return Boolean(row);
}

export async function isAdmin() {
  const jar = await cookies();
  return tokenValid(jar.get(ADMIN_COOKIE)?.value);
}
