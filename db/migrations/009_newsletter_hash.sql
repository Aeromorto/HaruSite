-- Tokens de confirmação das Cartas passam a ser armazenados só em hash
-- SHA-256 com expiração. Links pendentes antigos deixam de valer (o e-mail
-- pode pedir uma nova inscrição); inscrições confirmadas são preservadas.
CREATE TABLE newsletter_signups_new (
  id text PRIMARY KEY,
  email text NOT NULL COLLATE NOCASE UNIQUE,
  lang text NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt','en')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','unsubscribed')),
  token_hash text UNIQUE,
  expires_at text,
  created_at text NOT NULL DEFAULT (datetime('now')),
  confirmed_at text,
  updated_at text NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO newsletter_signups_new (id,email,lang,status,created_at,confirmed_at,updated_at)
  SELECT id,email,lang,status,created_at,confirmed_at,updated_at FROM newsletter_signups;

DROP TABLE newsletter_signups;
ALTER TABLE newsletter_signups_new RENAME TO newsletter_signups;

CREATE INDEX newsletter_signups_token_hash_idx ON newsletter_signups(token_hash);
CREATE INDEX newsletter_signups_status_idx ON newsletter_signups(status);
