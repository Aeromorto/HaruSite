"use client";

import { useEffect, useRef, useState } from "react";
import type { CartLine } from "../cart/cartContext";
import { useI18n, money } from "@/app/_lib/i18n";
import { sessionId, track } from "@/app/_lib/trackClient";
import { moneyBr, quoteFrete, type FreteRate } from "@/app/_lib/frete";

interface AddressForm {
  name: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
  whatsapp: string;
}

const emptyAddress: AddressForm = {
  name: "",
  cep: "",
  street: "",
  number: "",
  complement: "",
  district: "",
  city: "",
  uf: "",
  whatsapp: "",
};

declare global {
  interface Window {
    MercadoPago?: new (
      key: string,
      opts: { locale: string },
    ) => {
      bricks: () => {
        create: (
          type: string,
          container: string,
          options: Record<string, unknown>,
        ) => Promise<{ unmount: () => void }>;
      };
    };
  }
}

function loadSdk() {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("sdk"));
    document.head.appendChild(script);
  });
}

// Motivos de recusa do Mercado Pago que o comprador consegue resolver sozinho.
const REJECT_KEYS: Record<string, string> = {
  cc_rejected_insufficient_amount: "check.rejFunds",
  cc_rejected_bad_filled_security_code: "check.rejCode",
  cc_rejected_bad_filled_date: "check.rejDate",
  cc_rejected_bad_filled_card_number: "check.rejData",
  cc_rejected_bad_filled_other: "check.rejData",
  cc_rejected_call_for_authorize: "check.rejCall",
  cc_rejected_card_disabled: "check.rejCall",
  cc_rejected_high_risk: "check.rejRisk",
  cc_rejected_blacklist: "check.rejRisk",
  cc_rejected_max_attempts: "check.rejRisk",
  cc_rejected_duplicated_payment: "check.rejDup",
};

async function post(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  return response.json() as Promise<Record<string, unknown>>;
}

