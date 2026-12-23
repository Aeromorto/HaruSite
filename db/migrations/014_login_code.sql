-- Código de 6 dígitos no mesmo e-mail do link de acesso: entra no aparelho
-- onde a compra está, mesmo que o e-mail seja aberto em outro.
ALTER TABLE customer_login_tokens ADD COLUMN code_hash text;
ALTER TABLE customer_login_tokens ADD COLUMN code_expires_at text;
ALTER TABLE customer_login_tokens ADD COLUMN code_attempts integer NOT NULL DEFAULT 0;
