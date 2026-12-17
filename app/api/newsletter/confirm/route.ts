import { NextResponse } from "next/server";
import { confirmNewsletterSignup, type NewsletterLang } from "@/app/_lib/newsletter";
import { siteUrl } from "@/app/_lib/email";

const COPY: Record<
  NewsletterLang,
  { okHeading: string; okText: string; failHeading: string; failText: string; back: string }
> = {
  pt: {
    okHeading: "Inscrição confirmada",
    okText: "Pronto. As próximas Cartas da HARU chegam no seu e-mail.",
    failHeading: "Link inválido",
    failText: "Este link de confirmação não vale mais. Peça uma nova inscrição no site.",
    back: "Voltar para a HARU",
  },
  en: {
    okHeading: "Subscription confirmed",
    okText: "Done. The next HARU Letters will arrive in your inbox.",
    failHeading: "Invalid link",
    failText: "This confirmation link is no longer valid. Sign up again on the site.",
    back: "Back to HARU",
  },
};

function page(lang: NewsletterLang, ok: boolean): string {
  const copy = COPY[lang];
  const heading = ok ? copy.okHeading : copy.failHeading;
  const text = ok ? copy.okText : copy.failText;
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "pt-BR"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading} — HARU</title></head>
<body style="margin:0;padding:0;background:#f6f1e8;color:#2c3328;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;">
    <div style="max-width:440px;width:100%;background:#fffdf8;border:1px solid #e4dccb;border-radius:6px;padding:36px 32px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;letter-spacing:8px;color:#2f3b28;margin-bottom:22px;">HARU</div>
      <h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${heading}</h1>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#2c3328;">${text}</p>
      <a href="${siteUrl()}" style="display:inline-block;background:#2f3b28;color:#ffffff;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:13px 24px;border-radius:4px;">${copy.back}</a>
    </div>
  </main>
</body>
</html>`;
}

function htmlPage(status: number, lang: NewsletterLang, ok: boolean) {
  return new NextResponse(page(lang, ok), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const paramLang: NewsletterLang = url.searchParams.get("lang") === "en" ? "en" : "pt";
  try {
    const result = await confirmNewsletterSignup(url.searchParams.get("token") || "");
    const lang = result.ok ? result.lang : paramLang;
    return htmlPage(result.ok ? 200 : 400, lang, result.ok);
  } catch (error) {
    console.error("Falha ao confirmar inscrição nas Cartas:", error);
    return htmlPage(500, paramLang, false);
  }
}
