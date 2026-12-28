import { z } from 'npm:zod@3';
import { adminClient, corsHeaders, response, hash, provinces, receipt } from '../_shared/manual.ts';
import { PROOF_BUCKET, MAX_PROOF_BYTES, WALLETS, PROOF_TYPES, PROOF_OPEN, readWallets, sniffProof, proofPathValid, type WalletId, type ProofMime } from './proof.ts';
import { SITE_EVENTS, sendMeta, sendSiteEvents, processDueMetaEvents } from '../_shared/meta.ts';
import { sendUtmifyOrder } from '../_shared/utmify.ts';

const NOTICE_VERSION = 'mz-checkout-v2';
const NOTICE = 'Publicidade Meta: visitas a páginas, visualização de conteúdo, início de checkout, encomenda, contacto e pagamento confirmado, com navegador, endereço IP e identificadores de atribuição. Activa por omissão fora das regiões que exigem consentimento prévio; telemóvel, e-mail, nome e localidade só com aceitação explícita. Pode recusar em Definições de cookies.';

const short = z.string().trim().max(100);
const base = z.object({ capability: z.string().uuid() });
const choices = { advertising: z.boolean(), explicit: z.boolean().default(false), analytics: z.boolean().default(false), gpc: z.boolean().default(false) };
const consent = base.extend({ action: z.literal('consent'), ...choices });
const identifiers = { user_agent: z.string().max(500).optional(), fbp: z.string().max(300).optional(), fbc: z.string().max(300).optional() };
// Kept for pages published before the site-wide tracker existed.
const visit = base.extend({ action: z.literal('visit'), visitor_id: z.string().uuid(), event_id: z.string().uuid(), kind: z.enum(['PageView', 'InitiateCheckout']), product_id: z.string().uuid(), source_url: z.string().url().max(500), ...identifiers });
// "capability" is the visitor's opaque device identifier: it keys the visitor's permission record.
const track = base.extend({ action: z.literal('track'), ...choices, events: z.array(z.object({ name: z.enum(SITE_EVENTS), event_id: z.string().uuid() })).max(3).default([]), source_url: z.string().url().max(500), page_title: z.string().trim().max(250).optional(), page_category: z.string().trim().max(60).optional(), product_legacy_id: z.number().int().min(1).max(20).optional(), checkout: z.boolean().default(false), ...identifiers });
const order = base.extend({ action: z.literal('create'), user_agent: z.string().max(500).optional(), data: z.object({ customer_name: short.min(2), phone: z.string().regex(/^2449[0-9]{8}$/), email: z.union([z.string().email().max(255), z.literal('')]), province: z.enum(provinces), city: short.min(2), neighbourhood: short.min(2), street: z.string().trim().max(150), house_number: z.string().trim().max(30), reference_point: z.string().trim().min(3).max(300), notes: z.string().trim().max(1000), product_id: z.string().uuid(), shipping_id: z.string().uuid(), quantity: z.number().int().min(1).max(10), expected_unit: z.number().int().min(0), expected_shipping: z.number().int().min(0), utm: z.record(z.string().max(300)).refine(v => Object.keys(v).length <= 15), fbclid: z.string().max(300).optional(), fbp: z.string().max(300).optional(), fbc: z.string().max(300).optional(), source_url: z.string().url().max(500), website: z.string().max(0) }) });
const walletIds = Object.keys(WALLETS) as [WalletId, ...WalletId[]];
const proofMimes = Object.keys(PROOF_TYPES) as [ProofMime, ...ProofMime[]];
const proofStart = base.extend({ action: z.literal('proof_start'), wallet: z.enum(walletIds), mime: z.enum(proofMimes), size: z.number().int().min(1).max(MAX_PROOF_BYTES) });
const proofSubmit = base.extend({ action: z.literal('proof_submit'), wallet: z.enum(walletIds), path: z.string().max(200) });
const schema = z.discriminatedUnion('action', [consent, visit, track, order, proofStart, proofSubmit, base.extend({ action: z.literal('receipt') }), base.extend({ action: z.literal('contact'), event_id: z.string().uuid() })]);

