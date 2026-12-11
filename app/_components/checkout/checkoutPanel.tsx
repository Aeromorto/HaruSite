"use client";

import { useEffect, useRef, useState } from "react";
import type { CartLine } from "../cart/cartContext";
import { useI18n, money } from "@/app/_lib/i18n";
import { sessionId, track } from "@/app/_lib/trackClient";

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
  const { t } = useI18n();
  const [step, setStep] = useState<"contact" | "address" | "pay" | "done">("contact");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState<AddressForm>(emptyAddress);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState("");
  const brick = useRef<{ unmount: () => void } | null>(null);

  const payloadItems = items.map((line) => ({ id: line.id, qty: line.qty }));

  function setField(key: keyof AddressForm, value: string) {
    setAddress((prev) => ({ ...prev, [key]: value }));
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
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = (await response.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        setNote(t("product.cepMiss"));
        return;
      }
      setAddress((prev) => ({
        ...prev,
        cep,
        street: data.logradouro || prev.street,
        district: data.bairro || prev.district,
        city: data.localidade || prev.city,
        uf: data.uf || prev.uf,
      }));
    } catch {
      setNote(t("product.cepNet"));
    } finally {
      setBusy(false);
    }
  }

  function continueContact() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setNote(t("check.emailErr"));
      return;
    }
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      setNote(t("check.whatsapp"));
      return;
    }
    setNote("");
    setAddress((prev) => ({ ...prev, whatsapp: digits }));
    setStep("address");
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
      setNote(t("check.addrErr"));
      return;
    }
    setAddress((prev) => ({ ...prev, cep, uf: prev.uf.toUpperCase() }));
    setNote("");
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
      const quote = await post("/api/pay/quote", { items: payloadItems, coupon });
      if (!quote.ok) {
        setApplied("");
        setNote(t("check.couponErr"));
        return;
      }
      setApplied(String(quote.code || ""));
      setTotal(Number(quote.total));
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
        post("/api/pay/quote", { items: payloadItems, coupon: applied }),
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
      setTotal(Number(quote.total));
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
          onError: () => setNote(t("check.payErr")),
          onSubmit: async ({ formData }: { formData: Record<string, unknown> }) => {
            const payment = await post("/api/pay/process", {
              items: payloadItems,
              coupon: applied,
              email: email.trim().toLowerCase(),
              whatsapp: whatsapp.replace(/\D/g, ""),
              address: { ...address, whatsapp: whatsapp.replace(/\D/g, "") },
              formData,
              sessionId: sessionId(),
              idempotencyKey: crypto.randomUUID(),
            });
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
  }, [step, applied]);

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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId, step]);

  if (step === "done") {
    return (
      <div className="flex flex-col gap-4">
        <p className="font-light">{note || t("check.done")}</p>
        <button type="button" className="btn btn-outline" onClick={onBack}>
          {t("check.back")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="font-light">{t("check.lead")}</p>
      {note && <p className="text-xs">{note}</p>}

      {step === "contact" && (
        <>
          <label className="flex flex-col gap-1">
            {t("check.email")}
            <input
              className="input input-bordered bg-white"
              type="email"
              autoComplete="email"
              placeholder={t("check.emailPh")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t("check.whatsapp")}
            <input
              className="input input-bordered bg-white"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("check.whatsappPh")}
              value={whatsapp}
              onChange={(event) => setWhatsapp(event.target.value)}
            />
          </label>
          <button type="button" className="btn bg-olive-deep text-white" onClick={continueContact}>
            {t("check.continue")}
          </button>
        </>
      )}

      {step === "address" && (
        <>
          <label className="flex flex-col gap-1">
            {t("check.name")}
            <input className="input input-bordered bg-white" value={address.name} onChange={(e) => setField("name", e.target.value)} />
          </label>
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1">
              {t("product.cep")}
              <input className="input input-bordered bg-white" inputMode="numeric" value={address.cep} onChange={(e) => setField("cep", e.target.value)} />
            </label>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={lookupCep}>
              {t("check.cepGo")}
            </button>
          </div>
          <label className="flex flex-col gap-1">
            {t("check.street")}
            <input className="input input-bordered bg-white" value={address.street} onChange={(e) => setField("street", e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              {t("check.number")}
              <input className="input input-bordered bg-white" value={address.number} onChange={(e) => setField("number", e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              {t("check.complement")}
              <input className="input input-bordered bg-white" value={address.complement} onChange={(e) => setField("complement", e.target.value)} />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            {t("check.district")}
            <input className="input input-bordered bg-white" value={address.district} onChange={(e) => setField("district", e.target.value)} />
          </label>
          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <label className="flex flex-col gap-1">
              {t("check.city")}
              <input className="input input-bordered bg-white" value={address.city} onChange={(e) => setField("city", e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              {t("check.uf")}
              <input className="input input-bordered bg-white" maxLength={2} value={address.uf} onChange={(e) => setField("uf", e.target.value)} />
            </label>
          </div>
          <button type="button" className="btn bg-olive-deep text-white" onClick={continueAddress}>
            {t("check.pay")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setStep("contact")}>
            {t("check.back")}
          </button>
        </>
      )}

      {step === "pay" && (
        <>
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1">
              {t("check.coupon")}
              <input className="input input-bordered bg-white" value={coupon} placeholder={t("check.couponPh")} onChange={(e) => setCoupon(e.target.value)} />
            </label>
            <button type="button" className="btn btn-outline w-auto" disabled={busy} onClick={applyCoupon}>
              {t("check.couponGo")}
            </button>
          </div>
          {total != null && (
            <p className="flex justify-between">
              <span>{t("check.total")}</span>
              <span>{money(total)}</span>
            </p>
          )}
          <p className="text-xs font-light">{t("check.payHint")}</p>
          <div id="haru-pay-brick" />
          <button type="button" className="btn btn-ghost" onClick={() => setStep("address")}>
            {t("check.back")}
          </button>
        </>
      )}
    </div>
  );
}
