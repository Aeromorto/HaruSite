"use client";

import Link from "next/link";
import { useI18n } from "@/app/_lib/i18n";

export default function Missed() {
  const { t } = useI18n();

  return (
    <main id="conteudo" tabIndex={-1} className="section">
      <header className="page-head">
        <h1 className="page-head__title">404</h1>
        <p className="page-head__lead">{t("notfound.text")}</p>
      </header>
      <Link className="matter__cta" href="/">
        {t("notfound.home")}
      </Link>
    </main>
  );
}
