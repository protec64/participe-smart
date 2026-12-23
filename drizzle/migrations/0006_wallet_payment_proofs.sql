ALTER TABLE public.checkout_settings
  ADD COLUMN payment_wallets jsonb NOT NULL DEFAULT '{"mpesa":{"number":"848560056","holder":"Silva Arnaldo Manuel"},"emola":{"number":"860287085","holder":"Michael Domingos Tarige"},"mkesh":{"number":"835131337","holder":"Michael Domingos Tarige"}}'::jsonb,
  ADD COLUMN seller_notice text NOT NULL DEFAULT '';
ALTER TABLE public.checkout_settings
  ADD CONSTRAINT checkout_settings_payment_wallets_check CHECK (jsonb_typeof(payment_wallets) = 'object'),
  ADD CONSTRAINT checkout_settings_seller_notice_check CHECK (length(seller_notice) <= 500);
GRANT SELECT (payment_wallets, seller_notice), UPDATE (payment_wallets, seller_notice) ON public.checkout_settings TO authenticated;

ALTER TABLE public.orders DROP CONSTRAINT orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status = ANY (ARRAY['awaiting_payment','proof_review','proof_rejected','in_service','paid','preparing','shipped','delivered','cancelled']));

CREATE TABLE public.payment_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  wallet text NOT NULL CHECK (wallet IN ('M-Pesa','e-Mola','mKesh')),
  storage_path text NOT NULL UNIQUE CHECK (length(storage_path) <= 200),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  status text NOT NULL DEFAULT 'in_review' CHECK (status IN ('in_review','confirmed','rejected','resubmit_requested')),
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX payment_proofs_order_idx ON public.payment_proofs (order_id, created_at DESC);
CREATE UNIQUE INDEX payment_proofs_one_in_review ON public.payment_proofs (order_id) WHERE status = 'in_review';
GRANT SELECT ON public.payment_proofs TO authenticated;
GRANT ALL ON public.payment_proofs TO service_role;
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_read ON public.payment_proofs FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- Sending a proof never confirms a payment: it only moves the order to "proof_review".
CREATE FUNCTION public.submit_payment_proof(p_hash text, p_wallet text, p_path text, p_mime text, p_size integer)
RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare o public.orders; previous text; begin
 select * into o from public.orders where capability_hash=p_hash for update;
 if not found or o.deleted_at is not null then raise exception 'Encomenda não encontrada'; end if;
 if o.paid_at is not null then raise exception 'Pagamento já confirmado'; end if;
 if o.status not in ('awaiting_payment','in_service','proof_rejected') then raise exception 'Esta encomenda não aceita comprovativos neste momento'; end if;
 if left(p_path, 37) <> o.id::text || '/' then raise exception 'Ficheiro inválido'; end if;
 update public.payment_proofs set status='resubmit_requested', updated_at=now() where order_id=o.id and status='in_review';
 insert into public.payment_proofs(order_id,wallet,storage_path,mime_type,size_bytes) values(o.id,p_wallet,p_path,p_mime,p_size);
 previous:=o.status;
 update public.orders set status='proof_review', updated_at=now() where id=o.id returning * into o;
 insert into public.order_history(order_id,old_status,new_status,note) values(o.id,previous,'proof_review','Comprovativo enviado pelo cliente (' || p_wallet || '); pagamento por confirmar');
 return o; end $function$;
