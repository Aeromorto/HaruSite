"use client";

export interface TrackBody {
  kind: "visit" | "product_view" | "cart" | "checkout";
  productId?: string;
  path?: string;
  cart?: { id: string; slug: string; qty: number }[];
  email?: string;
  whatsapp?: string;
}

const KEY = "haru-session";

export function sessionId() {
  try {
    const current = window.localStorage.getItem(KEY);
    if (current) return current;
    const next = window.crypto.randomUUID();
    window.localStorage.setItem(KEY, next);
    return next;
  } catch {
    return "anon";
  }
}

export function track(body: TrackBody) {
  try {
    const payload = JSON.stringify({ sessionId: sessionId(), ...body });
    const blob = new Blob([payload], { type: "application/json" });
    if (navigator.sendBeacon && navigator.sendBeacon("/api/track", blob)) return;
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {
      /* análise não pode interromper a loja */
    });
  } catch {
    /* análise não pode interromper a loja */
  }
}
