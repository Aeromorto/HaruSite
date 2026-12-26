"use client";

import { useState, type FormEvent } from "react";
import { useI18n } from "@/app/_lib/i18n";
import { CTA_SOLID, PAGE_PAD } from "@/app/_lib/uiClasses";

const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** Seção "Cartas": inscrição real com dupla confirmação por e-mail. */
export default function Newsletter() {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!emailOk(value)) {
      setNote(t("letter.err"));
      return;
    }
    setPending(true);
    setNote(null);
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, lang }),
      });
      const result = (await response.json().catch(() => null)) as { ok?: boolean } | null;
      if (response.ok && result?.ok) {
        setDone(true);
        setNote(t("letter.ok"));
      } else if (response.status === 400) {
        setNote(t("letter.err"));
      } else {
        setNote(t("letter.fail"));
      }
    } catch {
      setNote(t("letter.fail"));
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      id="cartas"
      className={`${PAGE_PAD} scroll-mt-[calc(var(--nav-h)+0.4rem)] flex flex-col items-center justify-center bg-cream py-[8.5rem] text-center text-text transition-colors duration-[var(--theme-time)] ease-[var(--theme-ease)] max-[900px]:py-[5.5rem]`}
    >
      <div className="mx-auto flex max-w-[34rem] flex-col items-center justify-center">
        <p className="reveal mb-[0.35rem] font-script text-[1.85rem] leading-none tracking-[0.12em] text-olive">
          {t("letter.kicker")}
        </p>
        <h2 className="reveal max-w-[22ch] font-script text-[clamp(2.7rem,5.2vw,3.85rem)] font-normal leading-[1.12] text-olive-deep hyphens-none">
          {t("letter.title")}
        </h2>
        <p className="reveal mx-auto mt-[0.85rem] max-w-[28rem] font-script text-[clamp(1.55rem,2.5vw,1.9rem)] font-normal leading-[1.38] text-muted">
          {t("letter.text")}
        </p>

        <form
          className="reveal mt-[1.8rem] flex w-[min(32rem,100%)] flex-row justify-center gap-[0.55rem] max-[900px]:flex-col"
          onSubmit={submit}
          noValidate
        >
          <label className="sr-only" htmlFor="letterEmail">
            {t("letter.label")}
          </label>
          <input
            id="letterEmail"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t("letter.placeholder")}
            disabled={done || pending}
            className="min-w-0 flex-1 border border-olive-deep bg-ivory px-[1.05rem] pb-[0.85rem] pt-[0.7rem] font-script text-[1.55rem] font-normal tracking-[0.02em] text-text placeholder:text-muted/70 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-olive-deep disabled:opacity-60 max-[900px]:text-[1.5rem]"
          />
          <button
            type="submit"
            disabled={done || pending}
            className={`${CTA_SOLID} shrink-0 px-[1.25rem] pb-[0.72rem] pt-[0.55rem] font-script text-[1.7rem] font-normal leading-none tracking-[0.04em] text-ivory disabled:opacity-60 max-[900px]:min-h-[2.75rem] max-[900px]:w-full`}
          >
            {t("letter.submit")}
          </button>
        </form>

        {note && (
          <p
            className="reveal mt-4 font-script text-[1.55rem] leading-tight text-olive-deep"
            role="status"
          >
            {note}
          </p>
        )}
      </div>
    </section>
  );
}
