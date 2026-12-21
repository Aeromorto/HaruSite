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
  shippingQuoteJson: string;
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
  shippingQuoteJson?: string;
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
  shipping_quote_json: string | null;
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
 subtotal_cents,discount_cents,shipping_cents,shipping_service,shipping_name,shipping_quote_json,total_cents,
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
    shippingQuoteJson: row.shipping_quote_json ?? "",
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
    `INSERT INTO orders (${ORDER_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
      input.shippingQuoteJson || null,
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

export interface OrderFilters {
  q?: string;
  paymentStatus?: string;
  shippingStatus?: string;
  from?: string;
  to?: string;
}

function orderWhere(filters: OrderFilters) {
  const where: string[] = [];
  const params: SqlParam[] = [];
  const q = (filters.q || "").trim();
  if (q) {
    const like = `%${q}%`;
    where.push("(reference LIKE ? OR email LIKE ? OR name LIKE ? OR whatsapp LIKE ? OR id LIKE ? OR payment_id LIKE ?)");
    params.push(like, like, like, like, like, like);
  }
  if (filters.paymentStatus) {
    where.push("payment_status=?");
    params.push(filters.paymentStatus);
  }
  if (filters.shippingStatus) {
    where.push("shipping_status=?");
    params.push(filters.shippingStatus);
  }
  if (filters.from) {
    where.push("created_at>=?");
    params.push(`${filters.from}T00:00:00.000Z`);
  }
  if (filters.to) {
    where.push("created_at<=?");
    params.push(`${filters.to}T23:59:59.999Z`);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export interface OrderPage {
  orders: OrderRecord[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
}

export async function listOrdersPage(
  filters: OrderFilters & { page?: number; pageSize?: number },
): Promise<OrderPage> {
  const pageSize = Math.max(1, Math.min(200, Math.floor(filters.pageSize || 25)));
  const where = orderWhere(filters);
  const countRow = await db.first<{ total: number }>(
    `SELECT COUNT(*) AS total FROM orders ${where.sql}`,
    where.params,
  );
  const total = Number(countRow?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pages, Math.floor(filters.page || 1)));
  const rows = await db.all<OrderRow>(
    `SELECT ${ORDER_COLUMNS} FROM orders ${where.sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...where.params, pageSize, (page - 1) * pageSize],
  );
  return { orders: rows.map(mapOrder), total, page, pages, pageSize };
}

export async function listOrdersForExport(filters: OrderFilters, limit = 5000): Promise<OrderRecord[]> {
  const where = orderWhere(filters);
  const capped = Math.max(1, Math.min(20000, Math.floor(limit)));
  const rows = await db.all<OrderRow>(
    `SELECT ${ORDER_COLUMNS} FROM orders ${where.sql} ORDER BY created_at DESC LIMIT ?`,
    [...where.params, capped],
  );
  return rows.map(mapOrder);
}

export interface OrderStats {
  total: number;
  byPayment: { status: string; count: number; totalCents: number }[];
  byShipping: { status: string; count: number }[];
  paidCount: number;
  paidCents: number;
  monthPaidCount: number;
  monthPaidCents: number;
  pendingPayment: number;
  toShip: number;
}

