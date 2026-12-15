-- A loja Next guarda o pedido inteiro em uma linha (itens e endereço em JSON,
-- como o checkout sempre enviou) e registra visitas/eventos para o painel.
-- As tabelas de sacola e de estoque da migração anterior não são usadas pelo
-- app Next (a sacola vive no navegador) e saem para o schema refletir só o que
-- está em uso. Dinheiro em centavos; tempo em ISO-8601 UTC.

DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS carts;

CREATE TABLE orders (
  id text PRIMARY KEY,
  reference text UNIQUE NOT NULL,
  payment_id text,
  email text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT '',
  address_json text NOT NULL DEFAULT '{}',
  items_json text NOT NULL DEFAULT '[]',
  subtotal_cents integer NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  discount_cents integer NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  shipping_cents integer NOT NULL DEFAULT 0 CHECK (shipping_cents >= 0),
  shipping_service text NOT NULL DEFAULT '',
  shipping_name text NOT NULL DEFAULT '',
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  payment_status text NOT NULL DEFAULT 'pending',
  status_detail text NOT NULL DEFAULT '',
  shipping_status text NOT NULL DEFAULT 'pending'
    CHECK (shipping_status IN ('pending','preparing','shipped','delivered','cancelled')),
  live integer NOT NULL DEFAULT 0 CHECK (live IN (0, 1)),
  session_id text NOT NULL DEFAULT '',
  coupon text NOT NULL DEFAULT '',
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX orders_payment_id_idx ON orders(payment_id)
  WHERE payment_id IS NOT NULL AND payment_id <> '';
CREATE INDEX orders_created_idx ON orders(created_at);
CREATE INDEX orders_payment_status_idx ON orders(payment_status);
CREATE INDEX orders_session_idx ON orders(session_id);

CREATE TABLE visits (
  id text PRIMARY KEY,
  session_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('visit','product_view','cart','checkout')),
  product_id text NOT NULL DEFAULT '',
  path text NOT NULL DEFAULT '',
  cart_json text NOT NULL DEFAULT '[]',
  email text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX visits_kind_created_idx ON visits(kind, created_at);
CREATE INDEX visits_session_idx ON visits(session_id);
CREATE INDEX visits_created_idx ON visits(created_at);
