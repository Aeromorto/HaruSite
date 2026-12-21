"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PRODUCTS, type ProductShape } from "@/app/_data/products";
import type { AccountCartLine, AccountProfile } from "@/app/_lib/accountTypes";
import { track } from "@/app/_lib/trackClient";

export type CartLine = AccountCartLine;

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
  account: AccountProfile | null;
  accountReady: boolean;
  refreshAccount: () => Promise<AccountProfile | null>;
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

interface AccountPayload {
  ok?: boolean;
  profile?: AccountProfile;
  cart?: CartLine[];
}

async function fetchAccount(): Promise<{
  status: number;
  profile: AccountProfile | null;
  cart: CartLine[];
}> {
  try {
    const response = await fetch("/api/account", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return { status: response.status, profile: null, cart: [] };
    const data = (await response.json()) as AccountPayload;
    if (!data?.ok || !data.profile) {
      return { status: response.status, profile: null, cart: [] };
    }
    return {
      status: response.status,
      profile: data.profile,
      cart: Array.isArray(data.cart) ? data.cart : [],
    };
  } catch {
    return { status: 0, profile: null, cart: [] };
  }
}

async function pushCart(items: CartLine[]) {
  try {
    await fetch("/api/account/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: items.map((line) => ({ slug: line.slug, qty: line.qty })) }),
    });
  } catch {
    /* carrinho salvo é best-effort; o local continua valendo */
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const itemsRef = useRef<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<"cart" | "check">("cart");
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const lastSavedRef = useRef<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("cart-open", isOpen);
    return () => root.classList.remove("cart-open");
  }, [isOpen]);

  const applyAccount = useCallback(
    (payload: { profile: AccountProfile | null; cart: CartLine[] }, options: { syncCart?: boolean } = {}) => {
      if (!payload.profile) return null;
      const local = itemsRef.current;
      let nextItems = local;
      let serverKey = "";
      if (options.syncCart !== false) {
        serverKey = JSON.stringify(payload.cart);
        // Local prevalece quando tem itens; se vazio, carrega o carrinho salvo.
        if (local.length === 0) {
          nextItems = payload.cart;
          lastSavedRef.current = serverKey;
          if (JSON.stringify(local) !== serverKey) {
            itemsRef.current = nextItems;
            setItems(nextItems);
          }
        } else {
          // Guarda o que está no servidor para o efeito de salvar detectar a diferença.
          lastSavedRef.current = serverKey;
        }
      }
      setAccount(payload.profile);
      setAccountReady(true);
      return payload.profile;
    },
    [],
  );

  useEffect(() => {
    const local = loadCart();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(local);
    itemsRef.current = local;
    setReady(true);

    let cancelled = false;
    (async () => {
      const remote = await fetchAccount();
      if (cancelled) return;
      setAccountReady(true);
      if (!remote.profile) return;
      applyAccount(remote);
      const url = new URL(window.location.href);
      if (url.searchParams.get("acesso") === "1") {
        url.searchParams.delete("acesso");
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
        const current = itemsRef.current;
        setView(current.length > 0 ? "check" : "cart");
        setIsOpen(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyAccount]);

  // Sincroniza abas
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY_CART) {
        const next = loadCart();
        itemsRef.current = next;
        setItems(next);
      }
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

  useEffect(() => {
    if (!ready || !accountReady || !account) return;
    const serialized = JSON.stringify(items);
    if (lastSavedRef.current === serialized) return;
    const timer = window.setTimeout(() => {
      lastSavedRef.current = serialized;
      void pushCart(items);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [items, account, accountReady, ready]);

  const refreshAccount = useCallback(async () => {
    const remote = await fetchAccount();
    if (remote.status === 401) {
      setAccount(null);
      return null;
    }
    if (!remote.profile) return null;
    return applyAccount(remote);
  }, [applyAccount]);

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
      account,
      accountReady,
      refreshAccount,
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
      account,
      accountReady,
      refreshAccount,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
