"use client";

import Image from "next/image";
import { useState } from "react";
import { Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { useCart } from "./cartContext";
import { useI18n, money } from "@/app/_lib/i18n";
import { getProduct } from "@/app/_data/products";
import CheckoutPanel from "../checkout/checkoutPanel";

export default function CartDrawer({
  id = "cart-drawer",
}: {
  id?: string;
}) {
  const { items, count, total, decrease, increase, remove, clear } = useCart();
  const { t } = useI18n();
  const [checkingOut, setCheckingOut] = useState(false);

  const label = (slug: string) => {
    const product = getProduct(slug);
    return product ? t(`${product.prefix}.name`) : slug;
  };

  return (
    <div className="drawer drawer-end">
      <input id={id} type="checkbox" className="drawer-toggle" />
      <div className="drawer-content">
        <label
          htmlFor={id}
          className="drawer-button btn bg-transparent hover:bg-transparent border-0 relative"
          aria-label={count > 0 ? `${t("cart.open")} (${count})` : t("cart.open")}
        >
          <ShoppingBasket width={15} />
          {count > 0 && (
            <span className="badge badge-sm badge-outline absolute -right-2 -top-2 bg-ivory text-olive-deep">
              {count}
            </span>
          )}
        </label>
      </div>
      <div className="drawer-side z-40">
        <label
          htmlFor={id}
          aria-label={t("cart.close")}
          className="drawer-overlay"
        ></label>
        <div className="bg-ivory text-text flex min-h-full w-full max-w-md flex-col p-6">
          <div className="flex items-center justify-between">
            <p className="font-[Cormorant_Garamond_Variable] text-3xl font-semibold">
              {t("cart.title")}
            </p>
            <label
              htmlFor={id}
              className="btn btn-ghost btn-sm"
              aria-label={t("cart.close")}
            >
              <X size={16} />
            </label>
          </div>

          {checkingOut ? (
            <div className="mt-5 min-h-0 flex-1 overflow-y-auto" data-lenis-prevent>
              <CheckoutPanel
                items={items}
                onBack={() => setCheckingOut(false)}
                onPaid={() => clear()}
              />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
              <p className="font-[Cormorant_Garamond_Variable] text-4xl">{t("cart.empty")}</p>
              <a href="/#store" className="text-sm underline underline-offset-4">
                {t("cart.shop")}
              </a>
            </div>
          ) : (
            <ul className="mt-5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" data-lenis-prevent>
              {items.map((line) => (
                <li
                  key={line.slug}
                  className="flex items-center gap-3 border-b pb-3"
                >
                  <Image
                    src={line.image}
                    alt={label(line.slug)}
                    width={64}
                    height={64}
                    className="h-16 w-16 rounded bg-ivory object-contain"
                  />
                  <div className="flex flex-1 flex-col gap-1">
                    <p className="text-sm">{label(line.slug)}</p>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => decrease(line.slug)}
                        aria-label={`− ${label(line.slug)}`}
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-sm">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => increase(line.slug)}
                        aria-label={`+ ${label(line.slug)}`}
                      >
                        <Plus size={14} />
                      </button>
                      <span className="ml-auto text-sm">
                        {money(line.price * line.qty)}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(line.slug)}
                    aria-label={`${t("cart.remove")} — ${label(line.slug)}`}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!checkingOut && items.length > 0 && (
            <>
              <div className="flex justify-between text-sm">
                <span className="font-light">{t("cart.subtotal")}</span>
                <span>{money(total)}</span>
              </div>
              <button
                type="button"
                className="btn bg-olive-deep font-light tracking-widest text-white uppercase text-sm"
                onClick={() => setCheckingOut(true)}
              >
                {t("cart.checkout")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
