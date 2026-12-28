-- Define o nome dos 3 produtos de taxa de entrega (legacy_id 6, 7 e 8)
UPDATE checkout_products
SET name = 'Taxa de entrega',
    updated_at = now()
WHERE legacy_id IN (6, 7, 8);
