function env(name: string) {
  return (process.env[name] || "").trim();
}

export function normalizeHost(value: string | null | undefined) {
  if (!value) return "";
  return value.trim().toLowerCase().replace(/:\d+$/, "");
}

function siteHost() {
  try {
    return new URL(env("SITE_URL") || "https://harunaturais.com.br").hostname.toLowerCase();
  } catch {
    return "harunaturais.com.br";
  }
}

export function adminHost() {
  const configured = env("ADMIN_URL");
  if (configured) {
    try {
      return new URL(configured).hostname.toLowerCase();
    } catch {
      // cai no padrão admin.<domínio da loja>
    }
  }
  return `admin.${siteHost()}`;
}

export function isAdminHost(value: string | null | undefined) {
  const host = normalizeHost(value);
  if (!host) return false;
  if (process.env.NODE_ENV !== "production") {
    return host === "admin.localhost" || host.startsWith("admin.");
  }
  return host === adminHost();
}
