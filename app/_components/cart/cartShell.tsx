"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { getProduct } from "@/app/_data/products";
import { money, useI18n } from "@/app/_lib/i18n";
import { useCart } from "./cartContext";
import CheckoutPanel from "../checkout/checkoutPanel";

interface CartUiValue {
  open: boolean;
  toggle: () => void;
  openCart: () => void;
  openCheckout: () => void;
  close: () => void;
}

const CartUi = createContext<CartUiValue>({
  open: false,
  toggle: () => {},
  openCart: () => {},
  openCheckout: () => {},
  close: () => {},
});

export function useCartUi() {
  return useContext(CartUi);
}

export default function CartShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { items, total, increase, decrease, remove, clear } = useCart();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"cart" | "check">("cart");

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.documentElement.classList.toggle("cart-open", open);
    return () => document.documentElement.classList.remove("cart-open");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const api: CartUiValue = {
    open,
    toggle: () => {
      setView("cart");
      setOpen((value) => !value);
    },
    openCart: () => {
      setView("cart");
      setOpen(true);
    },
    openCheckout: () => {
      setView("check");
      setOpen(true);
    },
    close: () => setOpen(false),
  };

  const label = (slug: string) => {
    const product = getProduct(slug);
    return product ? t(`${product.prefix}.name`) : slug;
  };

  return (
    <CartUi.Provider value={api}>
      {children}
      <div className="cart-overlay" hidden={!open} onClick={() => setOpen(false)} />
      <aside
        className={items.length ? "cart-drawer has-items" : "cart-drawer"}
        id="cartDrawer"
        data-lenis-prevent
        hidden={!open}
        tabIndex={-1}
        aria-labelledby="cartTitle"
      >
        <header className="cart-drawer__head">
          <h2 id="cartTitle">{t("cart.title")}</h2>
          <button
            type="button"
            className="cart-drawer__close"
            aria-label={t("cart.close")}
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        </header>

        <div id="shopCartView" hidden={view !== "cart"}>
          <div className="cart-vacant" hidden={items.length > 0}>
            <p className="cart-empty">{t("cart.empty")}</p>
            <Link className="product__cta" href="/#loja" onClick={() => setOpen(false)}>
              {t("cart.shop")}
            </Link>
          </div>
          <ul className="cart-list" hidden={items.length === 0}>
            {items.map((line) => (
              <li className="cart-line" key={line.slug}>
                <Link className="cart-line__img" href={`/products/${line.slug}`} onClick={() => setOpen(false)}>
                  <img src={line.image} alt="" />
                </Link>
                <div className="cart-line__body">
                  <p className="cart-line__name">{label(line.slug)}</p>
                  <p className="cart-line__price">{money(line.price)}</p>
                  <div className="cart-line__qty">
                    <button type="button" aria-label="−" onClick={() => decrease(line.slug)}>
                      −
                    </button>
                    <span>{line.qty}</span>
                    <button type="button" aria-label="+" onClick={() => increase(line.slug)}>
                      +
                    </button>
                  </div>
                </div>
                <button type="button" className="cart-line__remove" onClick={() => remove(line.slug)}>
                  {t("cart.remove")}
                </button>
              </li>
            ))}
          </ul>
          <div className="cart-foot" hidden={items.length === 0}>
            <p className="cart-foot__sum">
              <span>{t("cart.subtotal")}</span> <strong>{money(total)}</strong>
            </p>
            <button type="button" className="product__cta" onClick={() => setView("check")}>
              {t("cart.checkout")}
            </button>
          </div>
        </div>

        <div id="shopCheckView" hidden={view !== "check"}>
          <CheckoutPanel
            items={items}
            onBack={() => setView("cart")}
            onPaid={() => clear()}
          />
        </div>
      </aside>
    </CartUi.Provider>
  );
}
