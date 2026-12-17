import { NextResponse } from "next/server";
import {
  consumeLoginToken,
  previewLoginToken,
  type AccountLang,
} from "@/app/_lib/customers";
import { setCustomerCookie } from "@/app/_lib/customerSession";
import { siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";

const COPY: Record<
  AccountLang,
  {
    htmlLang: string;
    title: string;
    heading: string;
    text: string;
    button: string;
    note: string;
    back: string;
    failTitle: string;
    failHeading: string;
    failText: string;
  }
> = {
  pt: {
    htmlLang: "pt-BR",
    title: "Entrar na HARU",
    heading: "Entrar na HARU",
    text: "Confirme que é você para acessar sua conta, recuperar seu carrinho e continuar a compra sem senha.",
    button: "Entrar",
    note: "O link vale por 30 minutos e só pode ser usado uma vez.",
    back: "Voltar para a HARU",
    failTitle: "Link inválido ou expirado",
    failHeading: "Link inválido ou expirado",
    failText: "Este link de acesso já foi usado ou expirou. Volte ao checkout e peça um novo link.",
  },
  en: {
    htmlLang: "en",
    title: "Sign in to HARU",
    heading: "Sign in to HARU",
    text: "Confirm it is you to access your account, recover your basket and continue checkout without a password.",
    button: "Sign in",
    note: "The link is valid for 30 minutes and can be used only once.",
    back: "Back to HARU",
    failTitle: "Invalid or expired link",
    failHeading: "Invalid or expired link",
    failText: "This access link has already been used or has expired. Go back to checkout and request a new link.",
  },
};

function escAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shell(lang: AccountLang, title: string, content: string): string {
  const copy = COPY[lang];
  return `<!doctype html>
<html lang="${copy.htmlLang}">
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

function confirmPage(lang: AccountLang, token: string): string {
  const copy = COPY[lang];
  return shell(
    lang,
    copy.title,
    `<h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${copy.heading}</h1>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#2c3328;">${copy.text}</p>
      <form method="post" action="/api/auth/verify" style="margin:0;">
        <input type="hidden" name="token" value="${escAttr(token)}" />
        <button type="submit" style="display:inline-block;width:100%;background:#2f3b28;color:#ffffff;border:0;border-radius:4px;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:14px 24px;cursor:pointer;">${copy.button}</button>
      </form>
      <p style="margin:20px 0 0 0;font-size:12px;line-height:1.6;color:#6b7264;">${copy.note}</p>`,
  );
}

function failPage(lang: AccountLang): string {
  const copy = COPY[lang];
  return shell(
    lang,
    copy.failTitle,
    `<h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${copy.failHeading}</h1>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#2c3328;">${copy.failText}</p>
      <a href="${siteUrl()}" style="display:inline-block;background:#2f3b28;color:#ffffff;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:13px 24px;border-radius:4px;">${copy.back}</a>`,
  );
}

function htmlPage(status: number, lang: AccountLang, html: string) {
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
  const token = url.searchParams.get("token") || "";
  const paramLang: AccountLang = url.searchParams.get("lang") === "en" ? "en" : "pt";
  try {
    const preview = await previewLoginToken(token);
    const lang = preview.valid ? preview.lang : paramLang;
    if (!preview.valid) return htmlPage(400, lang, failPage(lang));
    return htmlPage(200, lang, confirmPage(lang, token));
  } catch (error) {
    console.error("Falha ao validar link de acesso:", error);
    return htmlPage(500, paramLang, failPage(paramLang));
  }
}

export async function POST(request: Request) {
  if (!originOk(request)) {
    return htmlPage(403, "pt", failPage("pt"));
  }
  const token = await tokenFrom(request);
  const preview = await previewLoginToken(token).catch(() => ({ valid: false, lang: "pt" as const }));
  try {
    const result = await consumeLoginToken(token);
    if (!result) {
      return htmlPage(400, preview.lang, failPage(preview.lang));
    }
    const response = NextResponse.redirect(new URL("/?acesso=1", request.url), 303);
    setCustomerCookie(response, result.sessionToken);
    return response;
  } catch (error) {
    console.error("Falha ao confirmar link de acesso:", error);
    return htmlPage(500, preview.lang, failPage(preview.lang));
  }
}
