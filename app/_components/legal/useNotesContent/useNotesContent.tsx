"use client";

import { useI18n } from "@/app/_lib/i18n";

const NOTES = ["1", "2", "3", "4", "5", "6"] as const;

export default function UseNotesContent() {
  const { t } = useI18n();

  return (
    <main id="conteudo" className="use-notes" tabIndex={-1}>
      <header className="page-head">
        <p className="kicker reveal">{t("use.kicker")}</p>
        <h1 className="page-head__title reveal">{t("use.h1")}</h1>
        <p className="page-head__lead reveal">{t("use.lead")}</p>
      </header>
      <div className="notes">
        {NOTES.map((n) => (
          <details className="note reveal" key={n}>
            <summary>{t(`use.q${n}`)}</summary>
            <div className="note__body">
              <p>{t(`use.a${n}p1`)}</p>
            </div>
          </details>
        ))}
      </div>
    </main>
  );
}
