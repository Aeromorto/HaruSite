"use client";

import { useState, type FormEvent } from "react";
import { useI18n } from "@/app/_lib/i18n";

const UF_ZONE: Record<string, string> = {
  SP: "se", RJ: "se", ES: "se", MG: "se",
  PR: "s", SC: "s", RS: "s",
  DF: "co", GO: "co", MT: "co", MS: "co",
  BA: "ne", SE: "ne", AL: "ne", PE: "ne", PB: "ne", RN: "ne", CE: "ne", PI: "ne", MA: "ne",
  AM: "n", PA: "n", AC: "n", RO: "n", RR: "n", AP: "n", TO: "n",
};

const ZONE_RATE: Record<string, { pac: number; sedex: number; pacDays: [number, number]; sedexDays: [number, number] }> = {
  se: { pac: 14.9, sedex: 24.9, pacDays: [4, 7], sedexDays: [1, 3] },
  s: { pac: 18.9, sedex: 29.9, pacDays: [5, 8], sedexDays: [2, 4] },
  co: { pac: 22.9, sedex: 34.9, pacDays: [6, 10], sedexDays: [3, 5] },
  ne: { pac: 27.9, sedex: 42.9, pacDays: [7, 12], sedexDays: [4, 6] },
  n: { pac: 32.9, sedex: 49.9, pacDays: [8, 14], sedexDays: [5, 8] },
};

const moneyBr = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const maskCep = (value: string) =>
  value.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");

interface Rate {
  key: string;
  price: number;
  min: number;
  max: number;
}

export default function Shipping({ weight }: { weight: number }) {
  const { t } = useI18n();
  const [cep, setCep] = useState("");
  const [place, setPlace] = useState("");
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [note, setNote] = useState("");

  const factor = weight === 2 ? 1.15 : weight === 4 ? 1.28 : weight === 3 ? 1.4 : 1;

  async function lookup(digits: string) {
    try {
      // O CEP é consultado pelo servidor: o CSP do site não libera o ViaCEP no navegador.
      const response = await fetch(`/api/postal/${digits}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 404) throw new Error("miss");
      if (!response.ok) throw new Error("network");
      const data = (await response.json()) as { city?: string; state?: string };
      const uf = String(data.state || "").toUpperCase();
      const zone = UF_ZONE[uf] || "se";
      const base = ZONE_RATE[zone];
      setPlace(t("product.cepWhere", { city: data.city || "", uf }));
      setRates([
        { key: "product.pac", price: base.pac * factor, min: base.pacDays[0], max: base.pacDays[1] },
        { key: "product.sedex", price: base.sedex * factor, min: base.sedexDays[0], max: base.sedexDays[1] },
      ]);
      setNote(t("product.shipNote"));
    } catch (error) {
      setPlace("");
      setRates(null);
      setNote(t(error instanceof Error && error.message === "miss" ? "product.cepMiss" : "product.cepNet"));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setPlace("");
      setRates(null);
      setNote(t("product.cepErr"));
      return;
    }
    setNote("");
    void lookup(digits);
  }

  return (
    <section className="product__block" aria-labelledby="shipTitle">
      <h2 className="product__block-title" id="shipTitle">
        {t("product.ship")}
      </h2>
      <form className="ship" onSubmit={submit} noValidate>
        <label className="visually-hidden" htmlFor="cepInput">
          {t("product.cep")}
        </label>
        <div className="ship__row">
          <input
            id="cepInput"
            name="cep"
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={9}
            value={cep}
            placeholder={t("product.cepPh")}
            onChange={(event) => setCep(maskCep(event.target.value))}
          />
          <button type="submit">{t("product.cepGo")}</button>
        </div>
        <p className="ship__place" hidden={!place}>
          {place}
        </p>
        <ul className="ship__opts" hidden={!rates}>
          {rates?.map((rate) => (
            <li key={rate.key}>
              <span>{t(rate.key)}</span>
              <span>{t("product.daysRange", { a: rate.min, b: rate.max })}</span>
              <span>{moneyBr(rate.price)}</span>
            </li>
          ))}
        </ul>
        <p className="ship__note" hidden={!note}>
          {note}
        </p>
      </form>
    </section>
  );
}
