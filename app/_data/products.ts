import { asset } from "@/app/_lib/assets";

/**
 * O catálogo guarda apenas dados que não mudam com o idioma (slug, preço,
 * galeria). Nome, descrições, textos alternativos e especificações vêm de
 * `_data/translations.json` pela chave `prefix.*`, para acompanhar o seletor de
 * idioma sem duplicar conteúdo.
 */
export interface ProductShape {
  slug: string;
  id: "p1" | "p2" | "p3" | "p4";
  prefix: "p1" | "p2" | "p3" | "p4";
  /** Nome comercial curto usado em etiqueta, pagamento e e-mail. */
  title: string;
  price: number;
  /** `false` mantém o produto na vitrine, sem compra nem frete. Para vender, troque para `true`. */
  available: boolean;
  /** Peso relativo usado no frete (mesmo `data-weight` do site antigo). */
  weight: number;
  gallery: string[];
}

export interface SpecShape {
  /** Chave do rótulo, ex.: `spec.handle`. */
  label: string;
  /** Chave do valor, ex.: `p1.handle`. */
  value: string;
}

/** Coleção ativa na V6.2 (apenas escovas: individual, duo e casa de quatro). */
export const PRODUCTS: ProductShape[] = [
  {
    slug: "escova",
    id: "p1",
    prefix: "p1",
    title: "Escova de bambu",
    price: 42,
    available: true,
    weight: 1,
    gallery: [
      asset("/background/product-escova.jpg"),
      asset("/background/product-escova-2.jpg"),
      asset("/background/product-escova-3.jpg"),
      asset("/background/product-escova-4.jpg"),
    ],
  },
  {
    slug: "kit",
    id: "p2",
    prefix: "p2",
    title: "Par",
    price: 75,
    available: true,
    weight: 2,
    gallery: [asset("/background/product-kit.jpg")],
  },
  {
    slug: "kit-quatro",
    id: "p4",
    prefix: "p4",
    title: "Casa",
    price: 145,
    available: true,
    weight: 4,
    gallery: [
      asset("/background/product-casa-1.jpg"),
      asset("/background/product-casa-2.jpg"),
      asset("/background/product-casa-3.jpg"),
      asset("/background/product-casa-4.jpg"),
    ],
  },
];

/** Todos os produtos incluindo os descontinuados mantidos para histórico/redirecionamento. */
export const ALL_PRODUCTS: ProductShape[] = [
  ...PRODUCTS,
  {
    slug: "suporte",
    id: "p3",
    prefix: "p3",
    title: "Suporte de pedra",
    price: 62,
    available: false,
    weight: 3,
    gallery: [
      asset("/background/product-suporte.jpg"),
      asset("/background/product-suporte-2.jpg"),
      asset("/background/product-suporte-3.jpg"),
      asset("/background/product-suporte-4.jpg"),
    ],
  },
];

/** Especificações na mesma ordem da página de produto da V6.2. */
export const SPECS: Record<string, SpecShape[]> = {
  escova: [
    { label: "spec.handle", value: "p1.handle" },
    { label: "spec.bristle", value: "p1.bristle" },
    { label: "spec.care", value: "p1.care" },
  ],
  kit: [
    { label: "spec.handle", value: "p2.handle" },
    { label: "spec.bristle", value: "p2.bristle" },
    { label: "spec.care", value: "p2.care" },
  ],
  "kit-quatro": [
    { label: "spec.handle", value: "p4.handle" },
    { label: "spec.bristle", value: "p4.bristle" },
    { label: "spec.care", value: "p4.care" },
  ],
  suporte: [
    { label: "spec.handle", value: "p3.handle" },
    { label: "spec.bristle", value: "p3.bristle" },
    { label: "spec.care", value: "p3.care" },
  ],
};

export function getProduct(slug: string): ProductShape | undefined {
  return ALL_PRODUCTS.find((p) => p.slug === slug);
}
