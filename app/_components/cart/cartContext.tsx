"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PRODUCTS, type ProductShape } from "@/app/_data/products";
import { track } from "@/app/_lib/trackClient";

export interface CartLine {
  slug: string;
  id: ProductShape["id"];
  price: number;
  image: string;
  qty: number;
}

interface CartContextValue {
  items: CartLine[];
  count: number;
  total: number;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  view: "cart" | "check";
  setView: (view: "cart" | "check") => void;
  add: (product: ProductShape) => void;
  remove: (slug: string) => void;
  increase: (slug: string) => void;
  decrease: (slug: string) => void;
  openCart: () => void;
  openCheckout: (product?: ProductShape) => void;
  clear: () => void;
}

const KEY_CART = "haru-cart";

const CartContext = createContext<CartContextValue | null>(null);

function loadCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY_CART);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const rows: CartLine[] = [];
    for (const line of parsed as CartLine[]) {
      if (!line || typeof line.slug !== "string") continue;
      const product = PRODUCTS.find((item) => item.slug === line.slug);
      if (!product?.available) continue;
      const qty = Math.floor(Number(line.qty) || 0);
      if (qty < 1) continue;
      rows.push({
        slug: product.slug,
        id: product.id,
        price: product.price,
        image: product.gallery[0],
        qty: Math.min(qty, 9),
      });
    }
    return rows;
  } catch {
    /* storage bloqueado */
  }
  return [];
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<"cart" | "check">("cart");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(loadCart());
    setReady(true);
  }, []);

  // Sincroniza abas
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY_CART) setItems(loadCart());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY_CART, JSON.stringify(items));
    } catch {
      /* ignore */
    }
    track({
      kind: "cart",
      cart: items.map((line) => ({ id: line.id, slug: line.slug, qty: line.qty })),
    });
  }, [items, ready]);

  const add = useCallback((product: ProductShape) => {
    if (!product.available) return;
    setItems((prev) => {
      const line = prev.find((l) => l.slug === product.slug);
      if (line) {
        return prev.map((l) =>
          l.slug === product.slug
            ? { ...l, qty: Math.min(l.qty + 1, 9) }
            : l,
        );
      }
      return [
        ...prev,
        {
          slug: product.slug,
          id: product.id,
          price: product.price,
          image: product.gallery[0],
          qty: 1,
        },
      ];
    });
  }, []);

  const remove = useCallback((slug: string) => {
    setItems((prev) => prev.filter((l) => l.slug !== slug));
  }, []);

  const increase = useCallback((slug: string) => {
    setItems((prev) =>
      prev.map((l) =>
        l.slug === slug ? { ...l, qty: Math.min(l.qty + 1, 9) } : l,
      ),
    );
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const decrease = useCallback((slug: string) => {
    setItems((prev) =>
      prev
        .map((l) => (l.slug === slug ? { ...l, qty: l.qty - 1 } : l))
        .filter((l) => l.qty > 0),
    );
  }, []);

  const openCart = useCallback(() => {
    setView("cart");
    setIsOpen(true);
  }, []);

  const openCheckout = useCallback(
    (product?: ProductShape) => {
      if (product) add(product);
      setView("check");
      setIsOpen(true);
    },
    [add],
  );

  const { count, total } = useMemo(
    () => ({
      count: items.reduce((sum, l) => sum + l.qty, 0),
      total: items.reduce((sum, l) => sum + l.qty * l.price, 0),
    }),
    [items],
  );

  const value = useMemo(
    () => ({
      items,
      count,
      total,
      isOpen,
      setIsOpen,
      view,
      setView,
      add,
      remove,
      increase,
      decrease,
      openCart,
      openCheckout,
      clear,
    }),
    [
      items,
      count,
      total,
      isOpen,
      view,
      add,
      remove,
      increase,
      decrease,
      openCart,
      openCheckout,
      clear,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
