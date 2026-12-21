"use client";

import type Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/** Compensa a altura do cabeçalho fixo ao rolar até uma âncora. */
const HEADER_OFFSET = -72;

function resolveAnchor(hash: string): HTMLElement | null {
  if (!hash) return null;
  try {
    return document.querySelector(hash);
  } catch {
    return null;
  }
}

/** Rolagem em que a seção fica sob o menu e a floresta já saiu por inteiro. */
function anchorScroll(target: HTMLElement) {
  const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop);
  const fromTop = target.getBoundingClientRect().top + window.scrollY;
  let y = fromTop - (Number.isFinite(margin) ? margin : -HEADER_OFFSET);
  const track = document.querySelector(".hero-track");
  if (track) {
    const end = track.getBoundingClientRect().bottom + window.scrollY;
    // Um pixel a mais: a borda da floresta ainda conta como visível e esconde o menu.
    if (y < end + 2) y = end + 2;
  }
  return Math.max(0, y);
}

function scrollToHash(lenis: Lenis | null, hash: string, immediate = false, duration?: number) {
  const target = resolveAnchor(hash);
  if (!target) return;
  if (lenis) {
    // A altura antiga (a página de onde se saiu) cortava o destino no limite.
    lenis.resize();
    lenis.scrollTo(anchorScroll(target), {
      immediate,
      force: true,
      ...(duration != null ? { duration } : {}),
    });
  } else {
    const top = anchorScroll(target);
    if (immediate) window.scrollTo(0, top);
    else window.scrollTo({ top, behavior: "smooth" });
  }
}

/** Usado pelo herói (Desça) para cair na coleção no mesmo ponto do menu. */
export function scrollPageTo(hash: string, immediate = false, duration?: number) {
  const lenis = (window as unknown as { haruLenis?: Lenis }).haruLenis ?? null;
  scrollToHash(lenis, hash, immediate, duration);
}

/** Rola com suavidade via Lenis e cuida das âncoras (#loja, #marca, …). */
export default function SmoothScroll({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) return;

    let disposed = false;
    let lenis: Lenis | null = null;
    let onClick: ((event: MouseEvent) => void) | null = null;
    let previousRestoration: ScrollRestoration | null = null;

    const cleanup = () => {
      if (onClick) document.removeEventListener("click", onClick);
      if (previousRestoration !== null) {
        history.scrollRestoration = previousRestoration;
      }
      if (lenis) {
        delete (window as unknown as { haruLenis?: Lenis }).haruLenis;
        lenis.destroy();
      }
      lenisRef.current = null;
    };

    // O Lenis só é útil em ponteiro fino; o import dinâmico evita baixar e
    // executar a biblioteca no caminho crítico do mobile.
    void import("lenis").then(({ default: LenisClass }) => {
      if (disposed) return;
      lenis = new LenisClass({
        autoRaf: true,
        duration: 1.15,
        smoothWheel: true,
        anchors: false,
      });
      lenisRef.current = lenis;
      // O navegador devolveria a rolagem da página anterior e a foto abriria cortada.
      previousRestoration = history.scrollRestoration;
      history.scrollRestoration = "manual";
      // Expõe a instância para integração com GSAP/ScrollTrigger (como no site antigo).
      (window as unknown as { haruLenis?: Lenis }).haruLenis = lenis;
      window.dispatchEvent(new CustomEvent("haru:lenis-ready", { detail: lenis }));

      onClick = (event: MouseEvent) => {
        const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
          "a[href]",
        );
        if (!anchor || !anchor.hash || anchor.origin !== window.location.origin) {
          return;
        }
        // Âncora na própria página: rola suave sem o salto nativo do navegador.
        if (anchor.pathname === window.location.pathname) {
          event.preventDefault();
          scrollToHash(lenis, anchor.hash);
          window.history.replaceState(null, "", anchor.hash);
        }
        // Âncora de outra rota (ex.: /#loja saindo de /products): o Link do
        // Next navega e o efeito abaixo rola até o elemento na nova página.
      };

      document.addEventListener("click", onClick);
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  useLayoutEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      // Imediato: o Lenis ainda tem a altura da página anterior e, 250ms
      // depois, o resize dele interrompe uma rolagem suave no meio.
      const run = () => scrollToHash(lenisRef.current, hash, true);
      let second = 0;
      const frame = requestAnimationFrame(() => {
        second = requestAnimationFrame(run);
      });
      const settle = window.setTimeout(() => {
        const target = resolveAnchor(hash);
        if (!target) return;
        const top = target.getBoundingClientRect().top;
        const trackBottom = document.querySelector(".hero-track")?.getBoundingClientRect().bottom ?? -1;
        const forestLeft = trackBottom <= 1;
        const inPlace = top > -8 && top < window.innerHeight * 0.55;
        if (!forestLeft || !inPlace) run();
      }, 700);
      return () => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(second);
        window.clearTimeout(settle);
      };
    }
    // Sem âncora, a página começa no topo. O Lenis trata "já estou em 0"
    // como nada a fazer, mesmo quando o ScrollTrigger devolveu a rolagem
    // da loja por cima. Por isso a janela é ajustada à parte.
    const toTop = () => {
      window.scrollTo(0, 0);
      const lenis = lenisRef.current;
      if (!lenis) return;
      if (lenis.scroll > 1) lenis.scrollTo(0, { immediate: true, force: true });
      if (window.scrollY > 0) window.scrollTo(0, 0);
      if (window.scrollY <= 1 && lenis.scroll > 1) lenis.resize();
    };
    toTop();
    // O refresh do ScrollTrigger roda no próximo frame e pode repor a
    // rolagem. O segundo frame corre depois disso.
    let second = 0;
    const frame = requestAnimationFrame(() => {
      toTop();
      second = requestAnimationFrame(toTop);
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(second);
    };
  }, [pathname]);

  return <>{children}</>;
}