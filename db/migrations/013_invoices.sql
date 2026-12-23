-- Notas fiscais (NF-e modelo 55) emitidas pelo NFelo.
-- Uma nota por pedido e ambiente (2 = homologação, 1 = produção). Uma nota
-- cancelada ou recusada continua na linha; reemitir reaproveita a mesma linha.
CREATE TABLE invoices (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders(id),
  ambiente integer NOT NULL CHECK (ambiente IN (1, 2)),
  idempotency_key text NOT NULL,
  nfelo_id text UNIQUE,
  status text NOT NULL DEFAULT 'queued',
  serie integer,
  number integer,
  access_key text,
  protocol text,
  c_stat text,
  x_motivo text,
  buyer_document text NOT NULL,
  issued_at text,
  created_at text NOT NULL,
  updated_at text NOT NULL,
  UNIQUE (order_id, ambiente)
);

-- Eventos do webhook; o id `evt_…` evita aplicar a mesma entrega duas vezes.
CREATE TABLE invoice_events (
  event_id text PRIMARY KEY,
  type text NOT NULL,
  nfelo_id text,
  payload text NOT NULL,
  received_at text NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX invoice_events_nfelo_idx ON invoice_events(nfelo_id);
