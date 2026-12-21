"use client";

import LegalNotes from "../legalNotes/legalNotes";
import LegalTitle from "../legalTitle/legalTitle";
import { LEGAL_DOCS, type LegalKind } from "@/app/_data/legal";
import { useI18n } from "@/app/_lib/i18n";

/** Conteúdo das páginas legais (Privacidade e Termos), em pt e en. */
export default function LegalContent({ kind }: { kind: LegalKind }) {
  const { lang } = useI18n();
  const doc = LEGAL_DOCS[kind][lang];

  return (
    <main id="conteudo" className="w-full max-w-7xl mx-auto px-6 md:px-12 py-16">
      <section className="flex flex-col gap-10 text-text max-w-[40rem]">
        <div className="reveal">
          <LegalTitle subtitle={doc.kicker} title={doc.title} />
        </div>
        <p className="reveal text-xs font-light uppercase tracking-widest text-muted">
          {doc.updated}
        </p>
        <p className="reveal font-light text-base md:text-lg text-text/90 leading-relaxed">
          {doc.lead}
        </p>
        <div className="flex flex-col gap-10 mt-2">
          {doc.sections.map((section) => (
            <div key={section.title} className="reveal">
              <LegalNotes
                title={section.title}
                paragraphs={section.paragraphs}
                items={section.items}
              />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
