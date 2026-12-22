"use client";

import Product from "../product/product";
import { PRODUCTS } from "@/app/_data/products";
import { useI18n } from "@/app/_lib/i18n";

export default function ProductsGallery() {
  const { t } = useI18n();

  return (
    <section className="section products" id="loja">
      <div className="products__head">
        <div>
          <p className="kicker reveal">{t("shop.kicker")}</p>
          <h2 className="products__title reveal">{t("shop.title")}</h2>
        </div>
      </div>
      <div className="products__grid">
        {PRODUCTS.map((product) => (
          <Product key={product.slug} product={product} />
        ))}
      </div>
    </section>
  );
}
