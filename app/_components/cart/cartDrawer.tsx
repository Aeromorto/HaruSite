"use client";

import dynamic from "next/dynamic";
import { useId } from "react";
import Link from "next/link";
import { ArrowLeft, Minus, Plus, X } from "lucide-react";
import { useCart } from "./cartContext";
import { useI18n, money } from "@/app/_lib/i18n";
import { getProduct } from "@/app/_data/products";
import ResponsiveImage, { IMAGE_WIDTHS } from "../media/responsiveImage";

const CheckoutPanel = dynamic(() => import("../checkout/checkoutPanel"), {
  loading: () => <div className="py-12 text-center text-sm text-muted">…</div>,
});

function BasketIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="w-5 h-5 fill-none stroke-current"
    >
      <g className="fill-current stroke-none">
        <circle cx="9.7" cy="5.05" r="0.55" />
        <circle cx="12.15" cy="4.15" r="0.46" />
        <circle cx="14.35" cy="5.35" r="0.4" />
      </g>
      <path
        d="M8.85 8.2V6.2A3.15 3.15 0 0 1 12 3.1 3.15 3.15 0 0 1 15.15 6.2V8.2"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <ellipse cx="12" cy="8.35" rx="7.35" ry="1.9" strokeWidth="1.2" />
      <path
        d="M4.9 8.55c.55 3.55 1.15 9.35 7.1 9.35s6.55-5.8 7.1-9.35"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M6.7 11.85c.5 2.7 1.7 4.85 5.3 4.85s4.8-2.15 5.3-4.85"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M8.15 14.95c.4 1.25 1.3 2.05 3.85 2.05s3.45-.8 3.85-2.05"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function CartDrawer({ id: customId }: { id?: string }) {
  const generatedId = useId();
  const drawerId = customId || `cart-drawer-${generatedId.replace(/:/g, "")}`;
  const {
    items,
    count,
    total,
    isOpen,
    setIsOpen,
    view,
    setView,
    decrease,
    increase,
    remove,
    clear,
  } = useCart();
  const { t } = useI18n();

  const label = (slug: string) => {
    const product = getProduct(slug);
    return product ? t(`${product.prefix}.name`) : slug;
  };

  return (
    <div className="drawer drawer-end">
      <input
        id={drawerId}
        type="checkbox"
        className="drawer-toggle"
        aria-label={isOpen ? t("cart.close") : t("cart.open")}
        tabIndex={-1}
        checked={isOpen}
        onChange={(e) => setIsOpen(e.target.checked)}
      />
      <div className="drawer-content">
        <button
          type="button"
          onClick={() => {
            setView("cart");
            setIsOpen(true);
          }}
          className="btn btn-ghost hover:bg-transparent border-0 relative p-2"
          aria-label={
            count > 0 ? `${t("cart.open")} (${count})` : t("cart.open")
          }
        >
          <BasketIcon />
          {count > 0 && (
            <span className="badge badge-xs bg-olive-deep text-white border-0 absolute -right-1 -top-1 px-1.5 py-0.5 text-[10px]">
              {count}
            </span>
          )}
        </button>
      </div>
      <div className="drawer-side z-50">
        <label
          htmlFor={drawerId}
          aria-label={t("cart.close")}
          className="drawer-overlay"
          onClick={() => setIsOpen(false)}
        />
        <div
          className="bg-ivory text-text flex min-h-full w-full max-w-md flex-col justify-between p-6 shadow-2xl transition-all"
          data-lenis-prevent
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Header da Gaveta */}
            <div className="flex items-center justify-between border-b border-black/10 pb-4 mb-5">
              <div className="flex items-center gap-2">
                {view === "check" && (
                  <button
                    type="button"
                    onClick={() => setView("cart")}
                    className="btn btn-ghost btn-sm p-1"
                    aria-label={t("check.back")}
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                <h2 className="font-[Cormorant_Garamond_Variable] text-2xl font-semibold">
                  {view === "cart" ? t("cart.title") : t("cart.checkout")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="btn btn-ghost btn-sm p-1"
                aria-label={t("cart.close")}
              >
                <X size={18} />
              </button>
            </div>

            {view === "check" ? (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1" data-lenis-prevent>
                <CheckoutPanel
                  items={items}
                  onBack={() => setView("cart")}
                  onPaid={() => clear()}
                />
              </div>
            ) : items.length === 0 ? (
              <div className="py-20 text-center flex flex-col items-center gap-4 text-muted">
                <BasketIcon />
                <p className="font-light text-sm">{t("cart.empty")}</p>
                <Link
                  href="/#loja"
                  onClick={() => setIsOpen(false)}
                  className="text-xs uppercase tracking-widest text-olive-deep underline underline-offset-4"
                >
                  {t("cart.shop")}
                </Link>
              </div>
            ) : (
              <ul className="flex min-h-0 flex-1 flex-col gap-4 divide-y divide-black/5 overflow-y-auto pr-1">
                {items.map((line) => (
                  <li
                    key={line.slug}
                    className="flex items-center gap-4 pt-4 first:pt-0"
                  >
                    <ResponsiveImage
                      src={line.image}
                      alt={label(line.slug)}
                      widths={IMAGE_WIDTHS.product}
                      sizes="64px"
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded object-cover border border-black/10"
                    />
                    <div className="flex flex-1 flex-col gap-1">
                      <p className="text-sm font-medium">{label(line.slug)}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="join border border-black/10 rounded">
                          <button
                            type="button"
                            onClick={() => decrease(line.slug)}
                            className="join-item btn btn-xs btn-ghost px-2"
                            aria-label={`− ${label(line.slug)}`}
                          >
                            <Minus size={12} />
                          </button>
                          <span className="join-item px-3 flex items-center text-xs">
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => increase(line.slug)}
                            className="join-item btn btn-xs btn-ghost px-2"
                            aria-label={`+ ${label(line.slug)}`}
                          >
                            <Plus size={12} />
                          </button>
                        </span>
                        <span className="text-xs text-muted">
                          {money(line.price * line.qty)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(line.slug)}
                      className="btn btn-ghost btn-xs text-muted hover:text-black"
                      aria-label={`${t("cart.remove")} — ${label(line.slug)}`}
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer da Gaveta */}
          {view === "cart" && items.length > 0 && (
            <div className="border-t border-black/10 pt-4 flex flex-col gap-3 mt-4">
              <div className="flex justify-between text-sm">
                <span className="font-light">{t("cart.subtotal")}</span>
                <span className="font-semibold">{money(total)}</span>
              </div>
              <button
                type="button"
                onClick={() => setView("check")}
                className="btn bg-olive-deep font-light tracking-widest text-white uppercase text-xs w-full py-3"
              >
                {t("cart.checkout")}
              </button>
              <p className="text-[11px] font-light text-muted text-center">
                {t("check.lead")}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
