import { NextResponse, type NextRequest } from "next/server";
import {
  ANALYTICS_COOKIE,
  ANALYTICS_COOKIE_MAX_AGE,
  analyticsSessionIdFromValue,
  createAnalyticsToken,
} from "@/app/_lib/analyticsSession";
import { isAdminHost, normalizeHost } from "@/app/_lib/hosts";
import { adminUrl } from "@/app/_lib/site";

function adminOriginFor(request: NextRequest, host: string) {
  if (
    process.env.NODE_ENV !== "production" &&
    (host === "localhost" || host === "127.0.0.1")
  ) {
    const port = request.nextUrl.port ? `:${request.nextUrl.port}` : "";
    return `${request.nextUrl.protocol}//admin.localhost${port}`;
  }
  return adminUrl();
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://sdk.mercadopago.com${
      isDev ? " 'unsafe-eval'" : ""
    }`,
    "style-src 'self' 'unsafe-inline' https://*.mlstatic.com https://*.mercadopago.com https://*.mercadolibre.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://*.mlstatic.com",
    `connect-src 'self' https://*.mlstatic.com https://api.mercadopago.com https://*.mercadopago.com https://*.mercadolibre.com${
      isDev ? " ws: wss:" : ""
    }`,
    "frame-src 'self' https://*.mercadopago.com https://*.mercadolibre.com https://*.mercadolivre.com.br",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const url = request.nextUrl.clone();
  const host = normalizeHost(request.headers.get("host") || request.nextUrl.host);

  // Canoniza o alias www para o domínio público configurado em SITE_URL.
  if (process.env.NODE_ENV === "production") {
    try {
      const site = new URL(process.env.SITE_URL || "https://harunaturais.com.br");
      const siteHost = normalizeHost(site.host);
      if (siteHost && !siteHost.startsWith("www.") && host === `www.${siteHost}`) {
        url.host = site.host;
        url.protocol = site.protocol;
        return NextResponse.redirect(url, 308);
      }
    } catch {
      // SITE_URL inválida: segue sem redirecionar
    }
  }

  const onAdminHost = isAdminHost(host);
  const isAdminPath = url.pathname === "/admin" || url.pathname.startsWith("/admin/");

  // 1. Acesso pelo subdomínio admin: /pedidos vira /admin/pedidos internamente.
  if (onAdminHost) {
    // Canoniza /admin/... para a URL limpa, sem duplicar o prefixo.
    if (isAdminPath) {
      const stripped = url.pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
      url.pathname = stripped;
      return NextResponse.redirect(url, 308);
    }

    url.pathname = url.pathname === "/" ? "/admin" : `/admin${url.pathname}`;
    const response = NextResponse.rewrite(url, {
      request: { headers: requestHeaders },
    });
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  // 2. No domínio público, /admin vai para o subdomínio administrativo.
  if (isAdminPath) {
    const stripped = url.pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
    const target = new URL(`${adminOriginFor(request, host)}${stripped}`);
    target.search = url.search;
    return NextResponse.redirect(target, 308);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (!analyticsSessionIdFromValue(request.cookies.get(ANALYTICS_COOKIE)?.value)) {
    response.cookies.set(ANALYTICS_COOKIE, createAnalyticsToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ANALYTICS_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
