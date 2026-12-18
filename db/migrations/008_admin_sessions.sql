-- Sessões administrativas revogáveis e limitador de taxa persistente.
-- O cookie carrega apenas o token opaco; no banco fica somente o hash SHA-256.
CREATE TABLE admin_sessions (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  expires_at text NOT NULL,
  created_at text NOT NULL
);

CREATE INDEX admin_sessions_expires_idx ON admin_sessions(expires_at);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at integer NOT NULL
);
