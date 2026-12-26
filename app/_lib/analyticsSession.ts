import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const ANALYTICS_COOKIE = "haru_visita";
export const ANALYTICS_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function secret() {
  return (process.env.ANALYTICS_COOKIE_SECRET || process.env.ADMIN_SESSION_SECRET || "").trim();
}

function signature(id: string) {
  const key = secret();
  if (!key) return "";
  return createHmac("sha256", key)
    .update(`haru-analytics:${id}`)
    .digest("base64url")
    .slice(0, 22);
}

export function createAnalyticsToken(): string {
  const id = randomUUID();
  const sig = signature(id);
  return sig ? `${id}.${sig}` : id;
}

export function analyticsSessionIdFromValue(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 120) return "";
  const dot = raw.indexOf(".");
  const id = dot >= 0 ? raw.slice(0, dot) : raw;
  const sig = dot >= 0 ? raw.slice(dot + 1) : "";
  if (!UUID_RE.test(id)) return "";
  const expected = signature(id);
  if (expected) {
    if (!sig) return "";
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return "";
  } else if (sig) {
    return "";
  }
  return id;
}

function cookieValue(header: string | null, name: string) {
  for (const part of (header || "").split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return "";
    }
  }
  return "";
}

export function analyticsSessionId(request: Request): string {
  return analyticsSessionIdFromValue(cookieValue(request.headers.get("cookie"), ANALYTICS_COOKIE));
}
