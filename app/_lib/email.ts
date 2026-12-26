import { createHash, randomUUID } from "node:crypto";
import { Resend } from "resend";
import type { OrderRecord } from "./store";
import { siteUrl } from "./site";

export { siteUrl };

export type OrderEmailKind = "received" | "paid" | "shipped";

const ORDER_EMAILS: Record<
  OrderEmailKind,
  { templateEnv: string; idempotency: string; subject: (reference: string) => string }
> = {
  received: {
    templateEnv: "RESEND_TEMPLATE_PEDIDO_RECEBIDO",
    idempotency: "received",
    subject: (reference) => `Recebemos seu pedido ${reference}`,
  },
  paid: {
    templateEnv: "RESEND_TEMPLATE_PAGAMENTO_APROVADO",
    idempotency: "paid",
    subject: (reference) => `Pagamento aprovado — pedido ${reference}`,
  },
  shipped: {
    templateEnv: "RESEND_TEMPLATE_PEDIDO_ENVIADO",
    idempotency: "shipped",
    subject: (reference) => `Seu pedido ${reference} saiu para entrega`,
  },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Valores de template entram como HTML: escapa o que veio do cliente. */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function env(name: string) {
  return (process.env[name] || "").trim();
}

function brl(cents: number) {
  return (Number(cents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface OrderItem {
  title?: string;
  quantity?: number;
  unit_price?: number;
}

interface OrderAddress {
  name?: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  uf?: string;
  cep?: string;
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    const parsed = JSON.parse(value || "");
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

/** Uma linha por item, para o `white-space: pre-line` do template. */
function formatItems(order: OrderRecord): string {
  const items = parseJson<OrderItem[]>(order.itemsJson, []);
  const lines = (Array.isArray(items) ? items : []).map((item) => {
    const title = String(item.title || "").trim() || "Item";
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitCents = Math.round(Number(item.unit_price || 0) * 100);
    return `${title} × ${quantity} — ${brl(unitCents * quantity)}`;
  });
  // Variáveis de template aceitam até 2000 caracteres.
  return (lines.join("\n") || "—").slice(0, 1900);
}

function formatAddress(order: OrderRecord): string {
  const address = parseJson<OrderAddress>(order.addressJson, {});
  const cep = String(address.cep || "").replace(/\D/g, "");
  const streetLine = [address.street, address.number].filter(Boolean).join(", ");
  const withComplement =
    streetLine && address.complement
      ? `${streetLine}, ${address.complement}`
      : streetLine || String(address.complement || "");
  const cityLine = [address.district, [address.city, address.uf].filter(Boolean).join("/")]
    .filter(Boolean)
    .join(" — ");
  const cepLine = cep.length === 8 ? `CEP ${cep.slice(0, 5)}-${cep.slice(5)}` : "";
  const lines = [order.name || address.name || "", withComplement, cityLine, cepLine]
    .map((line) => String(line || "").trim())
    .filter(Boolean);
  return lines.join("\n") || "—";
}

function firstName(order: OrderRecord): string {
  const name = String(order.name || "").trim();
  return name.split(/\s+/)[0] || "cliente";
}

export function orderEmailVariables(
  kind: OrderEmailKind,
  order: OrderRecord,
  tracking?: string | null,
) {
  const variables: Record<string, string> = {
    NOME: esc(firstName(order)),
    PEDIDO: esc(order.reference),
    ITENS: esc(formatItems(order)),
    SUBTOTAL: brl(order.subtotalCents),
    DESCONTO: brl(order.discountCents),
    FRETE: brl(order.shippingCents),
    FRETE_NOME: esc(order.shippingName || order.shippingService || "HARU"),
    TOTAL: brl(order.totalCents),
    ENTREGA: esc(formatAddress(order)),
    LOJA_URL: siteUrl(),
  };
  if (kind === "shipped") {
    variables.RASTREIO = esc(String(tracking || "").trim() || "aguardando código");
  }
  return variables;
}

interface TemplateSendError {
  name: string;
  message: string;
  statusCode: number | null;
  transient: boolean;
}

interface TemplateSendResult {
  id: string | null;
  error: TemplateSendError | null;
}

async function sendTemplateOnce(
  input: {
    apiKey: string;
    from: string;
    templateId: string;
    to: string;
    subject: string;
    variables: Record<string, string>;
    idempotencyKey: string;
    label: string;
  },
): Promise<TemplateSendResult> {
  const { apiKey, from, templateId, to, subject, variables, idempotencyKey, label } = input;
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send(
      { from, to, subject, template: { id: templateId, variables } },
      { idempotencyKey },
    );
    if (error) {
      const name = String(error.name || "resend_error");
      const message = String(error.message || "");
      const statusCode = typeof error.statusCode === "number" ? error.statusCode : null;
      const permanent =
        statusCode != null
          ? statusCode < 500 && statusCode !== 429
          : /^(validation_error|invalid_|missing_|not_found|restricted_api_key|invalid_api_key|security_error)/.test(
              name,
            );
      console.error(`Resend: falha ao enviar ${label}`, name, message);
      return {
        id: null,
        error: { name, message, statusCode, transient: !permanent },
      };
    }
    console.info(`Resend: ${label} enviado`, { id: data?.id, idempotencyKey });
    return { id: data?.id ?? null, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Resend: erro ao enviar ${label}`, message);
    return {
      id: null,
      error: { name: "network_error", message, statusCode: null, transient: true },
    };
  }
}

async function sendTemplateResult(input: {
  apiKey: string;
  from: string;
  templateId: string;
  to: string;
  subject: string;
  variables: Record<string, string>;
  idempotencyKey: string;
  label: string;
}): Promise<TemplateSendResult> {
  const first = await sendTemplateOnce(input);
  if (first.id || !first.error?.transient) return first;
  // Erro transitório (rede/5xx/429): repete uma vez com a mesma Idempotency-Key,
  // que evita duplicar o e-mail se a primeira tentativa tiver sido aceita.
  return sendTemplateOnce(input);
}

async function sendTemplate(input: {
  apiKey: string;
  from: string;
  templateId: string;
  to: string;
  subject: string;
  variables: Record<string, string>;
  idempotencyKey: string;
  label: string;
}): Promise<string | null> {
  return (await sendTemplateResult(input)).id;
}

/**
 * Envia um e-mail de pedido pelo template publicado no Resend. Best-effort:
 * nunca lança, para não derrubar checkout, webhook ou painel.
 */
export async function sendOrderEmail(
  kind: OrderEmailKind,
  order: OrderRecord,
  options: { tracking?: string | null; resend?: boolean } = {},
): Promise<string | null> {
  const to = String(order.email || "")
    .trim()
    .toLowerCase();
  if (!EMAIL_RE.test(to)) {
    console.warn("Resend: pedido sem e-mail válido", order.reference);
    return null;
  }
  const config = ORDER_EMAILS[kind];
  const apiKey = env("RESEND_API_KEY");
  const templateId = env(config.templateEnv);
  if (!apiKey || !templateId) {
    console.warn(`Resend: ${kind} não configurado (RESEND_API_KEY / ${config.templateEnv})`);
    return null;
  }
  return sendTemplate({
    apiKey,
    from: env("RESEND_FROM_MAIL") || "HARU <pedidos@mail.harunaturais.com.br>",
    templateId,
    to,
    subject: config.subject(order.reference),
    variables: orderEmailVariables(kind, order, options.tracking),
    idempotencyKey: `haru-pedido-${order.reference}-${config.idempotency}${
      options.resend ? `-${randomUUID()}` : ""
    }`,
    label: `pedido ${kind}`,
  });
}

/**
 * E-mail de dupla confirmação das Cartas. Uma chave de idempotência por token:
 * repetir o pedido para o mesmo token não duplica a mensagem.
 */
export async function sendNewsletterConfirmation(input: {
  email: string;
  confirmUrl: string;
  token: string;
}): Promise<string | null> {
  const to = String(input.email || "")
    .trim()
    .toLowerCase();
  if (!EMAIL_RE.test(to)) return null;
  const apiKey = env("RESEND_CARTAS_API_KEY");
  const templateId = env("RESEND_TEMPLATE_CARTAS_CONFIRMACAO");
  if (!apiKey || !templateId) {
    console.warn("Resend: Cartas não configurado (RESEND_CARTAS_API_KEY / template)");
    return null;
  }
  return sendTemplate({
    apiKey,
    from: env("RESEND_FROM_CARTAS") || "HARU <cartas@news.harunaturais.com.br>",
    templateId,
    to,
    subject: "Confirme sua inscrição nas Cartas",
    variables: { CONFIRM_URL: esc(input.confirmUrl), LOJA_URL: siteUrl() },
    idempotencyKey: `haru-cartas-confirm-${tokenDigest(input.token)}`,
    label: "cartas confirmação",
  });
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex").slice(0, 24);
}

/**
 * Link de acesso à conta (login sem senha). Uma chave de idempotência derivada
 * do hash do token: repetir o mesmo link não duplica o e-mail e o token não
 * aparece nos logs.
 */
export async function sendAccessLink(input: {
  email: string;
  url: string;
  token: string;
  code: string;
}): Promise<string | null> {
  const to = String(input.email || "")
    .trim()
    .toLowerCase();
  if (!EMAIL_RE.test(to)) return null;
  const apiKey = env("RESEND_API_KEY");
  const templateId = env("RESEND_TEMPLATE_ACESSO");
  if (!apiKey || !templateId) {
    console.warn("Resend: acesso não configurado (RESEND_API_KEY / RESEND_TEMPLATE_ACESSO)");
    return null;
  }
  const base = {
    apiKey,
    from: env("RESEND_FROM_ACESSO") || "HARU <acesso@mail.harunaturais.com.br>",
    templateId,
    to,
    // O código vai também no assunto: aparece mesmo antes de o template ter {{{CODIGO}}}.
    subject: `Seu código de acesso à HARU: ${input.code}`,
    label: "acesso",
  };
  const variables = {
    LINK_ACESSO: esc(input.url),
    VALIDADE: "30 minutos",
    LOJA_URL: siteUrl(),
  };
  const first = await sendTemplateResult({
    ...base,
    variables: { ...variables, CODIGO: esc(input.code) },
    idempotencyKey: `haru-acesso-${tokenDigest(input.token)}`,
  });
  if (first.id) return first.id;
  // Só tenta sem CODIGO quando o Resend recusou o template por variável
  // desconhecida. Falha transitória não deve disparar um segundo e-mail.
  const templateVariableError =
    first.error &&
    !first.error.transient &&
    /CODIGO|vari[aá]vel|variable|template/i.test(
      `${first.error.name} ${first.error.message}`,
    );
  if (!templateVariableError) return null;
  const fallback = await sendTemplateResult({
    ...base,
    variables,
    idempotencyKey: `haru-acesso-${tokenDigest(input.token)}-sem-codigo`,
  });
  return fallback.id;
}
