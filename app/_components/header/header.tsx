"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/app/_lib/i18n";
import { useCart } from "../cart/cartContext";
import { useCartUi } from "../cart/cartShell";

const LINKS = [
  ["/#loja", "nav.shop"],
  ["/#marca", "nav.brand"],
  ["/microplastic", "nav.matter"],
  ["/use-notes", "nav.use"],
  ["/#contato", "nav.contact"],
] as const;

export default function Header() {
  const { t } = useI18n();
  const { count } = useCart();
  const { open, toggle } = useCartUi();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [kraft, setKraft] = useState(false);

  useEffect(() => {
    setKraft(document.documentElement.getAttribute("data-theme") === "kraft");
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("nav-open", menu);
    return () => document.documentElement.classList.remove("nav-open");
  }, [menu]);

  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  function toggleTheme() {
    const next = kraft ? "clara" : "kraft";
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("haru-theme", next);
    } catch {
      /* ignore */
    }
    setKraft(!kraft);
  }

  return (
    <header className="nav" id="topo">
      <Link className="nav__mark" href="/#loja">
        HARU
      </Link>
      <div className="nav__right">
        <ul className="nav__links" id="navLinks">
          {LINKS.map(([href, key]) => (
            <li key={key}>
              <Link href={href} onClick={() => setMenu(false)}>
                {t(key)}
              </Link>
            </li>
          ))}
        </ul>
        <div className="nav__tools">
          <button
            className="theme-toggle"
            type="button"
            aria-pressed={kraft}
            aria-label={kraft ? t("theme.toClara") : t("theme.toKraft")}
            onClick={toggleTheme}
          >
            <svg className="theme-toggle__moon" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="theme-toggle__moon-halo" cx="12" cy="12" r="8.4" />
              <path
                className="theme-toggle__moon-body"
                d="M16.5 12.5A6.5 6.5 0 0 1 11 5.1 7 7 0 1 0 18.9 13a6.5 6.5 0 0 1-2.4-.5Z"
              />
            </svg>
            <svg className="theme-toggle__sun" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="theme-toggle__sun-disc" cx="12" cy="12" r="4" />
              <g className="theme-toggle__sun-rays">
                <path d="M12 3v1.6M12 19.4V21M4.9 4.9l1.1 1.1M18 18l1.1 1.1M3 12h1.6M19.4 12H21M4.9 19.1 6 18M18 6l1.1-1.1" />
              </g>
            </svg>
          </button>
          <button
            className="cart-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="cartDrawer"
            aria-label={t("cart.open")}
            onClick={toggle}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <g className="cart-toggle__drops">
                <circle cx="9.7" cy="5.05" r="0.55" />
                <circle cx="12.15" cy="4.15" r="0.46" />
                <circle cx="14.35" cy="5.35" r="0.4" />
              </g>
              <path d="M8.85 8.2V6.2A3.15 3.15 0 0 1 12 3.1 3.15 3.15 0 0 1 15.15 6.2V8.2" />
              <ellipse cx="12" cy="8.35" rx="7.35" ry="1.9" />
              <path d="M4.9 8.55c.55 3.55 1.15 9.35 7.1 9.35s6.55-5.8 7.1-9.35" />
              <path d="M6.7 11.85c.5 2.7 1.7 4.85 5.3 4.85s4.8-2.15 5.3-4.85" />
              <path d="M8.15 14.95c.4 1.25 1.3 2.05 3.85 2.05s3.45-.8 3.85-2.05" />
            </svg>
            <span className="cart-toggle__count" hidden={count < 1}>
              {count}
            </span>
          </button>
        </div>
        <button
          className="nav__menu"
          type="button"
          aria-expanded={menu}
          aria-controls="navLinks"
          aria-label={menu ? t("nav.close") : t("nav.menu")}
          onClick={() => setMenu((value) => !value)}
        >
          <span className="nav__menu-bar" aria-hidden="true" />
          <span className="nav__menu-bar" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
