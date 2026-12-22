"use client";

import Link from "next/link";
import { useState } from "react";
import { money, useI18n } from "@/app/_lib/i18n";
import type { ProductShape } from "@/app/_data/products";

export default function Product({ product }: { product: ProductShape }) {
  const { t } = useI18n();
  const [frame, setFrame] = useState(0);

  function scrub(event: React.MouseEvent<HTMLAnchorElement>) {
    if (product.gallery.length < 2) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.min(0.999, Math.max(0, (event.clientX - rect.left) / rect.width));
    setFrame(Math.min(product.gallery.length - 1, Math.floor(ratio * product.gallery.length)));
  }

  return (
    <article className="card reveal">
      <Link
        className="card__media"
        href={`/products/${product.slug}`}
        data-scrub
        onMouseMove={scrub}
        onMouseLeave={() => setFrame(0)}
      >
        <span className="card__track" style={{ transform: `translateX(-${frame * 100}%)` }}>
          {product.gallery.map((src, index) => (
            <img
              key={src}
              src={src}
              alt={index === 0 ? t(`${product.prefix}.alt`) : ""}
              aria-hidden={index === 0 ? undefined : true}
            />
          ))}
        </span>
      </Link>
      <div className="card__body">
        <h3 className="card__name">
          <Link href={`/products/${product.slug}`}>{t(`${product.prefix}.name`)}</Link>
        </h3>
        <p className="card__meta">{t(`${product.prefix}.meta`)}</p>
        <div className="card__row">
          <span className="card__price">{money(product.price)}</span>
          <Link className="card__link" href={`/products/${product.slug}`}>
            {t("product.view")}
          </Link>
        </div>
      </div>
    </article>
  );
}
