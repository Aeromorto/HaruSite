"use client";

import { useEffect, useState, useRef, type MouseEvent, type TouchEvent } from "react";
import Link from "next/link";
import { ChevronLeft, QrCode, CreditCard, ShieldCheck } from "lucide-react";
import { useCart } from "../cart/cartContext";
import { useI18n, money } from "@/app/_lib/i18n";
import { track } from "@/app/_lib/trackClient";
import Shipping from "../shipping/shipping";
import { SPECS, type ProductShape } from "@/app/_data/products";
import ResponsiveImage, { IMAGE_WIDTHS } from "../media/responsiveImage";

export default function ProductPage({
  product,
  collection,
}: {
  product: ProductShape;
  collection: ProductShape[];
}) {
  const [active, setActive] = useState(0);
  const [isFading, setIsFading] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState("50% 50%");

  const frameRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const { add, openCart, openCheckout } = useCart();
  const { t } = useI18n();

  const specs = SPECS[product.slug] ?? [];
  const others = collection.filter((p) => p.slug !== product.slug && p.slug !== "suporte");

  useEffect(() => {
    track({ kind: "product_view", productId: product.id, path: `/products/${product.slug}` });
  }, [product.id, product.slug]);

  const handleThumbClick = (index: number) => {
    if (index === active) return;
    setIsFading(true);
    setTimeout(() => {
      setActive(index);
      setIsFading(false);
    }, 180);
  };

  // Zoom no desktop seguindo o cursor
  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
    setIsZoomed(true);
  };

  const handleMouseLeave = () => {
    setIsZoomed(false);
    setZoomOrigin("50% 50%");
  };

  // Suporte a swipe no mobile
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        // swipe esquerda -> próxima foto
        handleThumbClick((active + 1) % product.gallery.length);
      } else {
        // swipe direita -> foto anterior
        handleThumbClick(
          (active - 1 + product.gallery.length) % product.gallery.length,
        );
      }
    }
  };

  return (
    <main id="conteudo" className="w-full max-w-7xl mx-auto px-6 md:px-12 pt-9 pb-14">
      <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-9 lg:gap-x-[3.2rem] items-start">
        {/* Galeria de Fotos */}
        <section className="flex flex-col gap-[0.7rem]">
          <div
            ref={frameRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative overflow-hidden rounded-[0.95rem] bg-ivory aspect-square select-none cursor-zoom-in"
          >
            <ResponsiveImage
              src={product.gallery[active]}
              alt={t(`${product.prefix}.alt`)}
              widths={IMAGE_WIDTHS.product}
              sizes="(max-width: 1024px) 100vw, 50vw"
              fill
              loading="eager"
              fetchPriority="high"
              preload={active === 0}
              style={{
                transformOrigin: zoomOrigin,
                transform: isZoomed ? "scale(1.4)" : "scale(1)",
              }}
              className={`object-cover transition-transform duration-200 ease-out ${
                isFading ? "opacity-40" : "opacity-100"
              }`}
            />
          </div>

          {/* Miniaturas */}
          <div className="grid grid-cols-4 gap-[0.55rem]">
            {product.gallery.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => handleThumbClick(i)}
                aria-label={`Foto ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                className={`relative aspect-square rounded-[0.7rem] overflow-hidden border-2 transition-all ${
                  i === active
                    ? "border-olive-deep shadow-md opacity-100 ring-2 ring-olive/20"
                    : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                <ResponsiveImage
                  src={src}
                  alt=""
                  widths={IMAGE_WIDTHS.product}
                  sizes="120px"
                  fill
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        </section>

        {/* Informações do Produto */}
        <section className="flex flex-col text-olive-deep">
          <Link
            href="/#loja"
            className="mb-[0.65rem] flex items-center gap-1.5 text-[0.72rem] uppercase tracking-[0.18em] text-olive hover:text-olive-deep font-light w-fit transition-colors"
          >
            <ChevronLeft size={14} />
            {t("product.back")}
          </Link>

          <div>
            <p className="text-[0.72rem] uppercase tracking-[0.18em] text-olive font-light mb-[0.28rem]">
              {t("product.kicker")}
            </p>
            <h1 className="font-[Cormorant_Garamond_Variable] text-[clamp(1.9rem,4vw,2.7rem)] leading-[1.08] tracking-[-0.015em] font-medium">
              {t(`${product.prefix}.name`)}
            </h1>
            <p className="text-base tracking-[0.04em] font-normal text-olive-deep mt-[0.28rem]">
              {money(product.price)}
            </p>
          </div>

          <p className="font-light text-[0.95rem] leading-[1.45] text-text mt-[0.7rem]">
            {t(`${product.prefix}.desc`)}
          </p>

          {/* Botões de Ação */}
          <div className="grid grid-cols-2 max-[720px]:grid-cols-1 items-stretch gap-[0.55rem] mt-[0.9rem]">
            {product.available ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    add(product);
                    openCart();
                  }}
                  className="btn btn-outline border-olive-deep text-olive-deep hover:bg-olive-deep hover:text-white font-light text-[0.72rem] uppercase tracking-[0.2em] h-[2.55rem] min-h-[2.55rem] px-[1.05rem]"
                >
                  {t("cart.add")}
                </button>
                <button
                  type="button"
                  onClick={() => openCheckout(product)}
                  className="btn bg-olive-deep text-white hover:bg-forest font-light text-[0.72rem] uppercase tracking-[0.2em] h-[2.55rem] min-h-[2.55rem] px-[1.05rem] shadow-sm"
                >
                  {t("product.order")}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled
                className="btn btn-outline border-olive-deep text-olive-deep font-light text-[0.72rem] uppercase tracking-[0.2em] h-[2.55rem] min-h-[2.55rem] px-[1.05rem] opacity-60 cursor-not-allowed col-span-2 max-[720px]:col-span-1"
              >
                {t("product.unavailable")}
              </button>
            )}
          </div>

          {/* Linha de Confiança */}
          <div className="flex items-start gap-[0.5rem] mt-[0.75rem] py-[0.55rem] border-y border-olive-deep/[0.14] text-[0.88rem] leading-[1.4] text-muted font-light">
            <ShieldCheck className="h-[1.05rem] w-[1.05rem] mt-[0.15rem] text-olive flex-shrink-0" />
            <span>{t("trust.line")}</span>
          </div>

          {/* Tabela de Especificações */}
          <dl className="grid grid-cols-2 max-[720px]:grid-cols-1 gap-x-[1.35rem] gap-y-[0.65rem] mt-[0.7rem]">
            {specs.map((spec) => (
              <div
                key={spec.label}
                className="flex flex-col gap-[0.2rem] min-w-0 pb-[0.45rem] border-b border-olive-deep/[0.12] last:col-span-full max-[720px]:last:col-span-1"
              >
                <dt className="text-[0.72rem] uppercase tracking-[0.16em] text-olive font-light">
                  {t(spec.label)}
                </dt>
                <dd className="text-sm font-light text-text">
                  {t(spec.value)}
                </dd>
              </div>
            ))}
          </dl>

          {/* Calculadora de Frete */}
          {product.available && (
            <div className="mt-[0.7rem]">
              <Shipping slug={product.slug} />
            </div>
          )}

          {/* Métodos de Pagamento */}
          <section className="mt-[0.7rem] pt-[0.65rem] border-t border-olive-deep/[0.14] flex flex-col">
            <h2 className="text-[0.72rem] uppercase tracking-[0.16em] text-olive font-normal">
              {t("product.pay")}
            </h2>
            <p className="mt-[0.25rem] text-[0.88rem] leading-[1.4] text-muted font-light">
              {t("product.payLead")}
            </p>
            <div className="mt-[0.5rem] flex flex-wrap items-center gap-x-[0.9rem] gap-y-[0.45rem] text-[0.7rem] uppercase tracking-[0.1em] font-light text-olive-deep">
              <span className="flex items-center gap-1.5 border px-2.5 py-1.5 rounded bg-white/40">
                <QrCode size={16} />
                {t("product.pix")}
              </span>
              <span className="flex items-center gap-1.5 border px-2.5 py-1.5 rounded bg-white/40">
                <CreditCard size={16} />
                {t("product.applePay")}
              </span>
              <span className="flex items-center gap-1.5 border px-2.5 py-1.5 rounded bg-white/40">
                <CreditCard size={16} />
                {t("product.cardPay")}
              </span>
            </div>
          </section>
        </section>
      </div>

      {/* Seção "Na coleção" */}
      {others.length > 0 && (
        <section className="mt-24 pt-16 border-t border-black/10">
          <div className="mb-10 text-center md:text-left">
            <p className="text-xs uppercase tracking-widest text-muted font-light">
              {t("product.also")}
            </p>
            <h2 className="font-[Cormorant_Garamond_Variable] text-[clamp(1.85rem,3vw,2.35rem)] font-medium mt-1">
              {t("shop.title")}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8">
            {others.map((item) => (
              <Link
                key={item.slug}
                href={`/products/${item.slug}`}
                className="group flex flex-col gap-3"
              >
                <div className="relative aspect-square rounded-lg overflow-hidden bg-black/5">
                  <ResponsiveImage
                    src={item.gallery[0]}
                    alt={t(`${item.prefix}.alt`)}
                    widths={IMAGE_WIDTHS.product}
                    sizes="(max-width: 768px) 100vw, 33vw"
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div>
                  <h3 className="font-[Cormorant_Garamond_Variable] text-xl font-medium group-hover:underline underline-offset-4">
                    {t(`${item.prefix}.name`)}
                  </h3>
                  <p className="text-xs text-muted font-light mt-0.5">
                    {t(`${item.prefix}.meta`)}
                  </p>
                  <p className="text-sm font-medium text-olive-deep mt-1">
                    {item.available ? money(item.price) : t("product.unavailable")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
