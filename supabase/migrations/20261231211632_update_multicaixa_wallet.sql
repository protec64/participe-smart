-- Actualiza a carteira MULTICAIXA Express (eXpresse) usada no checkout.
-- Passa a mostrar o número 947031752 e titular Antonio L. ao cliente na página de pagamento.
UPDATE public.checkout_settings
SET payment_wallets = jsonb_set(
  coalesce(payment_wallets, '{}'::jsonb),
  '{multicaxia}',
  jsonb_build_object('number', '947031752', 'holder', 'Antonio L.'),
  true
)
WHERE id = 1;
