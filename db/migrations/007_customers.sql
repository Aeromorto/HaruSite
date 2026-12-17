-- Conta sem senha: link de acesso por e-mail (uso único), sessão em cookie
-- HttpOnly, perfil e carrinho salvos no servidor. Tokens só ficam em hash.
CREATE TABLE customers (
  id text PRIMARY KEY,
  email text NOT NULL COLLATE NOCASE UNIQUE,
  name text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  address_json text NOT NULL DEFAULT '{}',
  created_at text NOT NULL,
  updated_at text NOT NULL
);

CREATE TABLE customer_login_tokens (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  whatsapp text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt','en')),
  expires_at text NOT NULL,
  used_at text,
  created_at text NOT NULL
);

CREATE INDEX customer_login_tokens_email_idx ON customer_login_tokens(email, created_at);
CREATE INDEX customer_login_tokens_expires_idx ON customer_login_tokens(expires_at);

CREATE TABLE customer_sessions (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  customer_id text NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  created_at text NOT NULL,
  expires_at text NOT NULL,
  last_seen_at text NOT NULL
);

CREATE INDEX customer_sessions_customer_idx ON customer_sessions(customer_id);

CREATE TABLE customer_carts (
  customer_id text PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
  items_json text NOT NULL DEFAULT '[]',
  updated_at text NOT NULL
);

ALTER TABLE orders ADD COLUMN customer_id text;
CREATE INDEX orders_customer_id_idx ON orders(customer_id);
