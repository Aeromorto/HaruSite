"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { useI18n } from "@/app/_lib/i18n";

const NOTES = ["1", "2", "3", "4", "5", "6"] as const;
const HOVER_QUERY = "(hover: hover) and (pointer: fine)";
// A click that arrives with the pointer is still the opening gesture.
const OPEN_GESTURE_MS = 400;

function canHoverOpen(pointerType: string) {
  if (pointerType === "touch") return false;
  return window.matchMedia(HOVER_QUERY).matches;
}

function Note({ question, answer }: { question: string; answer: string }) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const stamp = useRef(0);
  const timer = useRef(0);

  useEffect(() => {
    return () => window.clearTimeout(timer.current);
  }, []);

  function onPointerEnter(event: PointerEvent<HTMLDetailsElement>) {
    const details = detailsRef.current;
    if (!details || details.open || !canHoverOpen(event.pointerType)) return;
    const mark = performance.now();
    stamp.current = mark;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (stamp.current !== mark || !detailsRef.current || detailsRef.current.open) return;
      detailsRef.current.open = true;
    }, 0);
  }

  function onPointerDown(event: PointerEvent<HTMLDetailsElement>) {
    const details = detailsRef.current;
    if (!details || !stamp.current) return;
    const summary = details.querySelector("summary");
    if (!summary?.contains(event.target as Node)) return;
    const openingGesture = !details.open || performance.now() - stamp.current < OPEN_GESTURE_MS;
    stamp.current = 0;
    if (openingGesture) details.dataset.keepOpen = "1";
  }

  function onPointerLeave() {
    const details = detailsRef.current;
    if (!details?.open) return;
    stamp.current = 0;
    delete details.dataset.keepOpen;
  }

  function onSummaryClick(event: MouseEvent<HTMLElement>) {
    const details = detailsRef.current;
    if (!details || details.dataset.keepOpen !== "1") return;
    delete details.dataset.keepOpen;
    event.preventDefault();
    details.open = true;
  }

  return (
    <details
      className="note reveal"
      ref={detailsRef}
      onPointerEnter={onPointerEnter}
      onPointerDown={onPointerDown}
      onPointerLeave={onPointerLeave}
    >
      <summary onClick={onSummaryClick}>{question}</summary>
      <div className="note__body">
        <p>{answer}</p>
      </div>
    </details>
  );
}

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
          <Note key={n} question={t(`use.q${n}`)} answer={t(`use.a${n}p1`)} />
        ))}
      </div>
    </main>
  );
}
