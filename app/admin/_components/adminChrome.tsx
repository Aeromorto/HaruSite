export const PAYMENT_LABEL: Record<string, string> = {
  pending: "Pendente",
  in_process: "Em análise",
  in_mediation: "Em mediação",
  approved: "Aprovado",
  authorized: "Autorizado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
  charged_back: "Contestado",
};

export const SHIPPING_LABEL: Record<string, string> = {
  pending: "A enviar",
  preparing: "Em preparo",
  shipped: "Enviado",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

export const PAYMENT_FILTERS = ["", "pending", "in_process", "approved", "rejected", "cancelled", "refunded"];

export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const PAYMENT_BADGE: Record<string, string> = {
  pending: "badge-warning",
  in_process: "badge-info",
  in_mediation: "badge-warning",
  approved: "badge-success",
  authorized: "badge-success",
  rejected: "badge-error",
  cancelled: "badge-error",
  refunded: "badge-neutral",
  charged_back: "badge-error",
};

const SHIPPING_BADGE: Record<string, string> = {
  pending: "badge-warning",
  preparing: "badge-info",
  shipped: "badge-info",
  delivered: "badge-success",
  cancelled: "badge-error",
};

export function paymentBadge(status: string) {
  return `badge badge-sm whitespace-nowrap ${PAYMENT_BADGE[status] || "badge-ghost"}`;
}

export function shippingBadge(status: string) {
  return `badge badge-sm whitespace-nowrap ${SHIPPING_BADGE[status] || "badge-ghost"}`;
}
