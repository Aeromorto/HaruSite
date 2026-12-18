function env(name: string) {
  return (process.env[name] || "").trim();
}

/** URL pública da loja, usada no sitemap, robots.txt e links de e-mail. */
export function siteUrl() {
  return (env("SITE_URL") || "https://harunaturais.com.br").replace(/\/+$/, "");
}
