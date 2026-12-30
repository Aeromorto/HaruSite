import { createHash } from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { db } from "./db";
import { ipBucket } from "./ipBucket";

function cleanIp(value: string | null) {
  return (value || "").trim().slice(0, 64);
}

function onCloudflareWorker() {
  try {
    return Boolean(getCloudflareContext().env);
  } catch {
    return false;
  }
}

/** IP do cliente para chaves de limite; IPv6 vem agrupado por /64. */
export function clientIp(request: Request): string {
  // A Cloudflare sobrescreve CF-Connecting-IP na borda; fora do Worker o
  // cabeçalho pode ser forjado pelo cliente. Só confie nele quando estamos
  // realmente no Worker (ou com configuração explícita de borda confiável).
  const trustCf =
    onCloudflareWorker() ||
    /^(1|true|yes|on)$/i.test((process.env.TRUST_CF_CONNECTING_IP || "").trim());
  if (trustCf) {
    const cf = cleanIp(request.headers.get("cf-connecting-ip"));
    if (cf) return ipBucket(cf);
  }

  // X-Forwarded-For/X-Real-IP só são confiáveis atrás de um proxy conhecido.
  // Em produção sem Cloudflare, habilite TRUST_PROXY=1 apenas se o proxy
  // sobrescrever esses cabeçalhos; caso contrário o cliente poderia forjá-los.
  const trustProxy = /^(1|true|yes|on)$/i.test((process.env.TRUST_PROXY || "").trim());
  if (trustProxy || process.env.NODE_ENV !== "production") {
    const real = cleanIp(request.headers.get("x-real-ip"));
    if (real) return ipBucket(real);
    const forwarded = cleanIp((request.headers.get("x-forwarded-for") || "").split(",")[0]);
    if (forwarded) return ipBucket(forwarded);
  }
  return "unknown";
}

/** Chave de rate limit sem gravar e-mail/IP em claro no banco. */
export function hashedRateKey(prefix: string, value: string) {
  return `${prefix}:${createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32)}`;
}

interface FallbackEntry {
  count: number;
  resetAt: number;
}

const fallbackWindows = new Map<string, FallbackEntry>();
const FALLBACK_MAX_KEYS = 10_000;

/**
 * Limite local usado apenas quando o banco falha: mantém uma barreira mínima
 * por isolate em vez de liberar tudo (fail-open) durante uma indisponibilidade.
 */
function fallbackRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): { ok: boolean; retryAfter: number } {
  if (fallbackWindows.size >= FALLBACK_MAX_KEYS) {
    for (const [entryKey, entry] of fallbackWindows) {
      if (entry.resetAt <= now) fallbackWindows.delete(entryKey);
    }
    if (fallbackWindows.size >= FALLBACK_MAX_KEYS) {
      const oldest = fallbackWindows.keys().next().value;
      if (oldest !== undefined) fallbackWindows.delete(oldest);
    }
  }
  const current = fallbackWindows.get(key);
  const entry =
    !current || current.resetAt <= now
      ? { count: 0, resetAt: now + windowMs }
      : current;
  entry.count += 1;
  fallbackWindows.set(key, entry);
  if (entry.count <= limit) return { ok: true, retryAfter: 0 };
  return {
    ok: false,
    retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

/**
 * Janela fixa persistida no banco. Retorna ok=false com segundos restantes
 * quando o limite for excedido. Em falha de banco, aplica o limite local em
 * memória para não deixar a rota aberta a abuso.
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
    return fallbackRateLimit(key, limit, windowMs, now);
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
