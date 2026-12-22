"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** A V6.2 pinta o ensaio e a página de produto pelo `body`. */
export default function BodyMark() {
  const pathname = usePathname();

  useEffect(() => {
    const body = document.body;
    body.classList.remove("is-essay");
    delete body.dataset.page;
    if (pathname.startsWith("/microplastic")) {
      body.classList.add("is-essay");
      body.dataset.page = "essay";
    } else if (pathname.startsWith("/use-notes")) {
      body.dataset.page = "use";
    } else if (pathname.startsWith("/products/") && pathname !== "/products") {
      body.dataset.page = "product";
    } else if (pathname.startsWith("/privacy") || pathname.startsWith("/terms")) {
      body.dataset.page = "legal";
    }
    return () => {
      body.classList.remove("is-essay");
      delete body.dataset.page;
    };
  }, [pathname]);

  return null;
}
