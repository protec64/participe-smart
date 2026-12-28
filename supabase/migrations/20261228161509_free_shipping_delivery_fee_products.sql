-- Metodo de entrega sem custo, exclusivo dos 3 produtos de taxa de entrega (legacy_id 6, 7 e 8)
INSERT INTO shipping_methods (name, price_cents, estimated_days, provinces, nationwide, active, product_legacy_ids)
SELECT 'Sem entrega', 0, 'Sem entrega fisica', ARRAY[]::text[], true, true, ARRAY[6,7,8]
WHERE NOT EXISTS (
  SELECT 1 FROM shipping_methods
  WHERE product_legacy_ids = ARRAY[6,7,8]
);
