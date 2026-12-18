import { randomUUID } from "node:crypto";
import { db, type SqlParam } from "./db";

export interface OrderRecord {
  id: string;
  reference: string;
  paymentId: string;
  email: string;
  whatsapp: string;
  name: string;
  addressJson: string;
  itemsJson: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  shippingService: string;
  shippingName: string;
  totalCents: number;
  paymentStatus: string;
  statusDetail: string;
  shippingStatus: string;
  live: boolean;
  sessionId: string;
  coupon: string;
  customerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewOrder {
  reference: string;
  paymentId?: string;
  email?: string;
  whatsapp?: string;
  name?: string;
  address: unknown;
  items: unknown;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  shippingService?: string;
  shippingName?: string;
  totalCents: number;
  paymentStatus?: string;
  statusDetail?: string;
  live?: boolean;
  sessionId?: string;
  coupon?: string;
  customerId?: string;
}

interface OrderRow {
  id: string;
  reference: string;
  payment_id: string | null;
  email: string;
  whatsapp: string;
  name: string;
  address_json: string;
  items_json: string;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  shipping_service: string;
  shipping_name: string;
  total_cents: number;
  payment_status: string;
  status_detail: string;
  shipping_status: string;
  live: number;
  session_id: string;
  coupon: string;
  customer_id: string | null;
  created_at: string;
  updated_at: string;
}

const ORDER_COLUMNS = `id,reference,payment_id,email,whatsapp,name,address_json,items_json,
 subtotal_cents,discount_cents,shipping_cents,shipping_service,shipping_name,total_cents,
 payment_status,status_detail,shipping_status,live,session_id,coupon,created_at,updated_at,customer_id`;

function mapOrder(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    reference: row.reference,
    paymentId: row.payment_id ?? "",
    email: row.email,
    whatsapp: row.whatsapp,
    name: row.name,
    addressJson: row.address_json,
    itemsJson: row.items_json,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    shippingCents: row.shipping_cents,
    shippingService: row.shipping_service,
    shippingName: row.shipping_name,
    totalCents: row.total_cents,
    paymentStatus: row.payment_status,
    statusDetail: row.status_detail,
    shippingStatus: row.shipping_status,
    live: row.live === 1,
    sessionId: row.session_id,
    coupon: row.coupon,
    customerId: row.customer_id ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const now = () => new Date().toISOString();

export async function createOrder(input: NewOrder): Promise<OrderRecord> {
  const id = randomUUID();
  const at = now();
  await db.run(
    `INSERT INTO orders (${ORDER_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      input.reference,
      input.paymentId || null,
      input.email || "",
      input.whatsapp || "",
      input.name || "",
      JSON.stringify(input.address ?? {}),
      JSON.stringify(input.items ?? []),
      input.subtotalCents,
      input.discountCents,
      input.shippingCents,
      input.shippingService || "",
      input.shippingName || "",
      input.totalCents,
      input.paymentStatus || "pending",
      input.statusDetail || "",
      "pending",
      input.live ? 1 : 0,
      input.sessionId || "",
      input.coupon || "",
      at,
      at,
      input.customerId || null,
    ],
  );
  const order = await findOrderById(id);
  if (!order) throw new Error("Pedido não gravado");
  return order;
}

export function findOrderById(id: string) {
  return db
    .first<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id=?`, [id])
    .then((row) => (row ? mapOrder(row) : undefined));
}

export function findOrderByPaymentId(paymentId: string) {
  return db
    .first<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE payment_id=?`, [paymentId])
    .then((row) => (row ? mapOrder(row) : undefined));
}

export function findOrderByReference(reference: string) {
  return db
    .first<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE reference=?`, [reference])
    .then((row) => (row ? mapOrder(row) : undefined));
}

export async function listOrders(paymentStatus = "", limit = 500): Promise<OrderRecord[]> {
  const capped = Math.max(1, Math.min(5000, Math.floor(limit)));
  const rows = paymentStatus
    ? await db.all<OrderRow>(
        `SELECT ${ORDER_COLUMNS} FROM orders WHERE payment_status=? ORDER BY created_at DESC LIMIT ?`,
        [paymentStatus, capped],
      )
    : await db.all<OrderRow>(
        `SELECT ${ORDER_COLUMNS} FROM orders ORDER BY created_at DESC LIMIT ?`,
        [capped],
      );
  return rows.map(mapOrder);
}

export async function updateOrderPayment(
  match: { id?: string; reference?: string; paymentId?: string },
  paymentStatus: string,
  statusDetail: string,
  attachPaymentId = "",
): Promise<number> {
  const where: string[] = [];
  const whereParams: SqlParam[] = [];
  if (match.id) {
    where.push("id=?");
    whereParams.push(match.id);
  }
  if (match.reference) {
    where.push("reference=?");
    whereParams.push(match.reference);
  }
  if (match.paymentId) {
    where.push("payment_id=?");
    whereParams.push(match.paymentId);
  }
  if (where.length === 0) return 0;

  const sets = ["payment_status=?", "status_detail=?", "updated_at=?"];
  const setParams: SqlParam[] = [paymentStatus, statusDetail, now()];
  if (attachPaymentId) {
    sets.push("payment_id=CASE WHEN payment_id IS NULL OR payment_id='' THEN ? ELSE payment_id END");
    setParams.push(attachPaymentId);
  }
  const { changes } = await db.run(
    `UPDATE orders SET ${sets.join(",")} WHERE ${where.join(" AND ")}`,
    [...setParams, ...whereParams],
  );
  return changes;
}

export async function updateShippingStatus(id: string, shippingStatus: string): Promise<boolean> {
  const { changes } = await db.run(
    "UPDATE orders SET shipping_status=?,updated_at=? WHERE id=?",
    [shippingStatus, now(), id],
  );
  return changes > 0;
}

export interface VisitInput {
  sessionId: string;
  kind: "visit" | "product_view" | "cart" | "checkout";
  productId?: string;
  path?: string;
  cart?: unknown;
  email?: string;
  whatsapp?: string;
}

export async function createVisit(input: VisitInput): Promise<void> {
  await db.run(
    `INSERT INTO visits(id,session_id,kind,product_id,path,cart_json,email,whatsapp,created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      randomUUID(),
      input.sessionId,
      input.kind,
      input.productId || "",
      input.path || "",
      JSON.stringify(input.cart ?? []),
      input.email || "",
      input.whatsapp || "",
      now(),
    ],
  );
}

export interface VisitRow {
  sessionId: string;
  kind: string;
  productId: string;
  path: string;
  cartJson: string;
  email: string;
  whatsapp: string;
  createdAt: string;
}

export async function listVisitsByKind(kind: string, limit = 5000): Promise<VisitRow[]> {
  const rows = await db.all<{
    session_id: string;
    kind: string;
    product_id: string;
    path: string;
    cart_json: string;
    email: string;
    whatsapp: string;
    created_at: string;
  }>(
    `SELECT session_id,kind,product_id,path,cart_json,email,whatsapp,created_at
     FROM visits WHERE kind=? ORDER BY created_at DESC LIMIT ?`,
    [kind, limit],
  );
  return rows.map((row) => ({
    sessionId: row.session_id,
    kind: row.kind,
    productId: row.product_id,
    path: row.path,
    cartJson: row.cart_json,
    email: row.email,
    whatsapp: row.whatsapp,
    createdAt: row.created_at,
  }));
}

export async function countVisitSessions(): Promise<number> {
  const row = await db.first<{ total: number }>(
    "SELECT COUNT(DISTINCT session_id) AS total FROM visits WHERE kind='visit'",
  );
  return Number(row?.total ?? 0);
}

export async function listContactVisits(limit = 5000): Promise<VisitRow[]> {
  const rows = await db.all<{
    session_id: string;
    kind: string;
    product_id: string;
    path: string;
    cart_json: string;
    email: string;
    whatsapp: string;
    created_at: string;
  }>(
    `SELECT session_id,kind,product_id,path,cart_json,email,whatsapp,created_at
     FROM visits WHERE email<>'' OR whatsapp<>'' ORDER BY created_at DESC LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    sessionId: row.session_id,
    kind: row.kind,
    productId: row.product_id,
    path: row.path,
    cartJson: row.cart_json,
    email: row.email,
    whatsapp: row.whatsapp,
    createdAt: row.created_at,
  }));
}

export interface OrderSummary {
  sessionId: string;
  paymentStatus: string;
  email: string;
  whatsapp: string;
}

export async function listOrderSummaries(limit = 5000): Promise<OrderSummary[]> {
  const capped = Math.max(1, Math.min(20000, Math.floor(limit)));
  const rows = await db.all<{
    session_id: string;
    payment_status: string;
    email: string;
    whatsapp: string;
  }>(
    "SELECT session_id,payment_status,email,whatsapp FROM orders ORDER BY created_at DESC LIMIT ?",
    [capped],
  );
  return rows.map((row) => ({
    sessionId: row.session_id,
    paymentStatus: row.payment_status,
    email: row.email,
    whatsapp: row.whatsapp,
  }));
}
