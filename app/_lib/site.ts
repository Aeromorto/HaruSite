import { adminHost } from "./hosts";

function env(name: string) {
  return (process.env[name] || "").trim();
}

/** URL pública da loja, usada no sitemap, robots.txt e links de e-mail. */
export function siteUrl() {
  return (env("SITE_URL") || "https://harunaturais.com.br").replace(/\/+$/, "");
}

/** URL pública do painel administrativo. */
export function adminUrl() {
  const configured = env("ADMIN_URL");
  if (configured) return configured.replace(/\/+$/, "");
  return `https://${adminHost()}`;
}
