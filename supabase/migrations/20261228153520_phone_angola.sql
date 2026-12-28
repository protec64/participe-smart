-- Telefone angolano: a constraint ainda validava o formato moçambicano (258).
-- 1) Remove a constraint antiga para poder normalizar as encomendas já existentes.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_phone_check;

-- 2) Formato antigo 2588xxxxxxx (12 digitos) -> 2449xxxxxxx (12 digitos).
UPDATE public.orders
   SET phone = '2449' || right(phone, 8)
 WHERE phone ~ '^2588[0-9]{8}$';

-- 3) Qualquer numero residual fora do formato angolano (extrai digitos e usa os ultimos 8).
UPDATE public.orders
   SET phone = '2449' || right(regexp_replace(phone, '\D', '', 'g'), 8)
 WHERE phone !~ '^2449[0-9]{8}$';

-- 4) Passa a exigir apenas o formato angolano.
ALTER TABLE public.orders ADD CONSTRAINT orders_phone_check CHECK (phone ~ '^2449[0-9]{8}$');
