-- Cartas (newsletter) com dupla confirmação. O e-mail só entra na lista depois
-- que a pessoa clica no link enviado por e-mail; sem token válido fica pendente.
-- token é opaco e trocado a cada novo pedido de inscrição.
CREATE TABLE newsletter_signups (
  id text PRIMARY KEY,
  email text NOT NULL COLLATE NOCASE UNIQUE,
  lang text NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt','en')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','unsubscribed')),
  token text NOT NULL UNIQUE,
  created_at text NOT NULL DEFAULT (datetime('now')),
  confirmed_at text,
  updated_at text NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX newsletter_signups_token_idx ON newsletter_signups(token);
CREATE INDEX newsletter_signups_status_idx ON newsletter_signups(status);
