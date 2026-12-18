import { NextResponse } from "next/server";
import { db } from "./db";

export function clientIp(request: Request): string {
  const cf = (request.headers.get("cf-connecting-ip") || "").trim();
  if (cf) return cf;
  const forwarded = (request.headers.get("x-forwarded-for") || "").split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return "unknown";
}

/**
 * Janela fixa persistida no banco. Retorna ok=false com segundos restantes
 * quando o limite for excedido. Em falha de banco, não derruba a rota.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Date.now();
  const resetAt = now + windowMs;
  try {
    const row = await db.first<{ count: number; reset_at: number }>(
      `INSERT INTO rate_limits(key,count,reset_at) VALUES(?,1,?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= ? THEN ? ELSE rate_limits.reset_at END
       RETURNING count, reset_at`,
      [key, resetAt, now, now, resetAt],
    );
    const count = Number(row?.count ?? 1);
    const reset = Number(row?.reset_at ?? resetAt);
    if (count <= limit) return { ok: true, retryAfter: 0 };
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((reset - now) / 1000)),
    };
  } catch (error) {
    console.error("Rate limit indisponível:", error instanceof Error ? error.message : "erro");
    return { ok: true, retryAfter: 0 };
  }
}

export function tooManyRequests(error: string, retryAfter: number, headers?: HeadersInit) {
  return NextResponse.json(
    { ok: false, error },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfter),
        "Cache-Control": "no-store",
        ...(headers || {}),
      },
    },
  );
}
