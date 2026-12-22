"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

/** Revela `.reveal` como o `main.js` da V6.2, sem pin no DOM. */
export default function Reveals() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      document.documentElement.classList.remove("js-motion");
      return;
    }
    document.documentElement.classList.add("js-motion");
    const tweens = gsap.utils.toArray<HTMLElement>(".reveal").map((el) =>
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: 1.1,
        ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 86%" },
      }),
    );
    const refresh = () => {
      // Sair da home reverte o matchMedia do herói com a rolagem antiga
      // guardada. Sem isto, o refresh devolve essa rolagem e a foto abre cortada.
      ScrollTrigger.clearScrollMemory();
      ScrollTrigger.refresh();
    };
    const raf = requestAnimationFrame(refresh);
    return () => {
      cancelAnimationFrame(raf);
      tweens.forEach((tween) => {
        tween.scrollTrigger?.kill();
        tween.kill();
      });
    };
  }, [pathname]);

  return null;
}
