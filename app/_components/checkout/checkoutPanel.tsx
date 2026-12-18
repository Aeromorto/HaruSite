"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCart, type CartLine } from "../cart/cartContext";
import type { AccountProfile } from "@/app/_lib/accountTypes";
import { useI18n, money } from "@/app/_lib/i18n";
import { sessionId, track } from "@/app/_lib/trackClient";
import { quoteFrete, type FreteRate } from "@/app/_lib/frete";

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

function profileFields(profile: AccountProfile): {
  email: string;
  whatsapp: string;
  address: AddressForm;
} {
  const phone = String(profile.whatsapp || "").replace(/\D/g, "").slice(0, 15);
  const addr = profile.address;
  return {
    email: profile.email,
    whatsapp: phone,
    address: {
      name: addr.name || profile.name || "",
      cep: addr.cep || "",
      street: addr.street || "",
      number: addr.number || "",
      complement: addr.complement || "",
      district: addr.district || "",
      city: addr.city || "",
      uf: addr.uf || "",
      whatsapp: phone || String(addr.whatsapp || "").replace(/\D/g, "").slice(0, 15),
    },
  };
}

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

interface QuoteSummary {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  shippingName: string;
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

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = ((await response.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return { ...data, _status: response.status };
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
  const { account, refreshAccount } = useCart();
  const initial = account ? profileFields(account) : null;
  const [step, setStep] = useState<"contact" | "address" | "pay" | "done">("contact");
  const [email, setEmail] = useState(initial?.email || "");
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp || "");
  const [address, setAddress] = useState<AddressForm>(initial?.address || emptyAddress);
  const [linkSent, setLinkSent] = useState(false);
  const [saveData, setSaveData] = useState(true);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [summary, setSummary] = useState<QuoteSummary | null>(null);
  const [rates, setRates] = useState<FreteRate[]>([]);
  const [shippingId, setShippingId] = useState("");
  const [shippingLive, setShippingLive] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState("");
  const brick = useRef<{ unmount: () => void } | null>(null);
  const quoteSeq = useRef(0);
  const saveDataRef = useRef(saveData);

  const payloadItems = items.map((line) => ({ id: line.id, qty: line.qty }));
  const shippingItems = items.map((line) => ({ slug: line.slug, qty: line.qty }));

  function setField(key: keyof AddressForm, value: string) {
    setAddress((prev) => ({ ...prev, [key]: value }));
  }

  function shippingFor(cep: string, uf: string) {
    if (!shippingId) return undefined;
    return { cep, uf, serviceId: shippingId };
  }

  async function loadRates(cep: string, uf: string): Promise<FreteRate[]> {
    const seq = quoteSeq.current + 1;
    quoteSeq.current = seq;
    setQuoting(true);
    setQuoteError("");
    setRates([]);
    setShippingId("");
    try {
      const quote = await quoteFrete(cep, uf, shippingItems);
      if (quoteSeq.current !== seq) return [];
      setRates(quote.rates);
      setShippingLive(quote.live);
      setShippingId(quote.rates[0]?.id || "");
      if (quote.rates.length === 0) setQuoteError("ship.none");
      return quote.rates;
    } catch {
      if (quoteSeq.current === seq) setQuoteError("ship.err");
      return [];
    } finally {
      if (quoteSeq.current === seq) setQuoting(false);
    }
  }

  function changeCep(value: string) {
    setField("cep", value);
    setRates([]);
    setShippingId("");
    setQuoteError("");
  }

  async function lookupCep() {
    const cep = address.cep.replace(/\D/g, "");
    if (cep.length !== 8) {
      setNote(t("product.cepErr"));
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const response = await fetch(`/api/postal/${cep}`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        street?: string;
        district?: string;
        city?: string;
        state?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setNote(t(response.status === 404 ? "product.cepMiss" : "product.cepNet"));
        return;
      }
      const uf = String(data.state || "").toUpperCase();
      setAddress((prev) => ({
        ...prev,
        cep,
        street: data.street || prev.street,
        district: data.district || prev.district,
        city: data.city || prev.city,
        uf: data.state || prev.uf,
      }));
      if (uf.length === 2) await loadRates(cep, uf);
    } catch {
      setNote(t("product.cepNet"));
    } finally {
      setBusy(false);
    }
  }

  async function continueContact() {
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      setNote(t("check.whatsapp"));
      return;
    }
    if (account) {
      const accountEmail = account.email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(accountEmail)) {
        setNote(t("check.emailErr"));
        return;
      }
      setEmail(accountEmail);
      setAddress((prev) => ({ ...prev, whatsapp: digits }));
      setNote("");
      setStep("address");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setNote(t("check.emailErr"));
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
        if (result.error === "email") setNote(t("check.emailErr"));
        else if (result.error === "whatsapp") setNote(t("check.whatsapp"));
        else setNote(t("check.linkErr"));
        return;
      }
      setLinkSent(true);
    } catch {
      setNote(t("check.linkErr"));
    } finally {
      setBusy(false);
    }
  }

  // Conta carregada depois (login por link em outra aba): preenche o checkout.
  useEffect(() => {
    if (!account) return;
    const next = profileFields(account);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail(next.email);
    setWhatsapp(next.whatsapp);
    setAddress(next.address);
  }, [account]);

  const checkSession = useCallback(async () => {
    const profile = await refreshAccount();
    if (!profile) return null;
    const next = profileFields(profile);
    setEmail(next.email);
    setWhatsapp(next.whatsapp);
    setAddress(next.address);
    setLinkSent(false);
    setNote("");
    setStep("address");
    return profile;
  }, [refreshAccount]);

  useEffect(() => {
    if (!linkSent || account) return;
    let cancelled = false;
    let checking = false;
    const run = async () => {
      if (cancelled || checking) return;
      checking = true;
      try {
        await checkSession();
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(() => void run(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [linkSent, account, checkSession]);

  async function continueAddress() {
    const cep = address.cep.replace(/\D/g, "");
    const uf = address.uf.trim().toUpperCase();
    if (
      !address.name.trim() ||
      cep.length !== 8 ||
      !address.street.trim() ||
      !address.number.trim() ||
      !address.city.trim() ||
      uf.length !== 2
    ) {
      setNote(t("check.addrErr"));
      return;
    }
    setAddress((prev) => ({ ...prev, cep, uf }));
    setNote("");
    if (!shippingId || rates.length === 0) {
      const next = await loadRates(cep, uf);
      if (next.length === 0) return;
      setNote("");
      return;
    }
    setStep("pay");
    track({
      kind: "checkout",
      email: email.trim().toLowerCase(),
      whatsapp: whatsapp.replace(/\D/g, ""),
      cart: items.map((line) => ({ id: line.id, slug: line.slug, qty: line.qty })),
    });
  }

  function applySummary(quote: Record<string, unknown>) {
    const next: QuoteSummary = {
      subtotal: Number(quote.subtotal || 0),
      discount: Number(quote.discount || 0),
      shipping: Number(quote.shipping || 0),
      total: Number(quote.total || 0),
      shippingName: String(quote.shippingName || ""),
    };
    setSummary(next);
    setTotal(next.total);
  }

  async function applyCoupon() {
    setBusy(true);
    setNote("");
    try {
      const quote = await post("/api/pay/quote", {
        items: payloadItems,
        coupon,
        shipping: shippingFor(address.cep.replace(/\D/g, ""), address.uf),
      });
      if (!quote.ok) {
        setApplied("");
        setNote(t("check.couponErr"));
        return;
      }
      setApplied(String(quote.code || ""));
      applySummary(quote);
      setNote(quote.code ? t("check.couponOk") : "");
    } catch {
      setNote(t("check.payOff"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (step !== "pay") return;
    let gone = false;
    const boxId = "haru-pay-brick";

    async function mount() {
      const [config, quote] = await Promise.all([
        fetch("/api/pay/config", { headers: { Accept: "application/json" } }).then((res) => res.json()),
        post("/api/pay/quote", {
          items: payloadItems,
          coupon: applied,
          shipping: shippingFor(address.cep.replace(/\D/g, ""), address.uf),
        }),
      ]);
      if (gone) return;
      if (!config.ok || !config.publicKey) {
        setNote(t(config.error === "confirm_live" ? "check.payErr" : "check.payNoKey"));
        return;
      }
      if (!quote.ok) {
        setNote(t("check.payErr"));
        return;
      }
      applySummary(quote);
      await loadSdk();
      if (gone || !window.MercadoPago) return;
      const payerEmail = (account?.email || email).trim().toLowerCase();
      const mp = new window.MercadoPago(String(config.publicKey), {
        locale: document.documentElement.lang === "en" ? "en-US" : "pt-BR",
      });
      const controller = await mp.bricks().create("payment", boxId, {
        initialization: {
          amount: quote.total,
          payer: { email: payerEmail },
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
          onError: () => setNote(t("check.payErr")),
          onSubmit: async ({ formData }: { formData: Record<string, unknown> }) => {
            const digits = whatsapp.replace(/\D/g, "");
            const orderAddress = { ...address, whatsapp: digits };
            if (saveDataRef.current) {
              try {
                await fetch("/api/account", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: orderAddress.name,
                    whatsapp: digits,
                    address: orderAddress,
                  }),
                });
              } catch {
                /* salvar o perfil é opcional: o pagamento continua */
              }
            }
            const payment = await post("/api/pay/process", {
              items: payloadItems,
              coupon: applied,
              whatsapp: digits,
              address: orderAddress,
              shipping: { serviceId: shippingId },
              formData,
              sessionId: sessionId(),
              idempotencyKey: crypto.randomUUID(),
            });
            if (payment._status === 401 || payment.error === "auth") {
              setNote(t("check.authErr"));
              setLinkSent(false);
              setStep("contact");
              throw new Error("auth");
            }
            if (!payment.ok || payment.status === "rejected" || !payment.id) {
              setNote(t(payment.status === "rejected" ? "check.payRejected" : "check.payErr"));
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
      if (!gone) setNote(t("check.payErr"));
    });

    return () => {
      gone = true;
      brick.current?.unmount();
      brick.current = null;
    };
    // O brick remonta quando o cupom aplicado muda. O endereço já foi confirmado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, applied, shippingId]);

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
        setNote(t("check.payRejected"));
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
          callbacks: { onReady: () => {}, onError: () => setNote(t("check.payErr")) },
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

  if (step === "done") {
    return (
      <form onSubmit={(event) => event.preventDefault()} noValidate className="flex flex-col gap-4 py-6">
        <fieldset className="flex flex-col gap-2">
          <p className="font-[Cormorant_Garamond_Variable] text-2xl font-medium text-olive-deep">
            {t("check.saved")}
          </p>
          <p className="text-sm font-light text-muted leading-relaxed">
            {note || t("check.done")}
          </p>
        </fieldset>
        <button
          type="button"
          className="btn btn-outline border-olive-deep text-olive-deep font-light uppercase tracking-widest text-xs w-full mt-2"
          onClick={onBack}
        >
          {t("check.back")}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={(event) => event.preventDefault()} noValidate className="flex flex-col gap-4 text-sm">
      <p className="text-xs font-light text-muted">{t("check.lead")}</p>
      {note && (
        <p className="text-xs text-error bg-error/10 border border-error/20 rounded px-3 py-2">
          {note}
        </p>
      )}

      {step === "contact" &&
        (linkSent && !account ? (
          <fieldset className="flex flex-col gap-3">
            <p className="font-[Cormorant_Garamond_Variable] text-xl font-medium text-olive-deep">
              {t("check.linkTitle")}
            </p>
            <p className="text-sm font-light leading-relaxed text-text">
              {t("check.linkSent", { email: email.trim().toLowerCase() })}
            </p>
            <p className="text-xs uppercase tracking-widest text-muted">
              {t("check.linkWait")}
            </p>
            <button
              type="button"
              className="btn bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
              onClick={() => void checkSession()}
            >
              {t("check.linkCheck")}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm text-xs uppercase tracking-widest font-light text-muted"
              onClick={() => {
                setLinkSent(false);
                setNote("");
              }}
            >
              {t("check.linkChange")}
            </button>
          </fieldset>
        ) : (
          <fieldset className="flex flex-col gap-3">
            <div className="form-control">
              <label htmlFor="checkEmail" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.email")}
              </label>
              <input
                id="checkEmail"
                type="email"
                autoComplete="email"
                placeholder={t("check.emailPh")}
                value={email}
                readOnly={Boolean(account)}
                onChange={(event) => setEmail(event.target.value)}
                className={`input input-bordered bg-transparent text-sm w-full${account ? " opacity-70" : ""}`}
              />
            </div>
            <div className="form-control">
              <label htmlFor="checkWhatsapp" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.whatsapp")}
              </label>
              <input
                id="checkWhatsapp"
                inputMode="tel"
                autoComplete="tel"
                placeholder={t("check.whatsappPh")}
                value={whatsapp}
                onChange={(event) => setWhatsapp(event.target.value)}
                className="input input-bordered bg-transparent text-sm w-full"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              className="btn bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
              onClick={() => void continueContact()}
            >
              {t("check.continue")}
            </button>
          </fieldset>
        ))}

      {step === "address" && (
        <fieldset className="flex flex-col gap-3">
          <p className="font-[Cormorant_Garamond_Variable] text-xl font-medium text-olive-deep">
            {t("check.address")}
          </p>
          <div className="form-control">
            <label htmlFor="checkName" className="label text-xs uppercase tracking-widest text-muted">
              {t("check.name")}
            </label>
            <input
              id="checkName"
              value={address.name}
              placeholder={t("check.namePh")}
              onChange={(e) => setField("name", e.target.value)}
              className="input input-bordered bg-transparent text-sm w-full"
            />
          </div>
          <div className="form-control">
            <label htmlFor="checkCep" className="label text-xs uppercase tracking-widest text-muted">
              {t("product.cep")}
            </label>
            <div className="flex gap-2">
              <input
                id="checkCep"
                inputMode="numeric"
                value={address.cep}
                placeholder={t("product.cepPh")}
                onChange={(e) => changeCep(e.target.value)}
                className="input input-bordered bg-transparent text-sm flex-1"
              />
              <button
                type="button"
                disabled={busy}
                onClick={lookupCep}
                className="btn btn-outline border-olive-deep text-olive-deep text-xs uppercase tracking-widest font-light"
              >
                {t("product.cepGo")}
              </button>
            </div>
          </div>
          <div className="form-control">
            <label htmlFor="checkStreet" className="label text-xs uppercase tracking-widest text-muted">
              {t("check.street")}
            </label>
            <input
              id="checkStreet"
              value={address.street}
              onChange={(e) => setField("street", e.target.value)}
              className="input input-bordered bg-transparent text-sm w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-control">
              <label htmlFor="checkNumber" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.number")}
              </label>
              <input
                id="checkNumber"
                value={address.number}
                placeholder={t("check.numberPh")}
                onChange={(e) => setField("number", e.target.value)}
                className="input input-bordered bg-transparent text-sm w-full"
              />
            </div>
            <div className="form-control">
              <label htmlFor="checkComplement" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.complement")}
              </label>
              <input
                id="checkComplement"
                value={address.complement}
                placeholder={t("check.complementPh")}
                onChange={(e) => setField("complement", e.target.value)}
                className="input input-bordered bg-transparent text-sm w-full"
              />
            </div>
          </div>
          <div className="form-control">
            <label htmlFor="checkDistrict" className="label text-xs uppercase tracking-widest text-muted">
              {t("check.district")}
            </label>
            <input
              id="checkDistrict"
              value={address.district}
              onChange={(e) => setField("district", e.target.value)}
              className="input input-bordered bg-transparent text-sm w-full"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="form-control col-span-2">
              <label htmlFor="checkCity" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.city")}
              </label>
              <input
                id="checkCity"
                value={address.city}
                onChange={(e) => setField("city", e.target.value)}
                className="input input-bordered bg-transparent text-sm w-full"
              />
            </div>
            <div className="form-control">
              <label htmlFor="checkUf" className="label text-xs uppercase tracking-widest text-muted">
                {t("check.uf")}
              </label>
              <input
                id="checkUf"
                maxLength={2}
                value={address.uf}
                onChange={(e) => {
                  setField("uf", e.target.value);
                  setRates([]);
                  setShippingId("");
                  setQuoteError("");
                }}
                className="input input-bordered bg-transparent text-sm w-full uppercase"
              />
            </div>
          </div>
          {(quoting || quoteError || rates.length > 0) && (
            <div className="flex flex-col gap-2 border-t border-black/10 pt-3">
              <p className="text-xs uppercase tracking-widest text-muted">
                {t("ship.options")}
              </p>
              {quoting && (
                <p className="text-sm font-light text-muted">{t("ship.loading")}</p>
              )}
              {!quoting && quoteError && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-light text-muted">{t(quoteError)}</p>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs text-xs uppercase tracking-widest"
                    onClick={() =>
                      loadRates(address.cep.replace(/\D/g, ""), address.uf.toUpperCase())
                    }
                  >
                    {t("ship.retry")}
                  </button>
                </div>
              )}
              {!quoting && rates.length > 0 && (
                <>
                  <div className="flex flex-col gap-1">
                    {rates.map((rate) => (
                      <label
                        key={rate.id}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded border border-black/10 px-3 py-2"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="checkShipping"
                            value={rate.id}
                            checked={shippingId === rate.id}
                            onChange={() => setShippingId(rate.id)}
                            className="radio radio-xs"
                          />
                          <span>{rate.name}</span>
                        </span>
                        <span className="text-right font-light text-muted">
                          <span className="block">
                            {t("product.daysRange", { a: rate.min, b: rate.max })}
                          </span>
                          <span className="block text-text">{money(rate.price)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs font-light text-muted">
                    {t(shippingLive ? "ship.note" : "product.shipNote")}
                  </p>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            className="btn bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
            onClick={continueAddress}
          >
            {t("check.continue")}
          </button>
        </fieldset>
      )}

      {step === "pay" && (
        <fieldset className="flex flex-col gap-3">
          <p className="font-[Cormorant_Garamond_Variable] text-xl font-medium text-olive-deep">
            {t("check.pay")}
          </p>
          <p className="text-xs font-light text-muted leading-relaxed">{t("check.payHint")}</p>
          <div className="form-control">
            <label htmlFor="checkCoupon" className="label text-xs uppercase tracking-widest text-muted">
              {t("check.coupon")}
            </label>
            <div className="flex gap-2">
              <input
                id="checkCoupon"
                value={coupon}
                placeholder={t("check.couponPh")}
                onChange={(e) => setCoupon(e.target.value)}
                className="input input-bordered bg-transparent text-sm flex-1"
              />
              <button
                type="button"
                disabled={busy}
                onClick={applyCoupon}
                className="btn btn-outline border-olive-deep text-olive-deep text-xs uppercase tracking-widest font-light"
              >
                {t("check.couponGo")}
              </button>
            </div>
          </div>
          {summary && (
            <div className="border-y border-black/10 py-3 my-1 flex flex-col gap-1 text-sm">
              <p className="flex justify-between items-center">
                <span className="font-light">{t("cart.subtotal")}</span>
                <span>{money(summary.subtotal)}</span>
              </p>
              {summary.discount > 0 && (
                <p className="flex justify-between items-center">
                  <span className="font-light">{t("check.discount")}</span>
                  <span>-{money(summary.discount)}</span>
                </p>
              )}
              <p className="flex justify-between items-center">
                <span className="font-light">
                  {t("product.ship")}
                  {summary.shippingName ? ` · ${summary.shippingName}` : ""}
                </span>
                <span>{money(summary.shipping)}</span>
              </p>
              <p className="flex justify-between items-center">
                <span className="font-light">{t("check.total")}</span>
                <strong className="font-semibold text-olive-deep">
                  {money(total ?? summary.total)}
                </strong>
              </p>
            </div>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-xs font-light leading-relaxed text-muted">
            <input
              type="checkbox"
              checked={saveData}
              onChange={(event) => {
                saveDataRef.current = event.target.checked;
                setSaveData(event.target.checked);
              }}
              className="checkbox checkbox-sm mt-0.5"
            />
            <span>{t("check.saveData")}</span>
          </label>
          <div id="haru-pay-brick" />
        </fieldset>
      )}

      <button
        type="button"
        className="btn btn-ghost btn-sm text-xs uppercase tracking-widest font-light text-muted self-start"
        onClick={onBack}
      >
        {t("check.back")}
      </button>
    </form>
  );
}
