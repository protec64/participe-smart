-- Tres produtos novos que nao pedem morada de entrega.
-- Cada um tem o seu proprio metodo de entrega com a taxa indicada pela loja.

-- 1. Permitir catalogos com mais de 5 produtos.
ALTER TABLE checkout_products DROP CONSTRAINT IF EXISTS checkout_products_legacy_id_check;
ALTER TABLE checkout_products ADD CONSTRAINT checkout_products_legacy_id_check CHECK (legacy_id >= 1 AND legacy_id <= 20);

ALTER TABLE shipping_methods DROP CONSTRAINT IF EXISTS shipping_product_scope;
ALTER TABLE shipping_methods ADD CONSTRAINT shipping_product_scope CHECK (
  product_legacy_ids IS NULL
  OR (cardinality(product_legacy_ids) > 0
      AND product_legacy_ids <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]
      AND array_position(product_legacy_ids, NULL) IS NULL)
);

-- 2. Marcar no catalogo quais os produtos que nao pedem endereco de entrega.
ALTER TABLE checkout_products ADD COLUMN IF NOT EXISTS requires_address boolean NOT NULL DEFAULT true;

-- 3. Criar os tres produtos (nomes e precos a completar pelo lojista).
INSERT INTO checkout_products (legacy_id, name, description, image_url, price_cents, active, requires_address)
VALUES
  (6, 'Produto 6', '', '', NULL, false, false),
  (7, 'Produto 7', '', '', NULL, false, false),
  (8, 'Produto 8', '', '', NULL, false, false)
ON CONFLICT (legacy_id) DO UPDATE SET requires_address = false;

-- 4. Metodos de entrega com as tres taxas, um por produto.
INSERT INTO shipping_methods (name, price_cents, estimated_days, provinces, nationwide, active, product_legacy_ids)
SELECT v.name, v.price_cents, '2 a 5 dias', ARRAY[]::text[], true, true, ARRAY[v.legacy_id]
FROM (VALUES
  ('Entrega — Produto 6', 457310, 6),
  ('Entrega — Produto 7', 483633, 7),
  ('Entrega — Produto 8', 570615, 8)
) AS v(name, price_cents, legacy_id)
WHERE NOT EXISTS (
  SELECT 1 FROM shipping_methods s WHERE s.name = v.name AND s.deleted_at IS NULL
);
