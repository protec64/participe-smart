-- UTMify: ligação do checkout ao webhook de encomendas.
ALTER TABLE public.checkout_settings
  ADD COLUMN IF NOT EXISTS utmify_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS utmify_api_token text NOT NULL DEFAULT '';

ALTER TABLE public.checkout_settings DROP CONSTRAINT IF EXISTS checkout_settings_utmify_api_token_check;
ALTER TABLE public.checkout_settings
  ADD CONSTRAINT checkout_settings_utmify_api_token_check CHECK (length(utmify_api_token) <= 500);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS utmify_created_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS utmify_paid_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS utmify_refused_at timestamp with time zone;