export async function getOrderStats(): Promise<OrderStats> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [paymentRows, shippingRows, toShipRow, monthRow] = await Promise.all([
    db.all<{ payment_status: string; count: number; total_cents: number }>(
      `SELECT payment_status, COUNT(*) AS count, COALESCE(SUM(total_cents),0) AS total_cents
       FROM orders GROUP BY payment_status`,
    ),
    db.all<{ shipping_status: string; count: number }>(
      "SELECT shipping_status, COUNT(*) AS count FROM orders GROUP BY shipping_status",
    ),
    db.first<{ count: number }>(
      `SELECT COUNT(*) AS count FROM orders
       WHERE payment_status IN ('approved','authorized') AND shipping_status IN ('pending','preparing')`,
    ),
    db.first<{ count: number; total_cents: number }>(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_cents),0) AS total_cents FROM orders
       WHERE payment_status IN ('approved','authorized') AND created_at>=?`,
      [monthStart.toISOString()],
    ),
  ]);
  const byPayment = paymentRows.map((row) => ({
    status: row.payment_status,
    count: Number(row.count),
    totalCents: Number(row.total_cents),
  }));
  const paid = byPayment.filter((row) => row.status === "approved" || row.status === "authorized");
  const total = byPayment.reduce((sum, row) => sum + row.count, 0);
  return {
    total,
    byPayment,
    byShipping: shippingRows.map((row) => ({ status: row.shipping_status, count: Number(row.count) })),
    paidCount: paid.reduce((sum, row) => sum + row.count, 0),
    paidCents: paid.reduce((sum, row) => sum + row.totalCents, 0),
    monthPaidCount: Number(monthRow?.count ?? 0),
    monthPaidCents: Number(monthRow?.total_cents ?? 0),
    pendingPayment: byPayment.find((row) => row.status === "pending")?.count ?? 0,
    toShip: Number(toShipRow?.count ?? 0),
  };
}

export interface AdminCustomer {
  id: string;
  email: string;
  name: string;
  whatsapp: string;
  addressJson: string;
  createdAt: string;
  updatedAt: string;
  ordersCount: number;
  paidOrders: number;
  totalSpentCents: number;
  lastOrderAt: string;
}

interface CustomerAggregateRow {
  id: string;
  email: string;
  name: string;
  whatsapp: string;
  address_json: string;
  created_at: string;
  updated_at: string;
  orders_count: number;
  paid_orders: number;
  total_spent_cents: number;
  last_order_at: string | null;
}

const CUSTOMER_AGG_SELECT = `SELECT c.id,c.email,c.name,c.whatsapp,c.address_json,c.created_at,c.updated_at,
  COUNT(o.id) AS orders_count,
  COALESCE(SUM(CASE WHEN o.payment_status IN ('approved','authorized') THEN 1 ELSE 0 END),0) AS paid_orders,
  COALESCE(SUM(CASE WHEN o.payment_status IN ('approved','authorized') THEN o.total_cents ELSE 0 END),0) AS total_spent_cents,
  MAX(o.created_at) AS last_order_at
  FROM customers c LEFT JOIN orders o ON o.customer_id=c.id`;

function mapAdminCustomer(row: CustomerAggregateRow): AdminCustomer {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    whatsapp: row.whatsapp,
    addressJson: row.address_json,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ordersCount: Number(row.orders_count ?? 0),
    paidOrders: Number(row.paid_orders ?? 0),
    totalSpentCents: Number(row.total_spent_cents ?? 0),
    lastOrderAt: row.last_order_at || "",
  };
}

export async function listCustomersPage(filters: { q?: string; page?: number; pageSize?: number }) {
  const pageSize = Math.max(1, Math.min(200, Math.floor(filters.pageSize || 25)));
  const q = (filters.q || "").trim();
  const where = q ? "WHERE c.email LIKE ? OR c.name LIKE ? OR c.whatsapp LIKE ?" : "";
  const like = `%${q}%`;
  const params: SqlParam[] = q ? [like, like, like] : [];
  const countRow = await db.first<{ total: number }>(
    `SELECT COUNT(*) AS total FROM customers c ${where}`,
    params,
  );
  const total = Number(countRow?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pages, Math.floor(filters.page || 1)));
  const rows = await db.all<CustomerAggregateRow>(
    `${CUSTOMER_AGG_SELECT} ${where} GROUP BY c.id ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { customers: rows.map(mapAdminCustomer), total, page, pages, pageSize };
}

export async function listCustomersForExport(q = "", limit = 5000): Promise<AdminCustomer[]> {
  const query = q.trim();
  const where = query ? "WHERE c.email LIKE ? OR c.name LIKE ? OR c.whatsapp LIKE ?" : "";
  const like = `%${query}%`;
  const params: SqlParam[] = query ? [like, like, like] : [];
  const rows = await db.all<CustomerAggregateRow>(
    `${CUSTOMER_AGG_SELECT} ${where} GROUP BY c.id ORDER BY c.created_at DESC LIMIT ?`,
    [...params, Math.max(1, Math.min(20000, Math.floor(limit)))],
  );
  return rows.map(mapAdminCustomer);
}

