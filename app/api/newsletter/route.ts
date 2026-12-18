import { after, NextResponse } from "next/server";
import { normalizeEmail, startNewsletterSignup, validEmail, type NewsletterLang } from "@/app/_lib/newsletter";
import { sendNewsletterConfirmation, siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`newsletter:${clientIp(request)}`, 20, 15 * 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const data = (await request.json().catch(() => null)) as {
    email?: unknown;
    lang?: unknown;
  } | null;
  const email = normalizeEmail(data?.email);
  if (!validEmail(email)) {
    return NextResponse.json({ ok: false, error: "email" }, { status: 400 });
  }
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
    return NextResponse.json({ ok: true, already: signup.alreadyConfirmed });
  } catch (error) {
    console.error("Falha ao registrar inscrição nas Cartas:", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
