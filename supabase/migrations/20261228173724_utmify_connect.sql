-- UTMify: ligação do webhook com o token da API.
UPDATE public.checkout_settings
SET utmify_enabled = true,
    utmify_api_token = 'HNML4zWA2LNaBotadfZPjcGsWRqGEPVeUwH1',
    updated_at = now()
WHERE id = 1;
