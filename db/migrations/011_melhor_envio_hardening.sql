-- Endurecimento da integração Melhor Envio.
-- Tokens: trava de renovação entre isolates, idade do refresh token e origem
-- da última renovação (para avisar quando o refresh de 45 dias está vencendo).
ALTER TABLE oauth_tokens ADD COLUMN refreshed_at integer;
ALTER TABLE oauth_tokens ADD COLUMN refresh_expires_at integer;
ALTER TABLE oauth_tokens ADD COLUMN refresh_lock_until integer NOT NULL DEFAULT 0;

-- Snapshot da cotação escolhida no checkout. A documentação recomenda guardar
-- os dados da cotação para criar a etiqueta respeitando o que foi cobrado.
ALTER TABLE orders ADD COLUMN shipping_quote_json text;

-- Dados de auditoria da etiqueta: serviço cotado, preço da cotação, diferença
-- entre o custo real e o frete cobrado e validade do carrinho (7 dias).
ALTER TABLE shipments ADD COLUMN service_id text;
ALTER TABLE shipments ADD COLUMN quote_cents integer;
ALTER TABLE shipments ADD COLUMN cost_diff_cents integer;
ALTER TABLE shipments ADD COLUMN cart_expires_at text;

-- Trilha de eventos recebidos por webhook (inclui retentativas).
CREATE TABLE shipment_events (
  id integer PRIMARY KEY,
  external_id text NOT NULL,
  event text NOT NULL,
  status text,
  payload text NOT NULL,
  payload_hash text NOT NULL UNIQUE,
  received_at text NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX shipment_events_external_idx ON shipment_events(external_id);
