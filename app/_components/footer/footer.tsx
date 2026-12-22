"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import type Lenis from "lenis";
import { asset } from "@/app/_lib/assets";
import { useI18n } from "@/app/_lib/i18n";

const LINKS = [
  ["/#loja", "nav.shop"],
  ["/#marca", "nav.brand"],
  ["/microplastic", "nav.matter"],
  ["/use-notes", "nav.use"],
  ["/#contato", "nav.contact"],
] as const;

export default function Footer() {
  const { t, lang, toggleLang } = useI18n();
  const pathname = usePathname();

  function goToForest(event: MouseEvent<HTMLAnchorElement>) {
    if (pathname !== "/") return;
    event.preventDefault();
    const lenis = (window as unknown as { haruLenis?: Lenis }).haruLenis;
    if (lenis) lenis.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
    window.history.replaceState(null, "", "/");
  }

  return (
    <footer className="site-footer">
      <Link className="footer__brand" href="/" onClick={goToForest}>
        <span className="footer__mark" aria-hidden="true">
          <img src={asset("/logos/logo-olive.png")} alt="" width={52} height={62} />
        </span>
        HARU
      </Link>
      <nav aria-label={t("footer.nav")}>
        {LINKS.map(([href, key]) => (
          <Link key={key} href={href}>
            {t(key)}
          </Link>
        ))}
      </nav>
      <div className="footer__end">
        <button
          className="lang-toggle"
          type="button"
          aria-label={lang === "en" ? t("lang.toPt") : t("lang.toEn")}
          onClick={toggleLang}
        >
          <svg className="lang-toggle__mark" viewBox="0 0 64 64" aria-hidden="true">
            <rect x="25.4" y="15.2" width="28.6" height="35.2" rx="5.2" fill="var(--white)" />
            <text
              x="37.4"
              y="45.6"
              fill="var(--olive-deep)"
              fontFamily="Noto Sans JP, Yu Gothic, Hiragino Sans, sans-serif"
              fontSize="18.5"
              fontWeight="500"
            >
              ほ
            </text>
            <path
              fill="var(--olive)"
              d="M16.5 8.9h20.4c3.5 0 6.3 2.8 6.3 6.3L28.1 52.2H16.5c-3.5 0-6.3-2.8-6.3-6.3V15.2c0-3.5 2.8-6.3 6.3-6.3z"
            />
            <path fill="var(--forest)" d="M32.1 43.2 28.1 52.2 38.6 56.4 41.4 47.1z" />
            <path fill="var(--ivory)" d="M16.9 21.5h4.1v7.5h7.3v-7.5h4.1V41.2h-4.1v-8.1h-7.3v8.1h-4.1z" />
          </svg>
        </button>
        <span className="footer__rule" aria-hidden="true" />
        <p>{t("footer.copy")}</p>
      </div>
      <p className="legal">
        <span>{t("legal.copy")}</span>
        <span className="legal__sep" aria-hidden="true">
          ·
        </span>
        <Link href="/privacy">{t("legal.privacy")}</Link>
        <span className="legal__sep" aria-hidden="true">
          ·
        </span>
        <Link href="/terms">{t("legal.terms")}</Link>
      </p>
    </footer>
  );
}
