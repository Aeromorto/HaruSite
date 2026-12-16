import type { NextConfig } from "next";

// GitHub Pages serves the site from https://<user>.github.io/<repo>/, so every
// route and asset needs the repository name as a prefix. The deploy workflow
// feeds NEXT_PUBLIC_BASE_PATH from actions/configure-pages; it stays empty for
// local builds. Never add a trailing slash here.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Omit an empty basePath so Next doesn't emit a self-referencing preconnect.
  ...(basePath ? { basePath } : {}),
  // The public site used to be a static export for GitHub Pages. The admin
  // panel, order database and Mercado Pago routes need a Node server, so the
  // default build is a server (`npm run dev` / `npm run start`).
  images: {
    unoptimized: true
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

if (process.env.NODE_ENV === "development") {
  import("@opennextjs/cloudflare").then((m) =>
    m.initOpenNextCloudflareForDev(),
  );
}
