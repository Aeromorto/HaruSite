-- Consolidação do modelo para o escopo atual:
--   * catálogo no código; banco guarda só a embalagem por slug;
--   * horários em texto UTC ISO-8601 de largura fixa (epoch ms continua
--     reservado a rate limit e OAuth, onde a comparação é numérica);
--   * pedidos com marcos de pagamento/envio e FK de cliente;
--   * newsletter com invariantes de status e sem índice redundante;
--   * shipments com FK para o pedido e unicidade de etiqueta por ambiente.
--   * e-mail de login normalizado sem depender do aplicativo.

-- 1. Remover duplicações de contato dentro do JSON de endereço.
UPDATE customers
SET address_json = json_remove(address_json, '$.name', '$.whatsapp')
WHERE json_valid(address_json);

-- 2. Pedidos: cliente com FK, marcos de pagamento/envio e timestamps ISO.
--    Pedido cujo customer_id não existe mais perde o vínculo em vez de travar.
UPDATE orders
SET customer_id = NULL
WHERE customer_id IS NOT NULL AND customer_id NOT IN (SELECT id FROM customers);

CREATE TABLE orders_new (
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
  shipping_quote_json text,
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  payment_status text NOT NULL DEFAULT 'pending',
  status_detail text NOT NULL DEFAULT '',
  shipping_status text NOT NULL DEFAULT 'pending'
    CHECK (shipping_status IN ('pending','preparing','shipped','delivered','cancelled')),
  live integer NOT NULL DEFAULT 0 CHECK (live IN (0, 1)),
  session_id text NOT NULL DEFAULT '',
  coupon text NOT NULL DEFAULT '',
  customer_id text REFERENCES customers(id) ON DELETE SET NULL,
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  paid_at text,
  shipped_at text,
  delivered_at text,
  CHECK (total_cents = subtotal_cents + shipping_cents - discount_cents)
);

INSERT INTO orders_new (
  id,reference,payment_id,email,whatsapp,name,address_json,items_json,
  subtotal_cents,discount_cents,shipping_cents,shipping_service,shipping_name,
  shipping_quote_json,total_cents,payment_status,status_detail,shipping_status,
  live,session_id,coupon,customer_id,created_at,updated_at,paid_at,shipped_at,delivered_at
)
SELECT
  id,reference,payment_id,email,whatsapp,name,
  CASE
    WHEN json_valid(address_json)
      THEN json_remove(address_json, '$.name', '$.whatsapp')
    ELSE address_json
  END,
  items_json,
  subtotal_cents,discount_cents,shipping_cents,shipping_service,shipping_name,
  shipping_quote_json,total_cents,payment_status,status_detail,shipping_status,
  live,session_id,coupon,customer_id,
  CASE WHEN instr(created_at, 'T') > 0 THEN created_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) END,
  CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END,
  CASE WHEN payment_status IN ('approved','authorized')
       THEN CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
                 ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END
       ELSE NULL END,
  CASE WHEN shipping_status IN ('shipped','delivered')
       THEN CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
                 ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END
       ELSE NULL END,
  CASE WHEN shipping_status = 'delivered'
       THEN CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
                 ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END
       ELSE NULL END
FROM orders;

DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;

CREATE INDEX orders_created_idx ON orders(created_at);
CREATE INDEX orders_payment_status_idx ON orders(payment_status);
CREATE INDEX orders_shipping_status_idx ON orders(shipping_status);
CREATE INDEX orders_session_idx ON orders(session_id);
CREATE INDEX orders_customer_id_idx ON orders(customer_id);
CREATE UNIQUE INDEX orders_payment_id_idx ON orders(payment_id)
  WHERE payment_id IS NOT NULL AND payment_id <> '';

CREATE TRIGGER orders_total_insert_check
BEFORE INSERT ON orders
WHEN NEW.total_cents <> NEW.subtotal_cents + NEW.shipping_cents - NEW.discount_cents
BEGIN
  SELECT RAISE(ABORT, 'orders_total_mismatch');
END;
CREATE TRIGGER orders_total_update_check
BEFORE UPDATE OF subtotal_cents, discount_cents, shipping_cents, total_cents ON orders
WHEN NEW.total_cents <> NEW.subtotal_cents + NEW.shipping_cents - NEW.discount_cents
BEGIN
  SELECT RAISE(ABORT, 'orders_total_mismatch');
END;

-- 3. Newsletter: remove pendências que já não podem ser confirmadas, elimina
--    o índice redundante de token_hash e padroniza os horários em ISO-8601.
DELETE FROM newsletter_signups
WHERE status = 'pending'
  AND (
    token_hash IS NULL
    OR trim(token_hash) = ''
    OR expires_at IS NULL
    OR datetime(expires_at) IS NULL
    OR datetime(expires_at) <= datetime('now')
  );

CREATE TABLE newsletter_signups_new (
  id text PRIMARY KEY,
  email text NOT NULL COLLATE NOCASE UNIQUE,
  lang text NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt','en')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','unsubscribed')),
  token_hash text UNIQUE,
  expires_at text,
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  confirmed_at text,
  updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (status = 'pending'
      AND token_hash IS NOT NULL
      AND expires_at IS NOT NULL
      AND confirmed_at IS NULL)
    OR status <> 'pending'
  ),
  CHECK (status <> 'confirmed' OR confirmed_at IS NOT NULL)
);