export async function findAdminCustomer(id: string): Promise<AdminCustomer | undefined> {
  const row = await db.first<CustomerAggregateRow>(
    `${CUSTOMER_AGG_SELECT} WHERE c.id=? GROUP BY c.id`,
    [id],
  );
  return row ? mapAdminCustomer(row) : undefined;
}

export async function listOrdersByCustomer(customerId: string, limit = 100): Promise<OrderRecord[]> {
  const rows = await db.all<OrderRow>(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE customer_id=? ORDER BY created_at DESC LIMIT ?`,
    [customerId, Math.max(1, Math.min(1000, Math.floor(limit)))],
  );
  return rows.map(mapOrder);
}

export interface AdminNewsletterSignup {
  id: string;
  email: string;
  lang: string;
  status: string;
  createdAt: string;
  confirmedAt: string;
  updatedAt: string;
}

interface NewsletterAdminRow {
  id: string;
  email: string;
  lang: string;
  status: string;
  created_at: string;
  confirmed_at: string | null;
  updated_at: string;
}

function mapNewsletter(row: NewsletterAdminRow): AdminNewsletterSignup {
  return {
    id: row.id,
    email: row.email,
    lang: row.lang,
    status: row.status,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at || "",
    updatedAt: row.updated_at,
  };
}

function newsletterWhere(filters: { q?: string; status?: string }) {
  const where: string[] = [];
  const params: SqlParam[] = [];
  const q = (filters.q || "").trim();
  if (q) {
    where.push("email LIKE ?");
    params.push(`%${q}%`);
  }
  if (filters.status) {
    where.push("status=?");
    params.push(filters.status);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export async function listNewsletterPage(filters: { q?: string; status?: string; page?: number; pageSize?: number }) {
  const pageSize = Math.max(1, Math.min(200, Math.floor(filters.pageSize || 50)));
  const where = newsletterWhere(filters);
  const countRow = await db.first<{ total: number }>(
    `SELECT COUNT(*) AS total FROM newsletter_signups ${where.sql}`,
    where.params,
  );
  const total = Number(countRow?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(pages, Math.floor(filters.page || 1)));
  const rows = await db.all<NewsletterAdminRow>(
    `SELECT id,email,lang,status,created_at,confirmed_at,updated_at
     FROM newsletter_signups ${where.sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...where.params, pageSize, (page - 1) * pageSize],
  );
  return { signups: rows.map(mapNewsletter), total, page, pages, pageSize };
}

export async function listNewsletterForExport(filters: { q?: string; status?: string }, limit = 5000) {
  const where = newsletterWhere(filters);
  const rows = await db.all<NewsletterAdminRow>(
    `SELECT id,email,lang,status,created_at,confirmed_at,updated_at
     FROM newsletter_signups ${where.sql} ORDER BY created_at DESC LIMIT ?`,
    [...where.params, Math.max(1, Math.min(20000, Math.floor(limit)))],
  );
  return rows.map(mapNewsletter);
}

export async function newsletterStatusCounts() {
  const rows = await db.all<{ status: string; count: number }>(
    "SELECT status, COUNT(*) AS count FROM newsletter_signups GROUP BY status",
  );
  const counts: Record<string, number> = { pending: 0, confirmed: 0, unsubscribed: 0 };
  for (const row of rows) counts[row.status] = Number(row.count);
  return counts;
}

export interface AdminShipment {
  reference: string;
  environment: string;
  status: string;
  tracking: string;
  priceCents: number | null;
  updatedAt: string;
}

export async function findShipmentRecord(reference: string): Promise<AdminShipment | undefined> {
  const row = await db.first<{
    reference: string;
    environment: string;
    status: string;
    tracking: string | null;
    price_cents: number | null;
    updated_at: string;
  }>(
    `SELECT reference,environment,status,tracking,price_cents,updated_at
     FROM shipments WHERE reference=? ORDER BY updated_at DESC LIMIT 1`,
    [reference],
  );
  if (!row) return undefined;
  return {
    reference: row.reference,
    environment: row.environment,
    status: row.status,
    tracking: row.tracking || "",
    priceCents: row.price_cents,
    updatedAt: row.updated_at,
  };
}
