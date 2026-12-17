import type { MetadataRoute } from "next";
import { PRODUCTS } from "@/app/_data/products";
import { siteUrl } from "@/app/_lib/site";

/** Rotas públicas fixas. Páginas privadas, admin, API e redirects ficam fora. */
const STATIC_PATHS = [
  "/",
  "/products",
  "/microplastic",
  "/use-notes",
  "/privacy",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const paths = [
    ...STATIC_PATHS,
    ...PRODUCTS.map((product) => `/products/${product.slug}`),
  ];
  return paths.map((path) => ({ url: `${base}${path}` }));
}
