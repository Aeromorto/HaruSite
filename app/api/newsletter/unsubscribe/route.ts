import { NextResponse } from "next/server";
import {
  previewNewsletterUnsubscribe,
  unsubscribeNewsletterSignup,
  type NewsletterLang,
} from "@/app/_lib/newsletter";
import { siteUrl } from "@/app/_lib/email";
import { originOk } from "@/app/_lib/pay";
import { clientIp, rateLimit, tooManyRequests } from "@/app/_lib/rateLimit";

const COPY: Record<
  NewsletterLang,
  {
    confirmTitle: string;
    confirmText: string;
    confirmButton: string;
    doneTitle: string;
    doneText: string;
    failTitle: string;
    failText: string;
    back: string;
  }
> = {
  pt: {
    confirmTitle: "Descadastrar das Cartas",
    confirmText: "Confirme para não receber mais as Cartas da HARU.",
    confirmButton: "Descadastrar",
    doneTitle: "Inscrição removida",
    doneText: "Você não receberá mais as Cartas da HARU.",
    failTitle: "Link inválido",
    failText: "Este link de descadastro não vale mais.",
    back: "Voltar para a HARU",
  },
  en: {
    confirmTitle: "Unsubscribe from Letters",
    confirmText: "Confirm to stop receiving HARU Letters.",
    confirmButton: "Unsubscribe",
    doneTitle: "Subscription removed",
    doneText: "You will no longer receive HARU Letters.",
    failTitle: "Invalid link",
    failText: "This unsubscribe link is no longer valid.",
    back: "Back to HARU",
  },
};

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function page(lang: NewsletterLang, title: string, body: string, status = 200) {
  const copy = COPY[lang];
  const html = `<!doctype html>
<html lang="${lang === "en" ? "en" : "pt-BR"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — HARU</title></head>
<body style="margin:0;background:#f6f1e8;color:#2c3328;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;">
    <div style="max-width:440px;width:100%;background:#fffdf8;border:1px solid #e4dccb;border-radius:6px;padding:36px 32px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;letter-spacing:8px;color:#2f3b28;margin-bottom:22px;">HARU</div>
      <h1 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.2;color:#2f3b28;">${title}</h1>
      ${body}
      <a href="${siteUrl()}" style="display:inline-block;margin-top:22px;background:#2f3b28;color:#ffffff;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:13px 24px;border-radius:4px;">${copy.back}</a>
    </div>
  </main>
</body>
</html>`;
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
  const lang: NewsletterLang = url.searchParams.get("lang") === "en" ? "en" : "pt";
  const token = url.searchParams.get("token") || "";
  try {
    const preview = await previewNewsletterUnsubscribe(token);
    const copy = COPY[preview.valid || preview.alreadyUnsubscribed ? preview.lang : lang];
    if (preview.alreadyUnsubscribed) {
      return page(preview.lang, copy.doneTitle, `<p style="font-size:15px;line-height:1.6;">${copy.doneText}</p>`);
    }
    if (!preview.valid) {
      return page(lang, copy.failTitle, `<p style="font-size:15px;line-height:1.6;">${copy.failText}</p>`, 400);
    }
    return page(
      preview.lang,
      copy.confirmTitle,
      `<p style="font-size:15px;line-height:1.6;">${copy.confirmText}</p>
       <form method="post" action="/api/newsletter/unsubscribe">
         <input type="hidden" name="token" value="${esc(token)}" />
         <button type="submit" style="display:inline-block;width:100%;margin-top:16px;background:#2f3b28;color:#ffffff;border:0;border-radius:4px;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:14px 24px;cursor:pointer;">${copy.confirmButton}</button>
       </form>`,
    );
  } catch (error) {
    console.error("Falha ao validar descadastro das Cartas:", error);
    return page(lang, COPY[lang].failTitle, `<p style="font-size:15px;line-height:1.6;">${COPY[lang].failText}</p>`, 500);
  }
}

export async function POST(request: Request) {
  if (!originOk(request)) {
    return NextResponse.json({ ok: false, error: "origin" }, { status: 403 });
  }
  const limited = await rateLimit(`newsletter-unsubscribe:${clientIp(request)}`, 30, 10 * 60_000);
  if (!limited.ok) return tooManyRequests("rate", limited.retryAfter);
  const token = await tokenFrom(request);
  try {
    const result = await unsubscribeNewsletterSignup(token);
    const copy = COPY[result.lang];
    return result.ok
      ? page(result.lang, copy.doneTitle, `<p style="font-size:15px;line-height:1.6;">${copy.doneText}</p>`)
      : page(result.lang, copy.failTitle, `<p style="font-size:15px;line-height:1.6;">${copy.failText}</p>`, 400);
  } catch (error) {
    console.error("Falha ao descadastrar das Cartas:", error);
    return page("pt", COPY.pt.failTitle, `<p style="font-size:15px;line-height:1.6;">${COPY.pt.failText}</p>`, 500);
  }
}
