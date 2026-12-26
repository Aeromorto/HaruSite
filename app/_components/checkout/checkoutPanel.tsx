"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCart, type CartLine } from "../cart/cartContext";
import type { AccountProfile } from "@/app/_lib/accountTypes";
import { useI18n, money } from "@/app/_lib/i18n";
import { track } from "@/app/_lib/trackClient";
import { quoteFrete, type FreteRate } from "@/app/_lib/frete";

const INPUT_CLASS =
  "input input-bordered h-[2.55rem] min-h-[2.55rem] min-w-0 rounded-none border border-olive-deep bg-ivory text-[16px] text-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-olive-deep";
const LABEL_CLASS =
  "label w-full px-0 pt-[0.4rem] pb-[0.25rem] text-[0.72rem] uppercase tracking-[0.14em] text-olive";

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

async function post(
  path: string,
  body: unknown,
  timeoutMs = 30_000,
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = ((await response.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    return { ...data, _status: response.status };
  } finally {
    clearTimeout(timer);
  }
}

const PAID_STATUSES = new Set(["approved", "authorized"]);
const FAILED_STATUSES = new Set(["rejected", "cancelled", "refunded", "charged_back"]);
const POLL_INITIAL_MS = 5000;
const POLL_MAX_MS = 30000;
const POLL_MAX_AGE_MS = 15 * 60_000;

function paymentErrorKey(error: unknown) {
  switch (String(error || "")) {
    case "shipping":
      return "ship.err";
    case "rate":
      return "check.payRate";
    case "address":
      return "check.addrErr";
    case "coupon":
      return "check.couponErr";
    case "missing_credentials":
      return "check.payNoKey";
    default:
      return "check.payErr";
  }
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
  const [code, setCode] = useState("");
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
  const [shipTry, setShipTry] = useState(0);
  const [note, setNoteText] = useState("");
  const [noteErr, setNoteErr] = useState(false);
  const noteRef = useRef<HTMLParagraphElement>(null);
  // Aviso comum (cinza) ou erro (vermelho, lido pelo leitor de tela).
  const setNote = useCallback((text: string) => {
    setNoteText(text);
    setNoteErr(false);
  }, []);
  const fail = useCallback((text: string) => {
    setNoteText(text);
    setNoteErr(true);
  }, []);
  useEffect(() => {
    if (noteErr && note) noteRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [note, noteErr]);
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState("");
  const brick = useRef<{ unmount: () => void } | null>(null);
  const quoteSeq = useRef(0);
  const saveDataRef = useRef(saveData);
  const payKey = useRef("");
  const payKeyScope = useRef("");

  const payloadItems = items.map((line) => ({ id: line.id, qty: line.qty }));
  const shippingItems = items.map((line) => ({ slug: line.slug, qty: line.qty }));
  const cartKey = items.map((line) => `${line.slug}:${line.qty}`).join("|");

  const applyProfile = useCallback((profile: AccountProfile) => {
    const next = profileFields(profile);
    setEmail(next.email);
    setWhatsapp(next.whatsapp);
    setAddress(next.address);
  }, []);

  function setField(key: keyof AddressForm, value: string) {
    setAddress((prev) => ({ ...prev, [key]: value }));
  }

  function shippingFor(cep: string, uf: string) {
    if (!shippingId) return undefined;
    return { cep, uf, serviceId: shippingId };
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
      fail(t("product.cepErr"));
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const response = await fetch(`/api/postal/${cep}`, { headers: { Accept: "application/json" } });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        street?: string;
        district?: string;
        city?: string;
        state?: string;
      } | null;
      if (response.status === 404) {
        fail(t("product.cepMiss"));
        return;
      }
      if (!response.ok || !data?.ok) {
        fail(t("product.cepNet"));
        return;
      }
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
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      fail(t("check.whatsappErr"));
      return;
    }
    if (account) {
      const accountEmail = account.email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(accountEmail)) {
        fail(t("check.emailErr"));
        return;
      }
      setEmail(accountEmail);
      setAddress((prev) => ({ ...prev, whatsapp: digits }));
      setNote("");
      setStep("address");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      fail(t("check.emailErr"));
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
      setCode("");
      setLinkSent(true);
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
    setNote("");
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
      const profile = await refreshAccount();
      setLinkSent(false);
      setCode("");
      setNote("");
      if (profile) applyProfile(profile);
      setStep("address");
    } catch {
      fail(t("check.linkErr"));
    } finally {
      setBusy(false);
    }
  }

  // Conta carregada depois (login por link em outra aba): preenche o checkout.
  useEffect(() => {
    if (!account) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    applyProfile(account);
  }, [account, applyProfile]);

  const checkSession = useCallback(async () => {
    const typed = email.trim().toLowerCase();
    if (!typed) return null;
    try {
      const response = await fetch("/api/account", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) return null;
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; profile?: { email?: string } }
        | null;
      if (!body?.ok) return null;
      // Só vale a sessão do e-mail digitado: outra conta aberta neste navegador não passa.
      if ((body.profile?.email || "").trim().toLowerCase() !== typed) return null;
    } catch {
      return null;
    }
    const profile = await refreshAccount();
    if (!profile) return null;
    if (profile.email.trim().toLowerCase() !== typed) return null;
    applyProfile(profile);
    setLinkSent(false);
    setCode("");
    setNote("");
    setStep("address");
    return profile;
  }, [email, refreshAccount, applyProfile, setNote]);

  useEffect(() => {
    if (!linkSent) return;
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
  }, [linkSent, checkSession]);

  async function switchEmail() {
    setBusy(true);
    try {
      await post("/api/auth/logout", {});
    } catch {
      /* a sessão expira sozinha */
    }
    await refreshAccount();
    setBusy(false);
    setEmail("");
    setWhatsapp("");
    setAddress(emptyAddress);
    setLinkSent(false);
    setCode("");
    setRates([]);
    setShippingId("");
    setQuoteError("");
    setSummary(null);
    setTotal(null);
    setApplied("");
    setNote("");
    setStep("contact");
  }

  function continueAddress() {
    const cep = address.cep.replace(/\D/g, "");
    const uf = address.uf.trim().toUpperCase();
    if (
      address.name.trim().length < 2 ||
      cep.length !== 8 ||
      address.street.trim().length < 2 ||
      !address.number.trim() ||
      address.district.trim().length < 2 ||
      address.city.trim().length < 2 ||
      uf.length !== 2
    ) {
      fail(t("check.addrErr"));
      return;
    }
    setAddress((prev) => ({ ...prev, cep, uf }));
    setNote("");
    setRates([]);
    setShippingId("");
    setQuoteError("");
    setQuoting(true);
    setSummary(null);
    setTotal(null);
    setStep("pay");
    track({
      kind: "checkout",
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
        fail(t("check.couponErr"));
        return;
      }
      setApplied(String(quote.code || ""));
      applySummary(quote);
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
    const seq = quoteSeq.current + 1;
    quoteSeq.current = seq;
    quoteFrete(address.cep, address.uf.trim().toUpperCase(), shippingItems)
      .then((quote) => {
        if (gone || quoteSeq.current !== seq) return;
        const sorted = [...quote.rates].sort((a, b) => a.price - b.price);
        setRates(sorted);
        setShippingLive(quote.live);
        setShippingId(sorted[0]?.id || "");
        if (sorted.length === 0) setQuoteError("ship.none");
      })
      .catch(() => {
        if (!gone && quoteSeq.current === seq) setQuoteError("ship.err");
      })
      .finally(() => {
        if (!gone && quoteSeq.current === seq) setQuoting(false);
      });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, address.cep, address.uf, cartKey, shipTry]);

  useEffect(() => {
    if (step !== "pay" || !shippingId) return;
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
        fail(t(config.error === "confirm_live" ? "check.payErr" : "check.payNoKey"));
        return;
      }
      if (!quote.ok) {
        fail(t("check.payErr"));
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
          // O Brick avisa erros de digitação como "non_critical" e mostra ele mesmo;
          // só falha de verdade (formulário não carrega) vira aviso nosso.
          onError: (error?: { type?: string }) => {
            console.warn("Payment Brick:", error);
            if (error?.type === "critical") fail(t("check.payErr"));
          },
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
            const payerEmail = (account?.email || email).trim().toLowerCase();
            const scope = JSON.stringify([
              payerEmail,
              orderAddress,
              payloadItems,
              applied,
              shippingId,
            ]);
            if (!payKey.current || payKeyScope.current !== scope) {
              payKey.current = crypto.randomUUID();
              payKeyScope.current = scope;
            }
            let payment: Record<string, unknown>;
            try {
              payment = await post(
                "/api/pay/process",
                {
                  items: payloadItems,
                  coupon: applied,
                  whatsapp: digits,
                  address: orderAddress,
                  shipping: {
                    cep: address.cep.replace(/\D/g, ""),
                    uf: address.uf.trim().toUpperCase(),
                    serviceId: shippingId,
                  },
                  formData,
                  idempotencyKey: payKey.current,
                },
                60_000,
              );
            } catch {
              fail(t("check.payOff"));
              throw new Error("network");
            }
            const httpStatus = Number(payment._status) || 0;
            // Em erro definitivo ou resposta com pagamento, a próxima tentativa
            // é outro checkout. Em rede/5xx/429 mantém a chave para replay seguro.
            if (httpStatus > 0 && httpStatus < 500 && httpStatus !== 429) {
              payKey.current = "";
              payKeyScope.current = "";
            }
            if (httpStatus === 401 || payment.error === "auth") {
              await refreshAccount();
              fail(t("check.authErr"));
              setLinkSent(false);
              setStep("contact");
              throw new Error("auth");
            }
            const paymentStatus = String(payment.status || "");
            const statusDetail = String(payment.status_detail || "");
            if (!payment.ok) {
              fail(t(paymentErrorKey(payment.error)));
              throw new Error("rejected");
            }
            if (!payment.id) {
              fail(t("check.payErr"));
              throw new Error("rejected");
            }
            if (FAILED_STATUSES.has(paymentStatus)) {
              const key =
                paymentStatus === "rejected"
                  ? REJECT_KEYS[statusDetail] || "check.payRejected"
                  : "check.payFailed";
              fail(t(key));
              throw new Error("rejected");
            }
            if (PAID_STATUSES.has(paymentStatus)) {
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
  }, [step, applied, shippingId]);

  useEffect(() => {
    if (!pendingId || step !== "pay") return;
    let gone = false;
    let timer: number | undefined;
    let delay = POLL_INITIAL_MS;
    const started = Date.now();

    const schedule = () => {
      if (gone || Date.now() - started > POLL_MAX_AGE_MS) return;
      timer = window.setTimeout(() => void poll(), delay);
    };

    async function poll() {
      if (gone) return;
      let response: Response;
      try {
        response = await fetch(`/api/pay/payments/${pendingId}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
      } catch {
        delay = Math.min(POLL_MAX_MS, Math.max(POLL_INITIAL_MS, delay * 2));
        schedule();
        return;
      }
      if (gone) return;
      const body = (await response.json().catch(() => null)) as {
        status?: string;
        status_detail?: string;
        retryAfter?: number;
      } | null;
      if (gone) return;
      const status = String(body?.status || "");
      if (response.ok && PAID_STATUSES.has(status)) {
        setStep("done");
        setNote(t("check.done"));
        onPaid();
        return;
      }
      if (response.ok && FAILED_STATUSES.has(status)) {
        const key =
          status === "rejected"
            ? REJECT_KEYS[String(body?.status_detail || "")] || "check.payRejected"
            : "check.payFailed";
        fail(t(key));
        return;
      }
      if (response.status === 401 || response.status === 403) return;
      if (response.status === 429) {
        const retry =
          Number(body?.retryAfter) || Number(response.headers.get("retry-after")) || 60;
        delay = Math.min(60_000, Math.max(POLL_INITIAL_MS, retry * 1000, delay * 2));
      } else if (!response.ok) {
        delay = Math.min(POLL_MAX_MS, Math.max(POLL_INITIAL_MS, Math.round(delay * 1.5)));
      } else {
        delay = Math.min(POLL_MAX_MS, Math.round(delay * 1.5));
      }
      schedule();
    }

    schedule();

    fetch("/api/pay/config", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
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
      if (timer !== undefined) window.clearTimeout(timer);
      brick.current?.unmount();
      brick.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId, step]);

  const noteBox = (
    <p
      ref={noteRef}
      className={
        noteErr
          ? "text-xs text-error bg-error/10 border border-error/20 rounded px-3 py-2"
          : "text-xs font-light text-muted bg-black/5 border border-black/10 rounded px-3 py-2"
      }
      role={noteErr ? "alert" : "status"}
      hidden={!note}
    >
      {note}
    </p>
  );

  if (step === "done") {
    return (
      <form onSubmit={(event) => event.preventDefault()} noValidate className="flex flex-col gap-4 py-6">
        <fieldset className="flex flex-col gap-2">
          <p className="font-display text-2xl font-medium text-olive-deep">
            {t("check.saved")}
          </p>
          <p className="text-sm font-light text-muted leading-relaxed">
            {note || t("check.done")}
          </p>
        </fieldset>
        <button
          type="button"
          className="btn rounded-none btn-outline border-olive-deep text-olive-deep font-light uppercase tracking-widest text-xs w-full mt-2"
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
      {step === "contact" && account && (
        <fieldset className="flex flex-col gap-3">
          <p className="font-display text-xl font-medium text-olive-deep">
            {t("check.signedAs", { email: account.email })}
          </p>
          <button
            type="button"
            className="btn rounded-none border-olive-deep bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
            onClick={() => {
              setNote("");
              setStep("address");
            }}
          >
            {t("check.continue")}
          </button>
          <button
            type="button"
            className="btn rounded-none btn-ghost btn-sm text-xs uppercase tracking-widest font-light text-muted"
            onClick={() => void switchEmail()}
            disabled={busy}
          >
            {t("check.otherEmail")}
          </button>
          {noteBox}
        </fieldset>
      )}

      {step === "contact" &&
        !account &&
        (linkSent ? (
          <fieldset className="flex flex-col gap-3">
            <p className="font-display text-xl font-medium text-olive-deep">
              {t("check.linkTitle")}
            </p>
            <p className="text-sm font-light leading-relaxed text-text">
              {t("check.linkSent", { email: email.trim().toLowerCase() })}
            </p>
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkCode" className={LABEL_CLASS}>
                {t("check.code")}
              </label>
              <input
                id="checkCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void enterWithCode();
                  }
                }}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
            <button
              type="button"
              className="btn rounded-none border-olive-deep bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
              onClick={() => void enterWithCode()}
              disabled={busy}
            >
              {t("check.codeGo")}
            </button>
            <p className="text-xs uppercase tracking-widest text-muted">
              {t("check.linkWait")}
            </p>
            <button
              type="button"
              disabled={busy}
              className="btn rounded-none btn-outline border-olive-deep text-olive-deep font-light tracking-widest uppercase text-xs w-full"
              onClick={() => void checkSession()}
            >
              {t("check.linkCheck")}
            </button>
            <button
              type="button"
              className="btn rounded-none btn-ghost btn-sm text-xs uppercase tracking-widest font-light text-muted"
              onClick={() => {
                setLinkSent(false);
                setCode("");
                setNote("");
              }}
            >
              {t("check.linkChange")}
            </button>
            {noteBox}
          </fieldset>
        ) : (
          <fieldset className="flex flex-col gap-3">
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkEmail" className={LABEL_CLASS}>
                {t("check.email")}
              </label>
              <input
                id="checkEmail"
                type="email"
                autoComplete="email"
                placeholder={t("check.emailPh")}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkWhatsapp" className={LABEL_CLASS}>
                {t("check.whatsapp")}
              </label>
              <input
                id="checkWhatsapp"
                inputMode="tel"
                autoComplete="tel"
                placeholder={t("check.whatsappPh")}
                value={whatsapp}
                onChange={(event) => setWhatsapp(event.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
            <button
              type="button"
              disabled={busy}
              className="btn rounded-none border-olive-deep bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
              onClick={() => void continueContact()}
            >
              {t("check.continue")}
            </button>
            {noteBox}
          </fieldset>
        ))}

      {step === "address" && (
        <fieldset className="flex flex-col gap-3">
          <p className="font-display text-xl font-medium text-olive-deep">
            {t("check.address")}
          </p>
          <div className="flex min-w-0 flex-col">
            <label htmlFor="checkName" className={LABEL_CLASS}>
              {t("check.name")}
            </label>
            <input
              id="checkName"
              value={address.name}
              placeholder={t("check.namePh")}
              onChange={(e) => setField("name", e.target.value)}
              className={`${INPUT_CLASS} w-full`}
            />
          </div>
          <div className="flex min-w-0 flex-col">
            <label htmlFor="checkCep" className={LABEL_CLASS}>
              {t("product.cep")}
            </label>
            <div className="flex gap-2">
              <input
                id="checkCep"
                inputMode="numeric"
                value={address.cep}
                placeholder={t("product.cepPh")}
                onChange={(e) => changeCep(e.target.value)}
                className={`${INPUT_CLASS} flex-1`}
              />
              <button
                type="button"
                disabled={busy}
                onClick={lookupCep}
                className="btn rounded-none btn-outline border-olive-deep text-olive-deep text-xs uppercase tracking-widest font-light"
              >
                {t("check.cepGo")}
              </button>
            </div>
          </div>
          <div className="flex min-w-0 flex-col">
            <label htmlFor="checkStreet" className={LABEL_CLASS}>
              {t("check.street")}
            </label>
            <input
              id="checkStreet"
              value={address.street}
              onChange={(e) => setField("street", e.target.value)}
              className={`${INPUT_CLASS} w-full`}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkNumber" className={LABEL_CLASS}>
                {t("check.number")}
              </label>
              <input
                id="checkNumber"
                value={address.number}
                placeholder={t("check.numberPh")}
                onChange={(e) => setField("number", e.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkComplement" className={LABEL_CLASS}>
                {t("check.complement")}
              </label>
              <input
                id="checkComplement"
                value={address.complement}
                placeholder={t("check.complementPh")}
                onChange={(e) => setField("complement", e.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-col">
            <label htmlFor="checkDistrict" className={LABEL_CLASS}>
              {t("check.district")}
            </label>
            <input
              id="checkDistrict"
              value={address.district}
              onChange={(e) => setField("district", e.target.value)}
              className={`${INPUT_CLASS} w-full`}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 flex min-w-0 flex-col">
              <label htmlFor="checkCity" className={LABEL_CLASS}>
                {t("check.city")}
              </label>
              <input
                id="checkCity"
                value={address.city}
                onChange={(e) => setField("city", e.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <label htmlFor="checkUf" className={LABEL_CLASS}>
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
                className={`${INPUT_CLASS} w-full uppercase`}
              />
            </div>
          </div>
          <button
            type="button"
            className="btn rounded-none border-olive-deep bg-olive-deep text-white font-light tracking-widest uppercase text-xs w-full mt-2"
            onClick={continueAddress}
          >
            {t("check.continue")}
          </button>
          {noteBox}
        </fieldset>
      )}

      {step === "pay" && (
        <fieldset className="flex flex-col gap-3">
          <p className="font-display text-xl font-medium text-olive-deep">
            {t("check.pay")}
          </p>
          <p className="text-xs font-light text-muted leading-relaxed">{t("check.payHint")}</p>
          {(quoting || quoteError || rates.length > 0) && (
            <div className="flex flex-col gap-2 border-y border-black/10 py-3">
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
                    className="btn rounded-none btn-ghost btn-xs text-xs uppercase tracking-widest"
                    onClick={() => {
                      setRates([]);
                      setShippingId("");
                      setQuoteError("");
                      setQuoting(true);
                      setShipTry((n) => n + 1);
                    }}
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
          <div className="flex min-w-0 flex-col">
            <label htmlFor="checkCoupon" className={LABEL_CLASS}>
              {t("check.coupon")}
            </label>
            <div className="flex gap-2">
              <input
                id="checkCoupon"
                value={coupon}
                placeholder={t("check.couponPh")}
                onChange={(e) => setCoupon(e.target.value)}
                className={`${INPUT_CLASS} flex-1`}
              />
              <button
                type="button"
                disabled={busy}
                onClick={applyCoupon}
                className="btn rounded-none btn-outline border-olive-deep text-olive-deep text-xs uppercase tracking-widest font-light"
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
              className="checkbox checkbox-sm mt-0.5 rounded-none"
            />
            <span>{t("check.saveData")}</span>
          </label>
          <div id="haru-pay-brick" />
          {noteBox}
        </fieldset>
      )}

      <button
        type="button"
        className="btn rounded-none btn-ghost btn-sm text-xs uppercase tracking-widest font-light text-muted self-start"
        onClick={onBack}
      >
        {t("check.back")}
      </button>
    </form>
  );
}
