"use client";

import Product from "../product/product";
import { PRODUCTS } from "@/app/_data/products";
import { useI18n } from "@/app/_lib/i18n";

export default function ProductsIndex() {
  const { t } = useI18n();

  return (
    <main id="conteudo" tabIndex={-1}>
      <section className="section products">
        <div className="products__head">
          <div>
            <p className="kicker reveal">{t("shop.kicker")}</p>
            <h1 className="products__title reveal">{t("shop.title")}</h1>
            <p className="reveal">{t("shop.lead")}</p>
          </div>
        </div>
        <div className="products__grid">
          {PRODUCTS.map((product) => (
            <Product key={product.slug} product={product} />
          ))}
        </div>
      </section>
    </main>
  );
}
