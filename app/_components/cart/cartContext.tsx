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
  add: (product: ProductShape) => void;
  remove: (slug: string) => void;
  increase: (slug: string) => void;
  decrease: (slug: string) => void;
  clear: () => void;
}

const KEY = "haru-cart";

const CartContext = createContext<CartContextValue>({
  items: [],
  count: 0,
  total: 0,
  add: () => {},
  remove: () => {},
  increase: () => {},
  decrease: () => {},
  clear: () => {},
});

function load(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const rows: CartLine[] = [];
    for (const line of parsed as CartLine[]) {
      if (!line || typeof line.slug !== "string") continue;
      const product = PRODUCTS.find((item) => item.slug === line.slug);
      if (!product) continue;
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
    /* storage bloqueado ou conteúdo inválido */
  }
  return [];
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega a cesta salva depois da hidratação
    setItems(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* ignore */
    }
    track({
      kind: "cart",
      cart: items.map((line) => ({ id: line.id, slug: line.slug, qty: line.qty })),
    });
  }, [items, ready]);

  const add = useCallback((product: ProductShape) => {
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

  const { count, total } = useMemo(
    () => ({
      count: items.reduce((sum, l) => sum + l.qty, 0),
      total: items.reduce((sum, l) => sum + l.qty * l.price, 0),
    }),
    [items],
  );

  const value = useMemo(
    () => ({ items, count, total, add, remove, increase, decrease, clear }),
    [items, count, total, add, remove, increase, decrease, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
