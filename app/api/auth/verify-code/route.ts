import { NextResponse } from "next/server";
import { consumeLoginCode } from "@/app/_lib/customers";
import { setCustomerCookie } from "@/app/_lib/customerSession";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

/** Entra com o código de 6 dígitos do e-mail, no aparelho onde a compra está. */
export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`verify-code:${clientIp(request)}`, 30, 15 * 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const data = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  try {
    const result = await consumeLoginCode(String(data?.email || ""), String(data?.code || ""));
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }
    const response = NextResponse.json({ ok: true });
    setCustomerCookie(response, result.session.sessionToken);
    return response;
  } catch (error) {
    console.error("Falha ao conferir código de acesso:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
