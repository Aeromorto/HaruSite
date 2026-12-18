import { NextResponse } from "next/server";
import {
  confirmNewsletterSignup,
  previewNewsletterSignup,
  type NewsletterLang,
} from "@/app/_lib/newsletter";
import { siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

const COPY: Record<
  NewsletterLang,
  {
    okHeading: string;
    okText: string;
    failHeading: string;
    failText: string;
    back: string;
    confirmHeading: string;
    confirmText: string;
    confirmButton: string;
  }
> = {
  pt: {
    okHeading: "Inscrição confirmada",
    okText: "Pronto. As próximas Cartas da HARU chegam no seu e-mail.",
    failHeading: "Link inválido",
    failText: "Este link de confirmação não vale mais. Peça uma nova inscrição no site.",
    back: "Voltar para a HARU",
    confirmHeading: "Confirme sua inscrição",
    confirmText: "Clique abaixo para confirmar que deseja receber as Cartas da HARU.",
    confirmButton: "Confirmar inscrição",
  },
  en: {
    okHeading: "Subscription confirmed",
    okText: "Done. The next HARU Letters will arrive in your inbox.",
    failHeading: "Invalid link",
    failText: "This confirmation link is no longer valid. Sign up again on the site.",
    back: "Back to HARU",
    confirmHeading: "Confirm your subscription",
    confirmText: "Click below to confirm you want to receive HARU Letters.",
    confirmButton: "Confirm subscription",
  },
};

function escAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shell(lang: NewsletterLang, title: string, content: string): string {
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "pt-BR"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — HARU</title></head>
<body style="margin:0;padding:0;background:#f6f1e8;color:#2c3328;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;">
    <div style="max-width:440px;width:100%;background:#fffdf8;border:1px solid #e4dccb;border-radius:6px;padding:36px 32px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;letter-spacing:8px;color:#2f3b28;margin-bottom:22px;">HARU</div>
      ${content}
    </div>
  </main>
</body>
</html>`;
}

function resultPage(lang: NewsletterLang, ok: boolean): string {
  const copy = COPY[lang];
  const heading = ok ? copy.okHeading : copy.failHeading;
  const text = ok ? copy.okText : copy.failText;
  return shell(
    lang,
    heading,
    `<h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${heading}</h1>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#2c3328;">${text}</p>
      <a href="${siteUrl()}" style="display:inline-block;background:#2f3b28;color:#ffffff;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:13px 24px;border-radius:4px;">${copy.back}</a>`,
  );
}

function confirmPage(lang: NewsletterLang, token: string): string {
  const copy = COPY[lang];
  return shell(
    lang,
    copy.confirmHeading,
    `<h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${copy.confirmHeading}</h1>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#2c3328;">${copy.confirmText}</p>
      <form method="post" action="/api/newsletter/confirm">
        <input type="hidden" name="token" value="${escAttr(token)}" />
        <button type="submit" style="display:inline-block;width:100%;background:#2f3b28;color:#ffffff;border:0;border-radius:4px;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:14px 24px;cursor:pointer;">${copy.confirmButton}</button>
      </form>`,
  );
}

function htmlPage(status: number, html: string) {
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "X-Frame-Options": "DENY",
    },
  });
}

async function tokenFrom(request: Request): Promise<string> {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const data = (await request.json().catch(() => null)) as { token?: unknown } | null;
    return String(data?.token || "");
  }
  const form = await request.formData().catch(() => null);
  return String(form?.get("token") || "");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const paramLang: NewsletterLang = url.searchParams.get("lang") === "en" ? "en" : "pt";
  const token = url.searchParams.get("token") || "";
  try {
    const preview = await previewNewsletterSignup(token);
    const lang = preview.valid || preview.alreadyConfirmed ? preview.lang : paramLang;
    if (preview.alreadyConfirmed) return htmlPage(200, resultPage(lang, true));
    if (!preview.valid) return htmlPage(400, resultPage(lang, false));
    return htmlPage(200, confirmPage(lang, token));
  } catch (error) {
    console.error("Falha ao validar inscrição nas Cartas:", error);
    return htmlPage(500, resultPage(paramLang, false));
  }
}

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`newsletter-confirm:${clientIp(request)}`, 30, 10 * 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const token = await tokenFrom(request);
  try {
    const result = await confirmNewsletterSignup(token);
    return htmlPage(result.ok ? 200 : 400, resultPage(result.lang, result.ok));
  } catch (error) {
    console.error("Falha ao confirmar inscrição nas Cartas:", error);
    return htmlPage(500, resultPage("pt", false));
  }
}
