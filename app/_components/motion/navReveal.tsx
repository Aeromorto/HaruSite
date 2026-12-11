"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

/**
 * Na home o menu fica visível parado no topo. Some ao começar o scroll
 * pela floresta e volta, fixo, quando a foto sai da tela.
 * Nas outras páginas não existe `.hero-track`, então o menu não se esconde.
 */
export default function NavReveal() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const track = document.querySelector(".hero-track");
    root.classList.remove("nav-hero-hide");
    if (!track) return;

    let forestOnScreen = true;
    const scrolled = () => {
      const lenis = (window as unknown as { haruLenis?: { scroll?: number } }).haruLenis;
      return Math.max(window.scrollY, lenis?.scroll ?? 0);
    };
    const sync = () => {
      root.classList.toggle("nav-hero-hide", forestOnScreen && scrolled() > 8);
    };

    type LenisLike = {
      scroll?: number;
      on?: (event: string, callback: () => void) => void;
      off?: (event: string, callback: () => void) => void;
    };
    const existing = (window as unknown as { haruLenis?: LenisLike }).haruLenis;
    existing?.on?.("scroll", sync);

    const observer = new IntersectionObserver(
      ([entry]) => {
        // A borda da floresta encostada no topo ainda conta como visível.
        forestOnScreen = entry.isIntersecting && entry.boundingClientRect.bottom > 1;
        sync();
      },
      { threshold: 0 },
    );
    observer.observe(track);
    window.addEventListener("scroll", sync, { passive: true });
    const onLenis = (event: Event) => {
      (event as CustomEvent<LenisLike>).detail?.on?.("scroll", sync);
      sync();
    };
    window.addEventListener("haru:lenis-ready", onLenis);
    sync();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", sync);
      window.removeEventListener("haru:lenis-ready", onLenis);
      existing?.off?.("scroll", sync);
      (window as unknown as { haruLenis?: LenisLike }).haruLenis?.off?.("scroll", sync);
      root.classList.remove("nav-hero-hide");
    };
  }, [pathname]);

  return null;
}
