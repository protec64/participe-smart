-- Define o valor dos 3 produtos de taxa de entrega (legacy_id 6, 7 e 8)
UPDATE checkout_products
SET price_cents = CASE legacy_id
    WHEN 6 THEN 457310
    WHEN 7 THEN 483633
    WHEN 8 THEN 570615
  END,
  active = true,
  updated_at = now()
WHERE legacy_id IN (6, 7, 8);
