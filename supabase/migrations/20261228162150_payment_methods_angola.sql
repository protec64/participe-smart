-- Formas de pagamento para Angola: MULTICAIXA Express e Transferencia bancaria.
-- Os valores antigos sao mantidos nas regras para nao invalidar encomendas/comprovativos ja registados.

ALTER TABLE payment_proofs DROP CONSTRAINT IF EXISTS payment_proofs_wallet_check;
ALTER TABLE payment_proofs ADD CONSTRAINT payment_proofs_wallet_check
  CHECK (wallet = ANY (ARRAY['M-Pesa','e-Mola','mKesh','MULTICAIXA Express','Transferência bancária']::text[]));

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IS NULL OR payment_method = ANY (ARRAY['M-Pesa','e-Mola','mKesh','MULTICAIXA Express','Transferência bancária','Outro']::text[]));

UPDATE checkout_settings
SET payment_wallets = jsonb_build_object(
      'multicaxia', jsonb_build_object('number', '946119156', 'holder', 'Maurício C.'),
      'transferencia', jsonb_build_object('number', '0005.0000.1490.5813.1011.5', 'holder', 'Maurício Caveto Sanbuanda Calembe')
    ),
    updated_at = now()
WHERE id = 1;
