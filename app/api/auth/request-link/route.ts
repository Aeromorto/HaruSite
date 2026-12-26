import { after, NextResponse } from "next/server";
import {
  normalizeEmail,
  normalizeLang,
  normalizeWhatsapp,
  startLoginToken,
  validEmail,
} from "@/app/_lib/customers";
import { sendAccessLink, siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";
import { clientIp, hashedRateKey, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const ipLimited = await rateLimit(`request-link:${clientIp(request)}`, 20, 15 * 60_000);
  if (!ipLimited.ok) return tooManyRequests("rate", ipLimited.retryAfter);
  const data = (await request.json().catch(() => null)) as {
    email?: unknown;
    whatsapp?: unknown;
    lang?: unknown;
  } | null;
  const email = normalizeEmail(data?.email);
  const whatsapp = normalizeWhatsapp(data?.whatsapp);
  if (!validEmail(email)) {
    return NextResponse.json({ ok: false, error: "email" }, { status: 400 });
  }
  if (whatsapp.length < 10) {
    return NextResponse.json({ ok: false, error: "whatsapp" }, { status: 400 });
  }
  const globalLimited = await rateLimit("request-link:global", 600, 15 * 60_000);
  if (!globalLimited.ok) return tooManyRequests("rate", globalLimited.retryAfter);
  const emailLimited = await rateLimit(
    hashedRateKey("request-link:email", email),
    5,
    15 * 60_000,
  );
  if (!emailLimited.ok) return tooManyRequests("rate", emailLimited.retryAfter);
  const emailDayLimited = await rateLimit(
    hashedRateKey("request-link:email-day", email),
    12,
    24 * 60 * 60_000,
  );
  if (!emailDayLimited.ok) return tooManyRequests("rate", emailDayLimited.retryAfter);
  const lang = normalizeLang(data?.lang);
  try {
    const started = await startLoginToken({ email, whatsapp, lang });
    if (started.send && started.token) {
      // O link sai depois da resposta: o checkout não espera o Resend.
      const verifyUrl = `${siteUrl()}/api/auth/verify?token=${encodeURIComponent(started.token)}&lang=${started.lang}`;
      after(() =>
        sendAccessLink({ email, url: verifyUrl, token: started.token, code: started.code }),
      );
    }
    // Resposta sempre igual para não revelar se o e-mail já tem conta.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Falha ao gerar link de acesso:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