INSERT INTO newsletter_signups_new (
  id,email,lang,status,token_hash,expires_at,created_at,confirmed_at,updated_at
)
SELECT
  id,email,lang,status,token_hash,
  CASE WHEN expires_at IS NULL THEN NULL
       WHEN instr(expires_at, 'T') > 0 THEN expires_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) END,
  CASE WHEN instr(created_at, 'T') > 0 THEN created_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) END,
  CASE
    WHEN status = 'pending' THEN NULL
    WHEN confirmed_at IS NULL
      THEN COALESCE(
        CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
             ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      )
    WHEN instr(confirmed_at, 'T') > 0 THEN confirmed_at
    ELSE strftime('%Y-%m-%dT%H:%M:%fZ', confirmed_at)
  END,
  CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END
FROM newsletter_signups;

DROP TABLE newsletter_signups;
ALTER TABLE newsletter_signups_new RENAME TO newsletter_signups;
CREATE INDEX newsletter_signups_status_idx ON newsletter_signups(status);

-- 4. E-mail de login com comparação sem caixa também no banco.
CREATE TABLE customer_login_tokens_new (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL COLLATE NOCASE,
  whatsapp text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt','en')),
  expires_at text NOT NULL,
  used_at text,
  created_at text NOT NULL
);
INSERT INTO customer_login_tokens_new
  (id,token_hash,email,whatsapp,lang,expires_at,used_at,created_at)
SELECT id,token_hash,email,whatsapp,lang,expires_at,used_at,created_at
FROM customer_login_tokens;
DROP TABLE customer_login_tokens;
ALTER TABLE customer_login_tokens_new RENAME TO customer_login_tokens;
CREATE INDEX customer_login_tokens_email_idx
  ON customer_login_tokens(email, created_at);
CREATE INDEX customer_login_tokens_expires_idx
  ON customer_login_tokens(expires_at);

-- 5. Sessões de cliente: índice para o expurgo por validade.
CREATE INDEX customer_sessions_expires_idx ON customer_sessions(expires_at);

-- 6. Catálogo sai do banco: o preço, nome e disponibilidade vivem no código.
--    O banco guarda somente os dados operacionais da embalagem por slug.
CREATE TABLE product_packages (
  slug text PRIMARY KEY,
  weight_g integer CHECK (weight_g IS NULL OR weight_g > 0),
  width_cm integer CHECK (width_cm IS NULL OR width_cm > 0),
  height_cm integer CHECK (height_cm IS NULL OR height_cm > 0),
  length_cm integer CHECK (length_cm IS NULL OR length_cm > 0),
  package_verified integer NOT NULL DEFAULT 0
    CHECK (package_verified IN (0, 1)),
  CHECK (
    package_verified = 0
    OR (weight_g IS NOT NULL AND width_cm IS NOT NULL
        AND height_cm IS NOT NULL AND length_cm IS NOT NULL)
  )
);

INSERT OR REPLACE INTO product_packages
  (slug, weight_g, width_cm, height_cm, length_cm, package_verified)
SELECT p.slug, v.weight_g, v.width_cm, v.height_cm, v.length_cm, v.package_verified
FROM products p
JOIN variants v ON v.product_id = p.id;

DROP TABLE variants;
DROP TABLE products;

-- 7. Envios: referência do pedido como FK, etiqueta única por ambiente e
--    datas ISO. Registros sem pedido não têm mais como existir.
DELETE FROM shipments
WHERE reference NOT IN (SELECT reference FROM orders);

CREATE TABLE shipments_new (
  reference text PRIMARY KEY REFERENCES orders(reference) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment IN ('sandbox','production')),
  melhor_envio_id text,
  status text NOT NULL,
  tracking text,
  price_cents integer CHECK (price_cents IS NULL OR price_cents >= 0),
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  service_id text,
  quote_cents integer CHECK (quote_cents IS NULL OR quote_cents >= 0),
  cost_diff_cents integer,
  cart_expires_at text,
  UNIQUE (environment, melhor_envio_id)
);

-- Preserva o ambiente dos eventos antigos quando há envio correspondente.
ALTER TABLE shipment_events ADD COLUMN environment text;
UPDATE shipment_events
SET environment = (
  SELECT s.environment
  FROM shipments s
  WHERE s.melhor_envio_id = shipment_events.external_id
  ORDER BY s.updated_at DESC
  LIMIT 1
);

INSERT INTO shipments_new (
  reference,environment,melhor_envio_id,status,tracking,price_cents,
  created_at,updated_at,service_id,quote_cents,cost_diff_cents,cart_expires_at
)
SELECT
  reference,environment,melhor_envio_id,status,tracking,price_cents,
  CASE WHEN instr(created_at, 'T') > 0 THEN created_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) END,
  CASE WHEN instr(updated_at, 'T') > 0 THEN updated_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) END,
  service_id,quote_cents,cost_diff_cents,
  CASE WHEN cart_expires_at IS NULL THEN NULL
       WHEN instr(cart_expires_at, 'T') > 0 THEN cart_expires_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', cart_expires_at) END
FROM shipments;

DROP TABLE shipments;
ALTER TABLE shipments_new RENAME TO shipments;

CREATE TABLE shipment_events_new (
  id integer PRIMARY KEY,
  environment text CHECK (environment IS NULL OR environment IN ('sandbox','production')),
  external_id text NOT NULL,
  event text NOT NULL,
  status text,
  payload text NOT NULL,
  payload_hash text NOT NULL UNIQUE,
  received_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO shipment_events_new
  (id,environment,external_id,event,status,payload,payload_hash,received_at)
SELECT
  id,environment,external_id,event,status,payload,payload_hash,
  CASE WHEN instr(received_at, 'T') > 0 THEN received_at
       ELSE strftime('%Y-%m-%dT%H:%M:%fZ', received_at) END
FROM shipment_events;

DROP TABLE shipment_events;
ALTER TABLE shipment_events_new RENAME TO shipment_events;
CREATE INDEX shipment_events_external_idx
  ON shipment_events(environment, external_id);
