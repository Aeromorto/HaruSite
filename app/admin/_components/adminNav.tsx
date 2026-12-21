"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Resumo" },
  { href: "/orders", label: "Pedidos" },
  { href: "/customers", label: "Clientes" },
  { href: "/newsletter", label: "Newsletter" },
  { href: "/analytics", label: "Cestas e visitas" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ siteUrl }: { siteUrl: string }) {
  const pathname = usePathname() || "/";
  return (
    <header className="sticky top-0 z-20 border-b border-black/10 bg-ivory/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <Link
          href="/"
          className="w-fit font-[Cormorant_Garamond_Variable] text-2xl font-semibold tracking-[0.14em] text-olive-deep sm:text-3xl"
        >
          HARU{" "}
          <span className="font-[Outfit_Variable] text-[10px] font-normal uppercase tracking-[0.25em] text-muted">
            admin
          </span>
        </Link>
        <nav
          aria-label="Navegação do admin"
          className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1 text-xs uppercase tracking-wider lg:mx-0 lg:flex-wrap lg:justify-end lg:overflow-visible lg:pb-0"
        >
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-2 transition-colors ${
                  active
                    ? "bg-olive-deep text-white"
                    : "text-olive-deep hover:bg-cream hover:text-forest"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <a
            href={siteUrl}
            className="whitespace-nowrap rounded-full px-3 py-2 text-muted transition-colors hover:bg-cream hover:text-olive-deep"
          >
            Ver a loja
          </a>
          <form action="/api/admin/logout" method="post">
            <button
              type="submit"
              className="whitespace-nowrap rounded-full px-3 py-2 text-muted transition-colors hover:bg-cream hover:text-olive-deep"
            >
              Sair
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
