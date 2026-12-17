"use client";

import { useState, type FormEvent } from "react";
import { useI18n } from "@/app/_lib/i18n";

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
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        already?: boolean;
      } | null;
      if (response.ok && result?.ok) {
        setDone(true);
        setNote(t(result.already ? "letter.dup" : "letter.ok"));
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
      className="flex flex-col place-items-center text-center gap-5 py-30 px-5 text-text"
      id="cartas"
    >
      <p className="uppercase tracking-widest text-sm font-light">
        {t("letter.kicker")}
      </p>
      <h2 className="font-[Cormorant_Garamond_Variable] text-5xl font-medium min-w-auto max-w-2xl">
        {t("letter.title")}
      </h2>
      <p className="font-light min-w-auto max-w-xl">{t("letter.text")}</p>
      <form
        className="flex flex-col sm:flex-row gap-3 w-full max-w-md mt-4"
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
          className="input input-bordered flex-1 bg-transparent"
        />
        <button
          type="submit"
          disabled={done || pending}
          className="btn bg-olive-deep font-light tracking-widest text-white uppercase text-sm"
        >
          {t("letter.submit")}
        </button>
      </form>
      {note && (
        <p className="text-sm font-light text-muted" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
