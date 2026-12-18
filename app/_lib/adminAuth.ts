import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

export const ADMIN_COOKIE = "haru_admin";
export const ADMIN_SESSION_HOURS = 12;

function secret() {
  return process.env.ADMIN_SESSION_SECRET || "";
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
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
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_HOURS * 3600_000).toISOString();
  await db.run("DELETE FROM admin_sessions WHERE expires_at<=?", [now.toISOString()]);
  await db.run(
    "INSERT INTO admin_sessions(id,token_hash,expires_at,created_at) VALUES(?,?,?,?)",
    [randomUUID(), hashToken(token), expiresAt, now.toISOString()],
  );
  return { token, expiresAt };
}

export async function revokeAdminSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await db.run("DELETE FROM admin_sessions WHERE token_hash=?", [hashToken(token)]);
}

export async function tokenValid(token: string | undefined) {
  if (!token || !secret()) return false;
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
