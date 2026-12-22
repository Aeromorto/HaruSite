"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { asset } from "@/app/_lib/assets";
import { useI18n } from "@/app/_lib/i18n";

const VALUES = [
  ["01", "why1.name", "why1.text"],
  ["02", "why2.name", "why2.text"],
  ["03", "why3.name", "why3.text"],
] as const;

function Letter() {
  const { t, lang } = useI18n();
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("email") || "")
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setNote(t("letter.err"));
      return;
    }
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: value, lang }),
      });
      const body = (await response.json().catch(() => null)) as { ok?: boolean; already?: boolean } | null;
      if (!body?.ok) {
        setNote(t("letter.err"));
        return;
      }
      setDone(true);
      setNote(t(body.already ? "letter.dup" : "letter.ok"));
    } catch {
      setNote(t("letter.err"));
    }
  }

  return (
    <section className="section letter" id="cartas">
      <div className="letter__copy">
        <p className="kicker reveal">{t("letter.kicker")}</p>
        <h2 className="letter__title reveal">{t("letter.title")}</h2>
        <p className="letter__text reveal">{t("letter.text")}</p>
        <form className={done ? "letter__form reveal is-done" : "letter__form reveal"} onSubmit={submit} noValidate>
          <label className="visually-hidden" htmlFor="letterEmail">
            {t("letter.label")}
          </label>
          <input
            id="letterEmail"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder={t("letter.placeholder")}
          />
          <button type="submit">{t("letter.submit")}</button>
        </form>
        <p className="letter__note" hidden={!note}>
          {note}
        </p>
      </div>
    </section>
  );
}

export default function HomeContent() {
  const { t } = useI18n();

  return (
    <>
      <section className="section manifesto" id="marca">
        <p className="kicker reveal">{t("brand.kicker")}</p>
        <h2 className="manifesto__quote reveal">{t("brand.quote")}</h2>
        <p className="manifesto__lead reveal">{t("brand.lead")}</p>
        <figure className="manifesto__photo reveal">
          <img src={asset("/background/marca-crina.jpg")} alt={t("brand.alt")} />
        </figure>
      </section>

      <section className="section values" id="porque">
        <p className="kicker reveal">{t("why.kicker")}</p>
        <h2 className="values__title reveal">{t("why.title")}</h2>
        <div className="values__grid">
          {VALUES.map(([index, name, text]) => (
            <article className="value reveal" key={index}>
              <p className="value__index">{index}</p>
              <h3 className="value__name">{t(name)}</h3>
              <p className="value__text">{t(text)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section matter" id="materia">
        <p className="kicker reveal">{t("matter.kicker")}</p>
        <h2 className="matter__title reveal">{t("matter.title")}</h2>
        <p className="matter__lead reveal">{t("matter.lead")}</p>
        <Link className="matter__cta reveal" href="/microplastic">
          {t("matter.cta")}
        </Link>
      </section>

      <Letter />

      <section className="section section--tight contact" id="contato">
        <div className="contact__media" aria-hidden="true">
          <img src={asset("/background/contact-horses.jpg")} alt="" />
          <div className="contact__veil" />
        </div>
        <h2 className="contact__title reveal">{t("contact.title")}</h2>
        <p className="contact__text reveal">{t("contact.text")}</p>
        <nav className="contact__ways reveal" aria-label={t("contact.ways")}>
          <a className="contact__way" href="mailto:contato@haru.natural" aria-label={t("contact.emailAria")}>
            <span className="contact__way-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path fillRule="evenodd" d="M3.1 6.35h17.8v12.4H3.1V6.35Zm.75 0L12 13.2 20.15 6.35H3.85Z" />
              </svg>
            </span>
            <span>{t("contact.email")}</span>
          </a>
          <a
            className="contact__way"
            href="https://www.instagram.com/harunaturais/"
            aria-label={t("contact.ig")}
            rel="noopener noreferrer"
            target="_blank"
          >
            <span className="contact__way-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 2.2c3.2 0 3.6 0 4.9.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.9c-.1 3.2-1.6 4.8-4.9 4.9-1.3.1-1.6.1-4.9.1s-3.6 0-4.8-.1c-3.3-.1-4.9-1.7-5-4.9C2 15.6 2 15.3 2 12s0-3.6.1-4.8C2.2 4 3.8 2.4 7.1 2.3 8.4 2.2 8.7 2.2 12 2.2m0-2.2C8.7 0 8.3 0 7 .1 2.7.3.3 2.7.1 7.1 0 8.3 0 8.7 0 12s0 3.7.1 4.9c.2 4.4 2.6 6.8 7 7C8.3 24 8.7 24 12 24s3.7 0 4.9-.1c4.4-.2 6.8-2.6 7-7 .1-1.2.1-1.6.1-4.9s0-3.7-.1-4.9c-.2-4.4-2.6-6.8-7-7C15.7 0 15.3 0 12 0z" />
                <path d="M12 5.8A6.2 6.2 0 1 0 18.2 12 6.2 6.2 0 0 0 12 5.8zm0 10.2A4 4 0 1 1 16 12a4 4 0 0 1-4 4z" />
                <circle cx="18.4" cy="5.6" r="1.4" />
              </svg>
            </span>
            <span>Instagram</span>
          </a>
          <a className="contact__way contact__way--wa" id="haruWhatsapp" aria-label={t("contact.wa")}>
            <span className="contact__way-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12.04 2C6.5 2 2.03 6.45 2.03 12c0 1.77.46 3.45 1.28 4.91L2 22l5.25-1.38A9.93 9.93 0 0 0 12.04 22C17.57 22 22 17.55 22 12S17.57 2 12.04 2zm0 18.2c-1.64 0-3.22-.48-4.56-1.33l-.33-.2-3.12.82.83-3.04-.21-.33A8.18 8.18 0 0 1 3.84 12c0-4.5 3.68-8.16 8.2-8.16 4.51 0 8.2 3.66 8.2 8.16 0 4.51-3.69 8.2-8.2 8.2zm4.46-5.8c-.3-.1-1.6-.8-1.8-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.1.2-.3.2-.6.1-1.6-.8-2.6-1.4-3.7-3.2-.3-.5.3-.4.8-1.5.1-.2 0-.4 0-.5-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.8 4.4 3.8 1.6.6 2.2.7 3 .4.5-.2 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.5-.3z" />
              </svg>
            </span>
            <span>WhatsApp</span>
          </a>
        </nav>
      </section>
    </>
  );
}
