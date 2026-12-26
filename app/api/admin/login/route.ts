import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_HOURS,
  adminConfigured,
  createAdminSession,
  passwordMatches,
} from "@/app/_lib/adminAuth";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json(
      { ok: false, error: "origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!adminConfigured()) {
    return NextResponse.json(
      { ok: false, error: "unconfigured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const ip = clientIp(request);
  const ipLimited = await rateLimit(`admin-login:${ip}`, 10, 15 * 60_000);
  if (!ipLimited.ok) return tooManyRequests("rate", ipLimited.retryAfter);
  const globalLimited = await rateLimit("admin-login:global", 300, 15 * 60_000);
  if (!globalLimited.ok) return tooManyRequests("rate", globalLimited.retryAfter);

  const data = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!passwordMatches(String(data?.password || ""))) {
    return NextResponse.json(
      { ok: false, error: "denied" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const session = await createAdminSession();
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ADMIN_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_HOURS * 60 * 60,
  });
  return response;
}
