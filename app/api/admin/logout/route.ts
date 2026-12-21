import { NextResponse } from "next/server";
import { ADMIN_COOKIE, revokeAdminSession } from "@/app/_lib/adminAuth";
import { originOk } from "@/app/_lib/pay";
import { isAdminHost } from "@/app/_lib/hosts";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const token = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE}=`))
    ?.slice(ADMIN_COOKIE.length + 1);
  try {
    await revokeAdminSession(token ? decodeURIComponent(token) : undefined);
  } catch (error) {
    console.error("Falha ao revogar sessão admin:", error instanceof Error ? error.message : "erro");
  }
  const response = NextResponse.redirect(
    new URL(isAdminHost(request.headers.get("host")) ? "/login" : "/admin/login", request.url),
    303,
  );
  response.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
