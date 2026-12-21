"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { memo, useEffect, useLayoutEffect, useRef } from "react";
import type Lenis from "lenis";
import { asset } from "@/app/_lib/assets";
import { useI18n } from "@/app/_lib/i18n";
import { scrollPageTo } from "../smoothScroll/smoothScroll";

gsap.registerPlugin(ScrollTrigger);

const useIsoLayout = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function Hero() {
  const { t } = useI18n();
  const trackRef = useRef<HTMLDivElement>(null);
  const imgARef = useRef<HTMLImageElement>(null);
  const imgBRef = useRef<HTMLImageElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLButtonElement>(null);

  useIsoLayout(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const track = trackRef.current;
    const imgA = imgARef.current;
    const imgB = imgBRef.current;
    const brand = brandRef.current;
    const hint = hintRef.current;
    if (reduce || !track || !imgA || !imgB || !brand || !hint) return;

    let lenis: Lenis | null =
      (window as unknown as { haruLenis?: Lenis }).haruLenis ?? null;
    const update = () => ScrollTrigger.update();
    const sync = () => {
      if (lenis) lenis.on("scroll", update);
    };
    const unsync = () => {
      if (lenis) lenis.off("scroll", update);
    };
    sync();
    const onReady = (event: Event) => {
      lenis = (event as CustomEvent<Lenis>).detail;
      sync();
    };
    window.addEventListener("haru:lenis-ready", onReady);

    gsap.ticker.lagSmoothing(0);
    const mm = gsap.matchMedia();

    const build = (scaleA: number, scaleB: number) => {
      gsap.set(imgB, { opacity: 0, scale: 1 });
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: track,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      tl.fromTo(imgA, { scale: 1, opacity: 1 }, { scale: scaleA, opacity: 1, duration: 0.58, ease: "none" }, 0)
        .to(brand, { opacity: 0, y: -40, duration: 0.22, ease: "none" }, 0.1)
        .to(hint, { opacity: 0, duration: 0.12, ease: "none" }, 0.06)
        .fromTo(imgB, { opacity: 0, scale: 1 }, { opacity: 1, scale: scaleB, duration: 0.3, ease: "none" }, 0.55)
        .to(imgA, { opacity: 0, duration: 0.3, ease: "none" }, 0.55);
      return () => {
        tl.scrollTrigger?.kill();
        tl.kill();
        gsap.set([imgA, imgB, brand, hint], { clearProps: "all" });
      };
    };

    mm.add("(min-width: 768px)", () => build(2.05, 1.16));
    mm.add("(max-width: 767px)", () => build(1.45, 1.1));
    const refresh = () => ScrollTrigger.refresh();
    const raf = requestAnimationFrame(refresh);
    window.addEventListener("load", refresh, { once: true });

    return () => {
      cancelAnimationFrame(raf);
      unsync();
      window.removeEventListener("haru:lenis-ready", onReady);
      window.removeEventListener("load", refresh);
      mm.revert();
    };
  }, []);

  function descend() {
    scrollPageTo("#loja");
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key !== "Enter" && event.key !== "ArrowDown") return;
      const root = document.documentElement;
      if (root.classList.contains("cart-open") || root.classList.contains("nav-open")) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "Enter" && target?.closest("button, a, summary")) return;
      const track = trackRef.current;
      if (!track || track.getBoundingClientRect().bottom <= 8) return;
      event.preventDefault();
      scrollPageTo("#loja", false, 0.55);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="hero-track" ref={trackRef}>
      <section className="hero" aria-label={t("hero.aria")} onClick={descend}>
        <div className="hero__media">
          <img
            ref={imgARef}
            className="hero__img hero__img--a"
            src={asset("/background/hero-bamboo.jpg")}
            alt={t("hero.imgA")}
          />
          <img
            ref={imgBRef}
            className="hero__img hero__img--b"
            src={asset("/background/hero-2.jpg")}
            alt={t("hero.imgB")}
          />
          <div className="hero__veil" aria-hidden="true" />
        </div>
        <div className="hero__brand" ref={brandRef}>
          <div className="hero__logo-wrap">
            <span className="hero__logo" role="img" aria-label={t("hero.logo")} />
          </div>
          <h1 className="hero__title">HARU</h1>
          <p className="hero__tag">{t("hero.tag")}</p>
        </div>
        <button
          ref={hintRef}
          className="hero__hint"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            descend();
          }}
        >
          <span>{t("hero.hint")}</span>
          <svg className="hero__hint-arrow" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <div className="hero__ledge" aria-hidden="true" />
      </section>
    </div>
  );
}

export default memo(Hero);