REVOKE ALL ON FUNCTION public.submit_payment_proof(text,text,text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_payment_proof(text,text,text,text,integer) TO service_role;

CREATE FUNCTION public.review_payment_proof(p_order uuid, p_decision text)
RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare o public.orders; begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Acesso não autorizado'; end if;
 if p_decision not in ('reject','resubmit') then raise exception 'Decisão inválida'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.deleted_at is not null then raise exception 'Encomenda não encontrada'; end if;
 if o.paid_at is not null then raise exception 'Pagamento já confirmado'; end if;
 if o.status<>'proof_review' then raise exception 'Não há comprovativo em análise nesta encomenda'; end if;
 update public.payment_proofs set status=case when p_decision='reject' then 'rejected' else 'resubmit_requested' end, reviewed_at=now(), reviewed_by=auth.uid(), updated_at=now() where order_id=o.id and status='in_review';
 update public.orders set status=case when p_decision='reject' then 'proof_rejected' else 'awaiting_payment' end, updated_at=now() where id=o.id returning * into o;
 insert into public.order_history(order_id,old_status,new_status,actor_id,note) values(o.id,'proof_review',o.status,auth.uid(),case when p_decision='reject' then 'Comprovativo recusado pelo administrador' else 'Novo comprovativo solicitado pelo administrador' end);
 return o; end $function$;
REVOKE ALL ON FUNCTION public.review_payment_proof(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_payment_proof(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.confirm_order_payment(p_order uuid, p_expected_total integer, p_method text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o public.orders; proof_wallet text; begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Acesso não autorizado'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.deleted_at is not null then raise exception 'Encomenda não encontrada'; end if;
 if o.paid_at is not null then raise exception 'Pagamento já confirmado'; end if;
 if o.status='cancelled' then raise exception 'Encomenda cancelada'; end if;
 if o.total_cents<>p_expected_total then raise exception 'O valor da encomenda mudou. Actualize a página e confirme de novo'; end if;
 select wallet into proof_wallet from public.payment_proofs where order_id=p_order and status='in_review';
 o:=public.change_order_status(p_order,'paid',true);
 update public.payment_proofs set status='confirmed', reviewed_at=now(), reviewed_by=auth.uid(), updated_at=now() where order_id=p_order and status='in_review';
 update public.orders set payment_method=coalesce(nullif(btrim(coalesce(p_method,'')),''),proof_wallet),payment_reference=nullif(left(btrim(coalesce(p_reference,'')),100),''),updated_at=now() where id=p_order returning * into o;
 return o; end $function$;

CREATE OR REPLACE FUNCTION public.create_manual_order(p_hash text, p_data jsonb)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare result public.orders; p public.checkout_products; s public.shipping_methods; cfg public.checkout_settings; c public.checkout_consents; begin
 perform pg_advisory_xact_lock(hashtextextended(p_hash,0)); select * into result from public.orders where capability_hash=p_hash; if found then return result; end if;
 select * into cfg from public.checkout_settings where id=1; if not cfg.manual_enabled then raise exception 'Checkout ainda não disponível'; end if;
 select * into p from public.checkout_products where id=(p_data->>'product_id')::uuid and active and deleted_at is null and price_cents is not null; if not found then raise exception 'Produto ainda não disponível'; end if;
 select * into s from public.shipping_methods where id=(p_data->>'shipping_id')::uuid and active and deleted_at is null and (nationwide or (p_data->>'province')=any(provinces)) and (product_legacy_ids is null or p.legacy_id=any(product_legacy_ids)); if not found then raise exception 'Entrega não disponível nesta província'; end if;
 if p.price_cents<>(p_data->>'expected_unit')::int or s.price_cents<>(p_data->>'expected_shipping')::int then raise exception 'Valores alterados. Reveja o resumo'; end if;
 select * into c from public.checkout_consents where capability_hash=p_hash; if not found then raise exception 'Registo de privacidade em falta'; end if;
 insert into public.orders(capability_hash,consent_id,customer_name,phone,email,province,city,neighbourhood,street,house_number,reference_point,notes,product_id,product_name,product_image,quantity,unit_price_cents,shipping_id,shipping_name,shipping_cents,total_cents,utm,fbclid,fbp,fbc,advertising_at_order,source_url,client_user_agent,client_ip,matching_at_order) values(p_hash,c.id,p_data->>'customer_name',p_data->>'phone',nullif(p_data->>'email',''),p_data->>'province',p_data->>'city',p_data->>'neighbourhood',coalesce(p_data->>'street',''),coalesce(p_data->>'house_number',''),p_data->>'reference_point',coalesce(p_data->>'notes',''),p.id,p.name,p.image_url,(p_data->>'quantity')::int,p.price_cents,s.id,s.name,s.price_cents,p.price_cents*(p_data->>'quantity')::int+s.price_cents,case when c.advertising then coalesce(p_data->'utm','{}') else '{}' end,case when c.advertising then p_data->>'fbclid' end,case when c.advertising then p_data->>'fbp' end,case when c.advertising then p_data->>'fbc' end,c.advertising,p_data->>'source_url',p_data->>'client_user_agent',case when c.advertising then p_data->>'client_ip' end,c.advertising and c.advertising_explicit) returning * into result;
 insert into public.order_history(order_id,new_status,note) values(result.id,'awaiting_payment','Encomenda registada; pagamento não confirmado');
 insert into public.meta_events(order_id,event_name,event_id,state) values(result.id,'Lead','lead_'||result.id,case when c.advertising then 'pending' else 'blocked' end); return result; end $function$;