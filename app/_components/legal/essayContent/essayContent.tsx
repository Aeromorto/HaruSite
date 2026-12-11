"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { asset } from "@/app/_lib/assets";
import { useI18n } from "@/app/_lib/i18n";

const REELS = [
  {
    files: ["materia-01-1.jpg", "materia-01-2.jpg", "materia-01-3.jpg", "materia-01-4.jpg"],
    alts: [
      "Placa de laboratório com fragmentos de microplástico",
      "Ilustração de cerdas de nylon soltando partículas na boca",
      "Cerdas de uma escova sobre os dentes, com partículas soltas na gengiva",
      "Copo d’água ao lado de uma escova de nylon, com fios plásticos visíveis na água",
    ],
    block: "essay-block",
    kicker: "essay.01.kicker",
    title: "essay.01.title",
    paragraphs: ["essay.01.p1", "essay.01.p2", "essay.01.p3"],
  },
  {
    files: ["materia-02-1.jpg", "materia-02-2.jpg", "materia-02-3.jpg", "materia-02-4.jpg"],
    alts: [
      "Pilha de escovas de plástico usadas, amontoadas ao sol",
      "Escova gasta largada na areia, entre algas",
      "Monte de escovas de plástico num aterro",
      "Escovas de plástico fincadas na areia, à beira da água",
    ],
    block: "essay-block essay-block--alt essay-block--cream",
    kicker: "essay.02.kicker",
    title: "essay.02.title",
    paragraphs: ["essay.02.p1", "essay.02.p2", "essay.02.p3"],
  },
  {
    files: ["materia-03-1.jpg", "materia-03-2.jpg", "materia-03-3.jpg", "materia-03-4.jpg"],
    alts: [
      "Close da crina de um cavalo, fios de queratina à luz",
      "Crina castanha aparada, rente ao pelo do cavalo",
      "Close de crina mesclada, fios claros e escuros",
      "Crina clara de um cavalo, em close",
    ],
    block: "essay-block",
    kicker: "essay.03.kicker",
    title: "essay.03.title",
    paragraphs: ["essay.03.p1", "essay.03.p2", "essay.03.p3", "essay.03.p4"],
  },
] as const;

function Reel({
  files,
  alts,
  active,
}: {
  files: readonly string[];
  alts: readonly string[];
  active: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!active || held) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % files.length);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [active, held, files.length]);

  function step(dir: number) {
    setIndex((current) => (current + dir + files.length) % files.length);
  }

  return (
    <figure
      className={held ? "essay-reel reveal is-held" : "essay-reel reveal"}
      data-essay-reel
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button")) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - rect.left;
        if (x < rect.width * 0.36) step(-1);
        else if (x > rect.width * 0.64) step(1);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div className="essay-reel__stage">
        {files.map((file, i) => (
          <img
            key={file}
            className={i === index ? "is-on" : undefined}
            src={asset(`/background/${file}`)}
            alt={alts[i]}
            width={1600}
            height={900}
            aria-hidden={i === index ? undefined : true}
          />
        ))}
      </div>
      <div className="essay-reel__nav">
        <button type="button" className="essay-reel__btn" aria-label="Imagem anterior" onClick={() => step(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 6.5 8.5 12l6 5.5" />
          </svg>
        </button>
        <button type="button" className="essay-reel__btn" aria-label="Imagem seguinte" onClick={() => step(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9.5 6.5 15.5 12l-6 5.5" />
          </svg>
        </button>
      </div>
      <div className="essay-reel__dots">
        {files.map((file, i) => (
          <button
            key={file}
            type="button"
            className={i === index ? "essay-reel__dot is-on" : "essay-reel__dot"}
            aria-label={String(i + 1)}
            aria-current={i === index ? "true" : undefined}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </figure>
  );
}

export default function EssayContent() {
  const { t } = useI18n();
  const [reading, setReading] = useState(0);

  useEffect(() => {
    const blocks = Array.from(document.querySelectorAll(".essay-block"));
    const pick = () => {
      const mid = window.innerHeight * 0.46;
      let best = 0;
      let bestDist = Infinity;
      blocks.forEach((section, i) => {
        const rect = section.getBoundingClientRect();
        if (rect.bottom < 72 || rect.top > window.innerHeight - 36) return;
        const dist = Math.abs((rect.top + rect.bottom) / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      setReading(best);
    };
    pick();
    window.addEventListener("scroll", pick, { passive: true });
    window.addEventListener("resize", pick);
    return () => {
      window.removeEventListener("scroll", pick);
      window.removeEventListener("resize", pick);
    };
  }, []);

  return (
    <main id="conteudo" tabIndex={-1}>
      <header className="page-head">
        <p className="kicker reveal">{t("essay.kicker")}</p>
        <h1 className="page-head__title reveal">{t("essay.h1")}</h1>
        <p className="page-head__lead reveal">{t("essay.lead")}</p>
      </header>
      <article>
        {REELS.map((reel, index) => (
          <section className={reel.block} key={reel.kicker}>
            <Reel files={reel.files} alts={reel.alts} active={reading === index} />
            <div className="essay-block__body">
              <p className="kicker reveal">{t(reel.kicker)}</p>
              <h2 className="reveal">{t(reel.title)}</h2>
              {reel.paragraphs.map((key) => (
                <p className="reveal" key={key}>
                  {t(key)}
                </p>
              ))}
            </div>
          </section>
        ))}
      </article>
      <aside className="essay-notes">
        <p>{t("essay.notes")}</p>
      </aside>
      <p className="essay-close">
        <Link className="matter__cta reveal" href="/#loja">
          {t("essay.cta")}
        </Link>
      </p>
    </main>
  );
}
