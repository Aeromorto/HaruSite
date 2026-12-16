"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Revela os blocos `.reveal` com classes CSS + IntersectionObserver. Evita
 * baixar GSAP/ScrollTrigger no caminho crítico e mantém o conteúdo visível em
 * telas touch e com preferência por menos movimento.
 */
export default function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce || !fine) return;

    const root = document.documentElement;
    root.classList.add("js-motion");

    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(".reveal"),
    );

    if (elements.length === 0) {
      root.classList.remove("js-motion");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -14% 0px", threshold: 0.01 },
    );

    for (const element of elements) observer.observe(element);

    return () => {
      observer.disconnect();
      for (const element of elements) {
        element.classList.remove("is-visible");
      }
      root.classList.remove("js-motion");
    };
  }, [pathname]);

  return null;
}
