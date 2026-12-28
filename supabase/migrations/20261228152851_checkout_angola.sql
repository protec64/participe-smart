-- Checkout passa a usar Angola: províncias de Angola e moeda Kwanza (AOA).

-- 1) Moeda: primeiro libertar a regra antiga, depois converter as encomendas existentes.
-- A conversão corre antes de mexer nas províncias para não revalidar a regra antiga de províncias.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_currency_check;
UPDATE public.orders SET currency = 'AOA' WHERE currency <> 'AOA';
ALTER TABLE public.orders ALTER COLUMN currency SET DEFAULT 'AOA';
ALTER TABLE public.orders ADD CONSTRAINT orders_currency_check CHECK (currency = 'AOA') NOT VALID;

-- 2) Províncias aceites. As de Angola para as novas encomendas e as de Moçambique mantidas
-- para que as encomendas antigas continuem a poder ser actualizadas (estado, pagamento, etc.).
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_province_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_province_check CHECK (province = ANY (ARRAY[
  'Bengo', 'Benguela', 'Bié', 'Cabinda', 'Cuando Cubango', 'Cuanza Norte', 'Cuanza Sul', 'Cunene',
  'Huambo', 'Huíla', 'Luanda', 'Lunda Norte', 'Lunda Sul', 'Malanje', 'Moxico', 'Namibe', 'Uíge', 'Zaire',
  'Cidade de Maputo', 'Província de Maputo', 'Gaza', 'Inhambane', 'Sofala', 'Manica', 'Tete', 'Zambézia', 'Nampula', 'Cabo Delgado', 'Niassa'
])) NOT VALID;

-- 3) Nome da loja por omissão.
ALTER TABLE public.checkout_settings ALTER COLUMN store_name SET DEFAULT 'Loja Angola';
UPDATE public.checkout_settings SET store_name = 'Loja Angola' WHERE store_name = 'Loja Moçambique';
