"use client";

import { useI18n } from "./_lib/i18n";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  return (
    <main id="conteudo" tabIndex={-1} className="section">
      <header className="page-head">
        <h1 className="page-head__title">{t("error.title")}</h1>
        <p className="page-head__lead">{t("error.text")}</p>
      </header>
      <button type="button" className="matter__cta" onClick={reset}>
        {t("error.retry")}
      </button>
    </main>
  );
}
