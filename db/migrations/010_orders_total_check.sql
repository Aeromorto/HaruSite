-- Garante no banco que o total do pedido é sempre subtotal + frete - desconto.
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
