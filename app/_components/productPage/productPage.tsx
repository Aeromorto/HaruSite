"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { asset } from "@/app/_lib/assets";
import { money, useI18n } from "@/app/_lib/i18n";
import { SPECS, type ProductShape } from "@/app/_data/products";
import { track } from "@/app/_lib/trackClient";
import { useCart } from "../cart/cartContext";
import { useCartUi } from "../cart/cartShell";
import Shipping from "../shipping/shipping";

export default function ProductPage({
  product,
  collection,
}: {
  product: ProductShape;
  collection: ProductShape[];
}) {
  const { t } = useI18n();
  const { add } = useCart();
  const { openCheckout } = useCartUi();
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [sliding, setSliding] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [zoomed, setZoomed] = useState(false);
  const specs = SPECS[product.slug] ?? [];
  const others = collection.filter((item) => item.slug !== product.slug);

  useEffect(() => {
    track({ kind: "product_view", productId: product.id, path: `/products/${product.slug}` });
  }, [product.id, product.slug]);

  useEffect(() => {
    if (!sliding) return;
    const timer = window.setTimeout(() => {
      setLeaving(null);
      setSliding(false);
    }, 560);
    return () => window.clearTimeout(timer);
  }, [sliding, active]);

  function show(index: number, direction?: "forward" | "back") {
    if (index === active || product.gallery.length < 2) return;
    setDir(direction ?? (index > active ? "forward" : "back"));
    setLeaving(active);
    setSliding(true);
    setActive(index);
  }

  return (
    <main id="conteudo" tabIndex={-1}>
      <article className="product">
        <div className="product__stage">
          <div
            className="product__gallery"
            data-gallery
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const step = event.key === "ArrowRight" ? 1 : -1;
              show(
                (active + step + product.gallery.length) % product.gallery.length,
                step > 0 ? "forward" : "back",
              );
            }}
          >
            <figure
              className="product__frame"
              data-dir={dir}
              data-sliding={sliding ? "true" : undefined}
              onMouseMove={(event) => {
                if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
                const rect = event.currentTarget.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const x = ((event.clientX - rect.left) / rect.width) * 100;
                const y = ((event.clientY - rect.top) / rect.height) * 100;
                setOrigin(`${x}% ${y}%`);
                setZoomed(true);
              }}
              onMouseLeave={() => {
                setZoomed(false);
                setOrigin("50% 50%");
              }}
              onTouchStart={(event) => {
                const touch = event.changedTouches[0];
                event.currentTarget.dataset.x = String(touch.clientX);
                event.currentTarget.dataset.y = String(touch.clientY);
              }}
              onTouchEnd={(event) => {
                const startX = Number(event.currentTarget.dataset.x || 0);
                const startY = Number(event.currentTarget.dataset.y || 0);
                const touch = event.changedTouches[0];
                const dx = touch.clientX - startX;
                const dy = touch.clientY - startY;
                if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy)) return;
                const step = dx < 0 ? 1 : -1;
                show(
                  (active + step + product.gallery.length) % product.gallery.length,
                  step > 0 ? "forward" : "back",
                );
              }}
            >
              {product.gallery.map((src, index) => (
                <img
                  key={src}
                  className={
                    index === active
                      ? zoomed
                        ? "product__photo is-on is-zoomed"
                        : "product__photo is-on"
                      : index === leaving
                        ? "product__photo is-leaving"
                        : "product__photo"
                  }
                  src={src}
                  alt={index === active ? t(`${product.prefix}.alt`) : ""}
                  style={index === active ? { transformOrigin: origin } : undefined}
                />
              ))}
            </figure>
            {product.gallery.length > 1 && (
              <div className="product__thumbs">
                {product.gallery.map((src, index) => (
                  <button
                    key={src}
                    type="button"
                    className={index === active ? "product__thumb is-on" : "product__thumb"}
                    aria-current={index === active ? "true" : undefined}
                    aria-label={`Foto ${index + 1}`}
                    onClick={() => show(index)}
                  >
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="product__info">
          <Link className="product__back" href="/#loja">
            {t("product.back")}
          </Link>
          <p className="kicker">{t("product.kicker")}</p>
          <h1 className="product__name">{t(`${product.prefix}.name`)}</h1>
          <p className="product__price">{money(product.price)}</p>
          <p className="product__lead">{t(`${product.prefix}.desc`)}</p>
          <div className="product__actions">
            <button type="button" className="product__cta product__cta--ghost" onClick={() => add(product)}>
              {t("cart.add")}
            </button>
            <button
              type="button"
              className="product__cta"
              onClick={() => {
                add(product);
                openCheckout();
              }}
            >
              {t("product.order")}
            </button>
          </div>
          <p className="product__trust">
            <svg className="product__trust-mark" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3.1 5.2 6v5.3c0 4.1 2.8 7 6.8 8.4 4-1.4 6.8-4.3 6.8-8.4V6L12 3.1Z" />
              <path d="M8.9 12.1 11 14.2 15.3 9.6" />
            </svg>
            <span>{t("trust.line")}</span>
          </p>
          <dl className="product__specs">
            {specs.map((spec) => (
              <div className="product__spec" key={spec.label}>
                <dt>{t(spec.label)}</dt>
                <dd>{t(spec.value)}</dd>
              </div>
            ))}
          </dl>
          <Shipping weight={product.weight} />
          <section className="product__block" aria-labelledby="payTitle">
            <h2 className="product__block-title" id="payTitle">
              {t("product.pay")}
            </h2>
            <p className="product__block-lead">{t("product.payLead")}</p>
            <ul className="pays" aria-label={t("product.pay")}>
              <li>
                <svg className="pays__qr" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" rx="1.2" />
                  <rect x="14" y="3" width="7" height="7" rx="1.2" />
                  <rect x="3" y="14" width="7" height="7" rx="1.2" />
                  <path d="M14 14h2.2v2.2M21 14v2.5h-2.2M14 21h2.5M18.2 17.8H21V21h-2.8" />
                </svg>
                <img className="pays__pix" src={asset("/background/pix-word.png")} alt="Pix" width={214} height={122} />
              </li>
              <li>
                <svg className="pays__ico pays__ico--card" viewBox="0 0 24 16" aria-hidden="true">
                  <rect x="1.15" y="1.15" width="21.7" height="13.7" rx="1.7" fill="none" stroke="currentColor" strokeWidth="1.35" />
                  <path fill="currentColor" d="M1.15 5.1h21.7v2.35H1.15z" />
                  <path fill="currentColor" d="M4.1 10.7h4.6v1.35H4.1z" />
                </svg>
                <span>{t("product.cardPay")}</span>
              </li>
              <li>
                <img className="pays__apple" src={asset("/background/apple-pay.png")} alt="" width={74} height={44} />
                <span>{t("product.applePay")}</span>
              </li>
            </ul>
          </section>
        </div>
      </article>

      <section className="also" aria-labelledby="alsoTitle">
        <h2 className="also__title" id="alsoTitle">
          {t("product.also")}
        </h2>
        <div className="also__grid">
          {others.map((item) => (
            <Link className="also__item" href={`/products/${item.slug}`} key={item.slug}>
              <span className="also__photo">
                <img src={item.gallery[0]} alt={t(`${item.prefix}.alt`)} width={480} height={480} />
              </span>
              <span className="also__copy">
                <span className="also__name">{t(`${item.prefix}.name`)}</span>
                <span className="also__price">{money(item.price)}</span>
                <span className="also__view">{t("product.view")}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
