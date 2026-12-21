"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

/**
 * Na home a floresta abre sem menu. Enquanto qualquer pedaço da foto
 * estiver na tela, o cabeçalho fica fora. Nas outras páginas não existe
 * `.hero-track`.
 */
export default function NavReveal() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const track = document.querySelector(".hero-track");
    root.classList.remove("nav-after-forest");
    if (!track) return;

    const photo = track.querySelector(".hero") ?? track;
    const sync = () => {
      root.classList.toggle("nav-after-forest", photo.getBoundingClientRect().bottom <= 0);
    };

    type LenisLike = {
      scroll?: number;
      on?: (event: string, callback: () => void) => void;
      off?: (event: string, callback: () => void) => void;
    };
    const existing = (window as unknown as { haruLenis?: LenisLike }).haruLenis;
    existing?.on?.("scroll", sync);

    const observer = new IntersectionObserver(() => sync(), { threshold: 0 });
    observer.observe(photo);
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
      root.classList.remove("nav-after-forest");
    };
  }, [pathname]);

  return null;
}