type Db = ReturnType<typeof adminClient>;
function cleanUrl(url: string) { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; }
function clientIp(req: Request) { return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null; }
// The User-Agent header does not reach this function; the browser passes it in the body.
function userAgent(req: Request, body?: string) { return (body ?? req.headers.get('user-agent') ?? '').slice(0, 500); }

/** Saves the visitor's current permission. The browser's privacy signal always wins. */
async function saveConsent(db: Db, capabilityHash: string, c: { advertising: boolean; explicit: boolean; analytics: boolean; gpc: boolean }) {
  const advertising = c.advertising && !c.gpc; const explicit = advertising && c.explicit; const analytics = c.analytics && !c.gpc;
  const { data: old } = await db.from('checkout_consents').select('accepted_at,advertising').eq('capability_hash', capabilityHash).maybeSingle();
  const now = new Date().toISOString();
  const { data, error } = await db.from('checkout_consents').upsert({ capability_hash: capabilityHash, advertising, advertising_explicit: explicit, analytics, notice_version: NOTICE_VERSION, notice: NOTICE, accepted_at: explicit ? (old?.accepted_at ?? now) : old?.accepted_at, withdrawn_at: advertising ? null : now, updated_at: now }, { onConflict: 'capability_hash' }).select('*').maybeSingle();
  if (error) throw error;
  return data;
}
async function orderEventIds(db: Db, orderId: string) {
  const { data } = await db.from('meta_events').select('event_name,event_id').eq('order_id', orderId);
  return Object.fromEntries((data ?? []).map(e => [e.event_name, e.event_id]));
}

