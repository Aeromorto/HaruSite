"use client";

import { useI18n } from "@/app/_lib/i18n";

const SECTIONS = ["a", "b", "c", "d", "e"] as const;

export default function LegalContent({ kind }: { kind: "privacy" | "terms" }) {
  const { t } = useI18n();

  return (
    <main id="conteudo" tabIndex={-1}>
      <header className="page-head">
        <p className="kicker reveal">{t(`${kind}.kicker`)}</p>
        <h1 className="page-head__title reveal">{t(`${kind}.h1`)}</h1>
        <p className="page-head__lead reveal">{t(`${kind}.lead`)}</p>
      </header>
      <article className="legal-doc">
        {SECTIONS.map((section, index) => (
          <div key={section}>
            <h2>{t(`${kind}.h2${section}`)}</h2>
            <p>{t(`${kind}.p${index + 1}`)}</p>
          </div>
        ))}
      </article>
    </main>
  );
}
