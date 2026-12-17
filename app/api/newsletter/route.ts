import { after, NextResponse } from "next/server";
import { normalizeEmail, startNewsletterSignup, validEmail, type NewsletterLang } from "@/app/_lib/newsletter";
import { sendNewsletterConfirmation, siteUrl } from "@/app/_lib/email";

export async function POST(request: Request) {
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
