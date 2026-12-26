import { NextResponse } from "next/server";
import { consumeLoginCode, normalizeEmail, validEmail } from "@/app/_lib/customers";
import { setCustomerCookie } from "@/app/_lib/customerSession";
import { originOk } from "@/app/_lib/pay";
import { clientIp, hashedRateKey, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

/** Entra com o código de 6 dígitos do e-mail, no aparelho onde a compra está. */
export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const ipLimited = await rateLimit(`verify-code:${clientIp(request)}`, 30, 15 * 60_000);
  if (!ipLimited.ok) return tooManyRequests("rate", ipLimited.retryAfter);
  const data = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = normalizeEmail(data?.email);
  if (validEmail(email)) {
    const globalLimited = await rateLimit("verify-code:global", 900, 15 * 60_000);
    if (!globalLimited.ok) return tooManyRequests("rate", globalLimited.retryAfter);
    const emailLimited = await rateLimit(
      hashedRateKey("verify-code:email", email),
      10,
      15 * 60_000,
    );
    if (!emailLimited.ok) return tooManyRequests("rate", emailLimited.retryAfter);
  }
  try {
    const result = await consumeLoginCode(email, String(data?.code || ""));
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
