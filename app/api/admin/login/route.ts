import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminConfigured, adminToken, passwordMatches } from "@/app/_lib/adminAuth";

export async function POST(request: Request) {
  if (!adminConfigured()) {
    return NextResponse.json({ ok: false, error: "unconfigured" }, { status: 503 });
  }
  const data = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!passwordMatches(String(data?.password || ""))) {
    return NextResponse.json({ ok: false, error: "denied" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, adminToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
