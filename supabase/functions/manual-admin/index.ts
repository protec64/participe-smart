import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { adminClient, corsHeaders, response } from '../_shared/manual.ts';
import { ORDER_EVENTS, sendMeta, sendSiteEvents, processDueMetaEvents, testMetaConnection } from '../_shared/meta.ts';
import { sendUtmifyOrder, sendUtmifyTestOrder } from '../_shared/utmify.ts';

const statuses = ['awaiting_payment', 'in_service', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled'] as const;
const methods = ['M-Pesa', 'e-Mola', 'mKesh', 'MULTICAIXA Express', 'Transferência bancária', 'Outro'] as const;
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status'), order_id: z.string().uuid(), status: z.enum(statuses), confirm: z.boolean().default(false) }),
  z.object({ action: z.literal('confirm_payment'), order_id: z.string().uuid(), expected_total: z.number().int().min(0), method: z.enum(methods).optional(), reference: z.string().trim().max(100).optional() }),
  z.object({ action: z.literal('review_proof'), order_id: z.string().uuid(), decision: z.enum(['reject', 'resubmit']) }),
  z.object({ action: z.literal('proof_link'), proof_id: z.string().uuid() }),
  z.object({ action: z.literal('retry'), order_id: z.string().uuid(), event_name: z.enum(ORDER_EVENTS) }),
  z.object({ action: z.literal('retry_site'), event_row_id: z.string().uuid() }),
  z.object({ action: z.literal('test_connection') }),
  z.object({ action: z.literal('utmify_test') }),
  z.object({ action: z.literal('utmify_resend_last') }),
  z.object({ action: z.literal('process_queue') }),
]);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return response({ error: 'Método não permitido' }, 405);
  try {
    // Every action here is reserved to signed-in administrators, checked against the protected roles table.
    const authorization = req.headers.get('Authorization') ?? ''; if (!authorization.startsWith('Bearer ')) return response({ error: 'Inicie sessão' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await client.auth.getUser(); if (authError || !user) return response({ error: 'Sessão inválida' }, 401);
    const { data: allowed, error: roleError } = await client.rpc('has_role', { _user_id: user.id, _role: 'admin' }); if (roleError || !allowed) return response({ error: 'Acesso reservado a administradores' }, 403);
    const parsed = schema.safeParse(await req.json()); if (!parsed.success) return response({ error: 'Dados inválidos' }, 400); const b = parsed.data;

    if (b.action === 'status') {
      const { data: o, error } = await client.rpc('change_order_status', { p_order: b.order_id, p_status: b.status, p_confirm: b.confirm }); if (error) return response({ error: error.message }, 400);
      // Moving the order to paid/preparing/shipped/delivered or cancelling must reach UTMify as well.
      const utmify = await sendUtmifyOrder(adminClient(), o.id).catch(() => null);
      return response({ ok: true, meta: b.status === 'paid' ? await sendMeta(o.id, 'Purchase') : null, utmify });
    }
    if (b.action === 'confirm_payment') {
      // The payment and its pending Purchase event are committed together in the database; the send comes after.
      const { data: o, error } = await client.rpc('confirm_order_payment', { p_order: b.order_id, p_expected_total: b.expected_total, p_method: b.method ?? null, p_reference: b.reference ?? null });
      if (error) return response({ error: error.message }, 400);
      const utmify = await sendUtmifyOrder(adminClient(), o.id).catch(() => null);
      return response({ ok: true, order: { id: o.id, paid_at: o.paid_at, status: o.status }, meta: await sendMeta(o.id, 'Purchase'), utmify });
    }
    if (b.action === 'review_proof') {
      // Refusing a proof or asking for a new one never touches the payment or the Purchase event.
      const { data: o, error } = await client.rpc('review_payment_proof', { p_order: b.order_id, p_decision: b.decision });
      if (error) return response({ error: error.message }, 400);
      return response({ ok: true, order: { id: o.id, status: o.status } });
    }
    if (b.action === 'proof_link') {
      // Proofs live in private storage; an administrator gets a link that expires in five minutes.
      const db = adminClient();
      const { data: proof } = await db.from('payment_proofs').select('storage_path,mime_type').eq('id', b.proof_id).maybeSingle();
      if (!proof) return response({ error: 'Comprovativo não encontrado' }, 404);
      const files = db.storage.from('payment-proofs');
      const [view, download] = await Promise.all([files.createSignedUrl(proof.storage_path, 300), files.createSignedUrl(proof.storage_path, 300, { download: true })]);
      if (!view.data || !download.data) return response({ error: 'Não foi possível abrir o comprovativo' }, 400);
      return response({ ok: true, view_url: view.data.signedUrl, download_url: download.data.signedUrl, mime_type: proof.mime_type });
    }
    if (b.action === 'retry') return response({ ok: true, meta: await sendMeta(b.order_id, b.event_name) });
    if (b.action === 'retry_site') {
      const { data: row } = await adminClient().from('meta_site_events').select('id,state').eq('id', b.event_row_id).maybeSingle();
      if (!row || !['pending', 'failed'].includes(row.state)) return response({ error: 'Este evento não pode ser reenviado' }, 400);
      return response({ ok: true, meta: await sendSiteEvents([row.id]) });
    }
    if (b.action === 'test_connection') return response({ ok: true, connection: await testMetaConnection() });
    if (b.action === 'utmify_test') return response({ ok: true, utmify: await sendUtmifyTestOrder(adminClient()) });
    if (b.action === 'utmify_resend_last') {
      // Reenvio forçado da última encomenda paga (ignora o marcador para não duplicar em envios automáticos).
      const db = adminClient();
      const { data: last, error } = await db
        .from('orders')
        .select('id,order_number,paid_at')
        .not('paid_at', 'is', null)
        .is('deleted_at', null)
        .eq('is_test', false)
        .order('paid_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return response({ error: error.message }, 400);
      if (!last) return response({ error: 'Não encontrei nenhuma encomenda paga para reenviar.' }, 400);
      const utmify = await sendUtmifyOrder(db, last.id, { force: true });
      return response({ ok: true, utmify, order: { id: last.id, order_number: last.order_number, paid_at: last.paid_at } });
    }
    return response({ ok: true, queue: await processDueMetaEvents(25) });
  } catch { return response({ error: 'Não foi possível concluir a operação' }, 500); }
});
