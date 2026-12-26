import { after, NextResponse } from "next/server";
import { normalizeEmail, startNewsletterSignup, validEmail, type NewsletterLang } from "@/app/_lib/newsletter";
import { sendNewsletterConfirmation, siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";
import { clientIp, hashedRateKey, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const ipLimited = await rateLimit(`newsletter:${clientIp(request)}`, 20, 15 * 60_000);
  if (!ipLimited.ok) return tooManyRequests("rate", ipLimited.retryAfter);
  const data = (await request.json().catch(() => null)) as {
    email?: unknown;
    lang?: unknown;
  } | null;
  const email = normalizeEmail(data?.email);
  if (!validEmail(email)) {
    return NextResponse.json({ ok: false, error: "email" }, { status: 400 });
  }
  const globalLimited = await rateLimit("newsletter:global", 600, 15 * 60_000);
  if (!globalLimited.ok) return tooManyRequests("rate", globalLimited.retryAfter);
  const emailLimited = await rateLimit(
    hashedRateKey("newsletter:email", email),
    5,
    15 * 60_000,
  );
  if (!emailLimited.ok) return tooManyRequests("rate", emailLimited.retryAfter);
  const lang: NewsletterLang = data?.lang === "en" ? "en" : "pt";
  try {
    const signup = await startNewsletterSignup(email, lang);
    if (signup.send) {
      // O e-mail sai depois da resposta: a inscrição não espera pelo Resend.
      const confirmUrl = `${siteUrl()}/api/newsletter/confirm?token=${encodeURIComponent(signup.token)}&lang=${signup.lang}`;
      after(() =>
        sendNewsletterConfirmation({ email, confirmUrl, token: signup.token }),
      );
    }
    // Resposta genérica: não revela se o e-mail já está confirmado.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Falha ao registrar inscrição nas Cartas:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