export default function CheckoutPanel({
  items,
  onBack,
  onPaid,
}: {
  items: CartLine[];
  onBack: () => void;
  onPaid: () => void;
}) {
  const { t, lang } = useI18n();
  const [step, setStep] = useState<"contact" | "address" | "pay" | "done">("contact");
  const [linkSent, setLinkSent] = useState(false);
  const [code, setCode] = useState("");
  const [signedAs, setSignedAs] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState<AddressForm>(emptyAddress);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [shipCost, setShipCost] = useState<number | null>(null);
  const [note, setNoteText] = useState("");
  const [noteErr, setNoteErr] = useState(false);
  const noteRef = useRef<HTMLParagraphElement>(null);
  // Aviso comum (cinza) ou erro (vermelho, lido pelo leitor de tela).
  const setNote = (text: string) => {
    setNoteText(text);
    setNoteErr(false);
  };
  const fail = (text: string) => {
    setNoteText(text);
    setNoteErr(true);
  };

  // O erro aparece junto do botão Pagar, e a gaveta rola até ele.
  useEffect(() => {
    if (noteErr && note) noteRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [note, noteErr]);
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState("");
  const [rates, setRates] = useState<FreteRate[] | null>(null);
  const [service, setService] = useState("");
  const [shipNote, setShipNote] = useState("");
  const [shipTry, setShipTry] = useState(0);
  const brick = useRef<{ unmount: () => void } | null>(null);

  const payloadItems = items.map((line) => ({ id: line.id, qty: line.qty }));
  const cartKey = items.map((line) => `${line.slug}:${line.qty}`).join("|");
  // O servidor recota o frete pelo CEP do endereço; o navegador só manda o serviço.
  const shipping = { cep: address.cep, uf: address.uf, serviceId: service };

  function setField(key: keyof AddressForm, value: string) {
    setAddress((prev) => ({ ...prev, [key]: value }));
  }

  async function lookupCep() {
    const cep = address.cep.replace(/\D/g, "");
    if (cep.length !== 8) {
      fail(t("product.cepErr"));
      return;
    }
    setBusy(true);
    setNote("");
    try {
      // Pelo servidor: o CSP do site não libera o ViaCEP no navegador.
      const response = await fetch(`/api/postal/${cep}`, { headers: { Accept: "application/json" } });
      if (response.status === 404) {
        fail(t("product.cepMiss"));
        return;
      }
      if (!response.ok) throw new Error("cep");
      const data = (await response.json()) as {
        street?: string;
        district?: string;
        city?: string;
        state?: string;
      };
      setAddress((prev) => ({
        ...prev,
        cep,
        street: data.street || prev.street,
        district: data.district || prev.district,
        city: data.city || prev.city,
        uf: data.state || prev.uf,
      }));
    } catch {
      fail(t("product.cepNet"));
    } finally {
      setBusy(false);
    }
  }

  async function continueContact() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      fail(t("check.emailErr"));
      return;
    }
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      fail(t("check.whatsappErr"));
      return;
    }
    setNote("");
    setAddress((prev) => ({ ...prev, whatsapp: digits }));
    setBusy(true);
    try {
      const result = await post("/api/auth/request-link", {
        email: email.trim().toLowerCase(),
        whatsapp: digits,
        lang,
      });
      if (!result.ok) {
        if (result.error === "email") fail(t("check.emailErr"));
        else if (result.error === "whatsapp") fail(t("check.whatsappErr"));
        else fail(t("check.linkErr"));
        return;
      }
      setLinkSent(true);
      setNote(t("check.linkSent", { email: email.trim() }));
    } catch {
      fail(t("check.linkErr"));
    } finally {
      setBusy(false);
    }
  }

  async function enterWithCode() {
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) {
      fail(t("check.codeErr"));
      return;
    }
    setBusy(true);
    try {
      const result = await post("/api/auth/verify-code", {
        email: email.trim().toLowerCase(),
        code: digits,
      });
      if (!result.ok) {
        fail(
          t(
            result.error === "expired"
              ? "check.codeExpired"
              : result.error === "locked" || result.error === "rate"
                ? "check.codeLocked"
                : "check.codeErr",
          ),
        );
        return;
      }
      setLinkSent(false);
      setCode("");
      setNote("");
      setStep("address");
    } catch {
      fail(t("check.linkErr"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!linkSent) return;
    let cancelled = false;
    const look = async () => {
      const response = await fetch("/api/account", { headers: { Accept: "application/json" } });
      if (cancelled || !response.ok) return;
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; profile?: { email?: string } }
        | null;
      if (!body?.ok) return;
      // Só vale a sessão do e-mail digitado: outra conta aberta neste navegador não passa.
      if ((body.profile?.email || "").toLowerCase() !== email.trim().toLowerCase()) return;
      setLinkSent(false);
      setNote("");
      setStep("address");
    };
    const timer = window.setInterval(() => void look(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkSent]);

  // Quem já entrou neste navegador vê o e-mail da conta e escolhe seguir com ela ou trocar.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/account", { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { ok?: boolean; profile?: { email?: string; whatsapp?: string; address?: Partial<AddressForm> } } | null) => {
        if (cancelled || !body?.ok || !body.profile?.email) return;
        const profile = body.profile;
        setSignedAs(profile.email || "");
        setEmail(profile.email || "");
        setWhatsapp(profile.whatsapp || "");
        const saved = profile.address || {};
        setAddress((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(emptyAddress) as (keyof AddressForm)[]) {
            if (!next[key] && typeof saved[key] === "string") next[key] = saved[key] as string;
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function switchEmail() {
    setBusy(true);
    try {
      await post("/api/auth/logout", {});
    } catch {
      /* a sessão expira sozinha */
    } finally {
      setBusy(false);
    }
    setSignedAs("");
    setEmail("");
    setWhatsapp("");
    setAddress(emptyAddress);
    setNote("");
  }

  function continueAddress() {
    const cep = address.cep.replace(/\D/g, "");
    if (
      !address.name.trim() ||
      cep.length !== 8 ||
      !address.street.trim() ||
      !address.number.trim() ||
      !address.city.trim() ||
      address.uf.trim().length !== 2
    ) {
      fail(t("check.addrErr"));
      return;
    }
    setAddress((prev) => ({ ...prev, cep, uf: prev.uf.toUpperCase() }));
    setNote("");
    setRates(null);
    setService("");
    setShipCost(null);
    setShipNote(t("ship.loading"));
    setStep("pay");
    track({
      kind: "checkout",
      email: email.trim().toLowerCase(),
      whatsapp: whatsapp.replace(/\D/g, ""),
      cart: items.map((line) => ({ id: line.id, slug: line.slug, qty: line.qty })),
    });
  }

  async function applyCoupon() {
    setBusy(true);
    setNote("");
    try {
      const quote = await post("/api/pay/quote", {
        items: payloadItems,
        coupon,
        shipping: service ? shipping : null,
      });
      if (!quote.ok) {
        setApplied("");
        fail(t("check.couponErr"));
        return;
      }
      setApplied(String(quote.code || ""));
      setTotal(Number(quote.total));
      setShipCost(service ? Number(quote.shipping) : null);
      setNote(quote.code ? t("check.couponOk") : "");
    } catch {
      fail(t("check.payOff"));
    } finally {
      setBusy(false);
    }
  }

  // Opções de envio do endereço confirmado. A mais barata já vem marcada.
  useEffect(() => {
    if (step !== "pay") return;
    let gone = false;
    quoteFrete(
      address.cep,
      address.uf,
      items.map((line) => ({ slug: line.slug, qty: line.qty })),
    )
      .then((quote) => {
        if (gone) return;
        const sorted = [...quote.rates].sort((a, b) => a.price - b.price);
        setRates(sorted);
        setService(sorted[0]?.id || "");
        setShipNote(sorted.length ? "" : t("ship.none"));
      })
      .catch(() => {
        if (!gone) setShipNote(t("ship.err"));
      });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, address.cep, address.uf, cartKey, shipTry]);

  useEffect(() => {
    if (step !== "pay" || !service) return;
    let gone = false;
    const boxId = "haru-pay-brick";

    async function mount() {
      const [config, quote] = await Promise.all([
        fetch("/api/pay/config", { headers: { Accept: "application/json" } }).then((res) => res.json()),
        post("/api/pay/quote", { items: payloadItems, coupon: applied, shipping }),
      ]);
      if (gone) return;
      if (!config.ok || !config.publicKey) {
        fail(t(config.error === "confirm_live" ? "check.payErr" : "check.payNoKey"));
        return;
      }
      if (!quote.ok) {
        fail(t("check.payErr"));
        return;
      }
      setTotal(Number(quote.total));
      setShipCost(service ? Number(quote.shipping) : null);
      await loadSdk();
      if (gone || !window.MercadoPago) return;
      const mp = new window.MercadoPago(String(config.publicKey), {
        locale: document.documentElement.lang === "en" ? "en-US" : "pt-BR",
      });
      const controller = await mp.bricks().create("payment", boxId, {
        initialization: {
          amount: quote.total,
          payer: { email: email.trim().toLowerCase() },
        },
        customization: {
          paymentMethods: {
            creditCard: "all",
            debitCard: "all",
            ticket: "all",
            bankTransfer: "all",
          },
        },
        callbacks: {
          onReady: () => {},
          // O Brick avisa erros de digitação como "non_critical" e mostra ele mesmo;
          // só falha de verdade (formulário não carrega) vira aviso nosso.
          onError: (error?: { type?: string }) => {
            console.warn("Payment Brick:", error);
            if (error?.type === "critical") fail(t("check.payErr"));
          },
          onSubmit: async ({ formData }: { formData: Record<string, unknown> }) => {
            const payment = await post("/api/pay/process", {
              items: payloadItems,
              coupon: applied,
              email: email.trim().toLowerCase(),
              whatsapp: whatsapp.replace(/\D/g, ""),
              address: { ...address, whatsapp: whatsapp.replace(/\D/g, "") },
              shipping,
              formData,
              sessionId: sessionId(),
              idempotencyKey: crypto.randomUUID(),
            });
            if (!payment.ok || payment.status === "rejected" || !payment.id) {
              const key =
                payment.error === "auth"
                  ? "check.authErr"
                  : payment.error === "shipping"
                    ? "ship.err"
                    : payment.status === "rejected"
                      ? REJECT_KEYS[String(payment.status_detail || "")] || "check.payRejected"
                      : "check.payErr";
              fail(t(key));
              throw new Error("rejected");
            }
            if (payment.status === "approved") {
              setStep("done");
              setNote(t("check.done"));
              onPaid();
              return;
            }
            brick.current?.unmount();
            brick.current = null;
            setPendingId(String(payment.id));
            setNote(t("check.payWait"));
          },
        },
      });
      if (gone) {
        controller.unmount();
        return;
      }
      brick.current = controller;
    }

    mount().catch(() => {
      if (!gone) fail(t("check.payErr"));
    });

    return () => {
      gone = true;
      brick.current?.unmount();
      brick.current = null;
    };
    // O brick remonta quando o cupom ou o envio mudam: o valor cobrado muda junto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, applied, service]);

  useEffect(() => {
    if (!pendingId || step !== "pay") return;
    let gone = false;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/pay/payments/${pendingId}`, { headers: { Accept: "application/json" } });
      const body = (await response.json().catch(() => null)) as { status?: string } | null;
      if (gone || !body) return;
      if (body.status === "approved") {
        setStep("done");
        setNote(t("check.done"));
        onPaid();
      } else if (body.status === "rejected" || body.status === "cancelled") {
        fail(t("check.payRejected"));
      }
    }, 5000);

    fetch("/api/pay/config", { headers: { Accept: "application/json" } })
      .then((res) => res.json())
      .then(async (config: { ok?: boolean; publicKey?: string }) => {
        if (gone || !config.ok || !config.publicKey || !window.MercadoPago) return;
        const mp = new window.MercadoPago(config.publicKey, {
          locale: document.documentElement.lang === "en" ? "en-US" : "pt-BR",
        });
        const controller = await mp.bricks().create("statusScreen", "haru-pay-brick", {
          initialization: { paymentId: pendingId },
          callbacks: {
            onReady: () => {},
            onError: (error?: { type?: string }) => {
              if (error?.type === "critical") fail(t("check.payErr"));
            },
          },
        });
        if (gone) controller.unmount();
        else brick.current = controller;
      })
      .catch(() => {
        if (!gone) setNote(t("check.payWait"));
      });

    return () => {
      gone = true;
      window.clearInterval(timer);
      brick.current?.unmount();
      brick.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId, step]);

  const noteBox = (
    <p
      ref={noteRef}
      className={noteErr ? "check-note check-note--err" : "check-note"}
      role={noteErr ? "alert" : "status"}
      hidden={!note}
    >
      {note}
    </p>
  );

  if (step === "done") {
    return (
      <form onSubmit={(event) => event.preventDefault()} noValidate>
        <fieldset className="check-step">
          <p className="check-step__title">{t("check.saved")}</p>
          <p className="product__block-lead">{note || t("check.done")}</p>
        </fieldset>
        <button type="button" className="cart-back" onClick={onBack}>
          {t("check.back")}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={(event) => event.preventDefault()} noValidate>
      <p className="cart-check-lead">{t("check.lead")}</p>

      {step === "contact" && signedAs && (
        <fieldset className="check-step">
          <p className="product__block-lead">{t("check.signedAs", { email: signedAs })}</p>
          <button
            type="button"
            className="product__cta"
            onClick={() => {
              setNote("");
              setStep("address");
            }}
          >
            {t("check.continue")}
          </button>
          <button type="button" className="cart-back" onClick={switchEmail} disabled={busy}>
            {t("check.otherEmail")}
          </button>
          {noteBox}
        </fieldset>
      )}

      {step === "contact" && !signedAs && (
        <fieldset className="check-step">
          <label htmlFor="checkEmail">{t("check.email")}</label>
          <input
            id="checkEmail"
            type="email"
            autoComplete="email"
            placeholder={t("check.emailPh")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="checkWhatsapp">{t("check.whatsapp")}</label>
          <input
            id="checkWhatsapp"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t("check.whatsappPh")}
            value={whatsapp}
            onChange={(event) => setWhatsapp(event.target.value)}
          />
          <button type="button" className="product__cta" onClick={continueContact} disabled={busy || linkSent}>
            {linkSent ? t("check.linkWait") : t("check.continue")}
          </button>
          {linkSent && (
            <>
              <label htmlFor="checkCode">{t("check.code")}</label>
              <input
                id="checkCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void enterWithCode();
                }}
              />
              <button type="button" className="product__cta" onClick={enterWithCode} disabled={busy}>
                {t("check.codeGo")}
              </button>
              <button
                type="button"
                className="cart-back"
                onClick={() => {
                  setLinkSent(false);
                  setCode("");
                  setNote("");
                }}
              >
                {t("check.linkChange")}
              </button>
            </>
          )}
          {noteBox}
        </fieldset>
      )}

      {step === "address" && (
        <fieldset className="check-step">
          <p className="check-step__title">{t("check.address")}</p>
          <label htmlFor="checkName">{t("check.name")}</label>
          <input id="checkName" value={address.name} placeholder={t("check.namePh")} onChange={(e) => setField("name", e.target.value)} />
          <label htmlFor="checkCep">{t("product.cep")}</label>
          <div className="ship__row">
            <input id="checkCep" inputMode="numeric" value={address.cep} placeholder={t("product.cepPh")} onChange={(e) => setField("cep", e.target.value)} />
            <button type="button" disabled={busy} onClick={lookupCep}>
              {t("check.cepGo")}
            </button>
          </div>
          <label htmlFor="checkStreet">{t("check.street")}</label>
          <input id="checkStreet" value={address.street} onChange={(e) => setField("street", e.target.value)} />
          <label htmlFor="checkNumber">{t("check.number")}</label>
          <input id="checkNumber" value={address.number} placeholder={t("check.numberPh")} onChange={(e) => setField("number", e.target.value)} />
          <label htmlFor="checkComplement">{t("check.complement")}</label>
          <input id="checkComplement" value={address.complement} placeholder={t("check.complementPh")} onChange={(e) => setField("complement", e.target.value)} />
          <label htmlFor="checkDistrict">{t("check.district")}</label>
          <input id="checkDistrict" value={address.district} onChange={(e) => setField("district", e.target.value)} />
          <label htmlFor="checkCity">{t("check.city")}</label>
          <input id="checkCity" value={address.city} onChange={(e) => setField("city", e.target.value)} />
          <label htmlFor="checkUf">{t("check.uf")}</label>
          <input id="checkUf" maxLength={2} value={address.uf} onChange={(e) => setField("uf", e.target.value)} />
          <button type="button" className="product__cta" onClick={continueAddress}>
            {t("check.continue")}
          </button>
          {noteBox}
        </fieldset>
      )}

      {step === "pay" && (
        <fieldset className="check-step">
          <p className="check-step__title">{t("check.pay")}</p>
          <p className="product__block-lead">{t("check.payHint")}</p>
          <p className="check-step__title">{t("ship.options")}</p>
          {rates && rates.length > 0 && (
            <ul className="ship__opts ship__opts--pick">
              {rates.map((rate) => (
                <li key={rate.id}>
                  <label className="ship__opt">
                    <input
                      type="radio"
                      name="checkShip"
                      value={rate.id}
                      checked={service === rate.id}
                      onChange={() => setService(rate.id)}
                    />
                    <span className="ship__svc">{rate.name}</span>
                    <span className="ship__days">{t("product.daysRange", { a: rate.min, b: rate.max })}</span>
                    <span className="ship__price">{moneyBr(rate.price)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p className="ship__note" hidden={!shipNote}>
            {shipNote}
          </p>
          {shipNote === t("ship.err") && (
            <button
              type="button"
              onClick={() => {
                setShipNote(t("ship.loading"));
                setShipTry((n) => n + 1);
              }}
            >
              {t("ship.retry")}
            </button>
          )}
          <label htmlFor="checkCoupon">{t("check.coupon")}</label>
          <div className="ship__row">
            <input id="checkCoupon" value={coupon} placeholder={t("check.couponPh")} onChange={(e) => setCoupon(e.target.value)} />
            <button type="button" disabled={busy} onClick={applyCoupon}>
              {t("check.couponGo")}
            </button>
          </div>
          {total != null && (
            <div className="check-totals">
              {shipCost != null && (
                <p>
                  <span>{t("product.ship")}</span> <span>{money(shipCost)}</span>
                </p>
              )}
              <p className="check-totals__pay">
                <span>{t("check.total")}</span> <strong>{money(total)}</strong>
              </p>
            </div>
          )}
          <div id="haru-pay-brick" />
          {noteBox}
        </fieldset>
      )}

      <button type="button" className="cart-back" onClick={onBack}>
        {t("check.back")}
      </button>
    </form>
  );
}