/** What the payment page needs: the receiving wallets, the seller notice and the latest proof. Never customer data. */
async function paymentInfo(db: Db, orderId: string) {
  const [{ data: cfg }, { data: proof }] = await Promise.all([
    db.from('checkout_settings').select('store_name,payment_wallets,seller_notice').eq('id', 1).maybeSingle(),
    db.from('payment_proofs').select('wallet,status,created_at').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return { wallets: readWallets(cfg?.payment_wallets), seller_notice: cfg?.seller_notice ?? '', store_name: cfg?.store_name ?? '', proof: proof ?? null };
}
const PROOF_CLOSED = 'Esta encomenda não aceita comprovativos neste momento';
async function proofOrder(db: Db, capabilityHash: string) {
  const { data: o } = await db.from('orders').select('id,status,paid_at,deleted_at').eq('capability_hash', capabilityHash).maybeSingle();
  if (!o || o.deleted_at) return { error: 'Encomenda não encontrada' };
  if (o.paid_at) return { error: 'Este pedido já está pago.' };
  if (o.status === 'proof_review') return { error: 'O comprovativo enviado está em análise. Aguarde a confirmação da nossa equipa.' };
  if (!PROOF_OPEN.includes(o.status)) return { error: PROOF_CLOSED };
  return { o };
}
/** Reads only the first bytes of the stored file to check what it really is. */
async function firstBytes(db: Db, path: string) {
  const { data: link } = await db.storage.from(PROOF_BUCKET).createSignedUrl(path, 60);
  if (!link) return new Uint8Array();
  const res = await fetch(link.signedUrl, { headers: { Range: 'bytes=0-15' } });
  const reader = res.body?.getReader(); const chunk = await reader?.read(); await reader?.cancel().catch(() => null);
  return chunk?.value ?? new Uint8Array();
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return response({ error: 'Método não permitido' }, 405);
  try {
    if (Number(req.headers.get('content-length')) > 20000) return response({ error: 'Pedido demasiado grande' }, 413);
    const input = schema.safeParse(await req.json()); if (!input.success) return response({ error: 'Verifique os dados introduzidos' }, 400);
    const body = input.data; const db = adminClient(); const capabilityHash = await hash(body.capability);
    const origin = req.headers.get('origin');

    if (body.action === 'consent') { await saveConsent(db, capabilityHash, body); return response({ ok: true }); }

    if (body.action === 'track') {
      if (origin && new URL(body.source_url).origin !== origin) return response({ error: 'Origem inválida' }, 400);
      const c = await saveConsent(db, capabilityHash, body);
      if (!c || !body.events.length) return response({ ok: true });
      // Product name and price always come from the catalogue, never from the browser.
      const product = body.product_legacy_id ? (await db.from('checkout_products').select('id,name,price_cents,is_test,deleted_at').eq('legacy_id', body.product_legacy_id).maybeSingle()).data : null;
      const usable = product && !product.deleted_at ? product : null;
      if (c.analytics && body.checkout && usable) {
        const rows = body.events.filter(e => e.name !== 'ViewContent').map(e => ({ visitor_id: body.capability, event_id: e.event_id, kind: e.name, consent_id: c.id, is_test: usable.is_test }));
        if (rows.length) { const { error } = await db.from('checkout_visits').upsert(rows, { onConflict: 'event_id', ignoreDuplicates: true }); if (error) throw error; }
      }
      if (c.advertising && !usable?.is_test) {
        const events = body.events.filter(e => e.name !== 'InitiateCheckout' || (body.checkout && usable));
        const price = usable && typeof usable.price_cents === 'number' ? usable.price_cents : null;
        const rows = events.map(e => ({ visitor_id: body.capability, consent_id: c.id, event_name: e.name, event_id: e.event_id, client_user_agent: userAgent(req, body.user_agent), client_ip: clientIp(req), fbp: body.fbp ?? null, fbc: body.fbc ?? null, source_url: cleanUrl(body.source_url), product_id: usable?.id ?? null, content_name: e.name === 'PageView' ? null : (usable?.name ?? body.page_title ?? null), content_category: e.name === 'PageView' ? null : (body.page_category ?? null), value_cents: e.name === 'PageView' ? null : price, is_test: false }));
        if (rows.length) {
          const { data: saved, error } = await db.from('meta_site_events').upsert(rows, { onConflict: 'event_id', ignoreDuplicates: true }).select('id');
          if (error) throw error;
          await sendSiteEvents((saved ?? []).map(r => r.id));
        }
      }
      await processDueMetaEvents(3).catch(() => null);
      return response({ ok: true });
    }

    const { data: c } = await db.from('checkout_consents').select('*').eq('capability_hash', capabilityHash).maybeSingle();
    if (!c) return response({ error: 'Defina as suas preferências de privacidade' }, 400);

    if (body.action === 'visit') {
      const { data: product } = await db.from('checkout_products').select('is_test,id,name,price_cents').eq('id', body.product_id).maybeSingle();
      if (!product) return response({ error: 'Produto inválido' }, 400);
      if (c.analytics) { const { error } = await db.from('checkout_visits').upsert({ visitor_id: body.visitor_id, event_id: body.event_id, kind: body.kind, consent_id: c.id, is_test: product.is_test }, { onConflict: 'event_id', ignoreDuplicates: true }); if (error) throw error; }
      if (body.kind === 'InitiateCheckout' && c.advertising && !product.is_test) {
        const { data: saved, error } = await db.from('meta_site_events').upsert({ visitor_id: body.visitor_id, consent_id: c.id, event_name: 'InitiateCheckout', event_id: body.event_id, client_user_agent: userAgent(req, body.user_agent), client_ip: clientIp(req), fbp: body.fbp ?? null, fbc: body.fbc ?? null, source_url: cleanUrl(body.source_url), product_id: product.id, content_name: product.name, content_category: 'Checkout', value_cents: product.price_cents, is_test: false }, { onConflict: 'event_id', ignoreDuplicates: true }).select('id');
        if (error) throw error;
        await sendSiteEvents((saved ?? []).map(r => r.id));
      }
      return response({ ok: true });
    }

    if (body.action === 'create') {
      if (origin && new URL(body.data.source_url).origin !== origin) return response({ error: 'Origem inválida' }, 400);
      // Strip all URL identifiers before forwarding the page URL to Meta.
      const { data: o, error } = await db.rpc('create_manual_order', { p_hash: capabilityHash, p_data: { ...body.data, source_url: cleanUrl(body.data.source_url), client_user_agent: userAgent(req, body.user_agent), client_ip: clientIp(req) } });
      if (error) return response({ error: error.message }, 400);
      await sendMeta(o.id, 'Lead');
      void sendUtmifyOrder(db, o.id).catch(() => null);
      const ids = await orderEventIds(db, o.id);
      return response({ order: receipt(o), event_id: ids.Lead, events: ids });
    }

    if (body.action === 'proof_start') {
      const found = await proofOrder(db, capabilityHash); if (!found.o) return response({ error: found.error }, 400);
      // Files that were uploaded but never submitted are discarded, so a device cannot fill the storage.
      const [{ data: files }, { data: kept }] = await Promise.all([db.storage.from(PROOF_BUCKET).list(found.o.id, { limit: 100 }), db.from('payment_proofs').select('storage_path').eq('order_id', found.o.id)]);
      const used = new Set((kept ?? []).map(k => k.storage_path));
      if (used.size >= 10) return response({ error: 'Limite de comprovativos atingido para esta encomenda.' }, 400);
      const stale = (files ?? []).map(f => `${found.o.id}/${f.name}`).filter(p => !used.has(p));
      if (stale.length) await db.storage.from(PROOF_BUCKET).remove(stale);
      const path = `${found.o.id}/${crypto.randomUUID()}.${PROOF_TYPES[body.mime]}`;
      const { data: signed, error } = await db.storage.from(PROOF_BUCKET).createSignedUploadUrl(path); if (error || !signed) throw error;
      return response({ path, token: signed.token });
    }

    let o;
    if (body.action === 'proof_submit') {
      const found = await proofOrder(db, capabilityHash); if (!found.o) return response({ error: found.error }, 400);
      if (!proofPathValid(found.o.id, body.path)) return response({ error: 'Ficheiro inválido' }, 400);
      const name = body.path.split('/')[1];
      const { data: files } = await db.storage.from(PROOF_BUCKET).list(found.o.id, { search: name });
      const file = files?.find(f => f.name === name); if (!file) return response({ error: 'O ficheiro não chegou. Envie novamente.' }, 400);
      const size = Number(file.metadata?.size); const kind = sniffProof(await firstBytes(db, body.path));
      if (!kind || !size || size > MAX_PROOF_BYTES) { await db.storage.from(PROOF_BUCKET).remove([body.path]); return response({ error: 'Ficheiro inválido. Envie uma imagem JPG, PNG, WEBP ou um PDF até 10 MB.' }, 400); }
      const result = await db.rpc('submit_payment_proof', { p_hash: capabilityHash, p_wallet: WALLETS[body.wallet], p_path: body.path, p_mime: kind, p_size: size });
      if (result.error) return response({ error: result.error.message }, 400);
      o = result.data;
    }
    else if (body.action === 'contact') { const result = await db.rpc('record_order_contact', { p_hash: capabilityHash, p_event: body.event_id }); if (result.error) throw result.error; o = result.data; }
    else { const result = await db.from('orders').select('*').eq('capability_hash', capabilityHash).maybeSingle(); if (result.error) throw result.error; o = result.data; }
    if (!o) return response({ order: null });
    void sendUtmifyOrder(db, o.id).catch(() => null);
    // The WhatsApp link is kept only for pages published before payment moved to the site.
    const { data: cfg } = await db.from('checkout_settings').select('whatsapp,whatsapp_message').eq('id', 1).maybeSingle();
    if (body.action === 'contact') await sendMeta(o.id, 'Contact');
    const ids = await orderEventIds(db, o.id);
    const [whole, fraction] = (o.total_cents / 100).toFixed(2).split('.'); const money = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + fraction + ' Kz';
    const text = (cfg?.whatsapp_message ?? 'Encomenda #{pedido}: {produto}, quantidade {quantidade}, total {total}.').replaceAll('{pedido}', o.order_number).replaceAll('{produto}', o.product_name).replaceAll('{entrega}', o.shipping_name).replaceAll('{quantidade}', String(o.quantity)).replaceAll('{total}', money);
    return response({ order: receipt(o), payment: await paymentInfo(db, o.id), whatsapp_url: cfg?.whatsapp ? `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}` : null, event_id: ids.Contact, events: ids });
  } catch { return response({ error: 'Não foi possível concluir. Tente novamente; a encomenda não será duplicada.' }, 500); }
});
