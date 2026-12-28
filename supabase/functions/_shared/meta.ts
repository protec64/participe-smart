// Meta Conversions API: permission rules, payload building, the durable send queue and its retries.
// Every send leaves through the Meta connection; no token is ever read or stored by this code.
import { adminClient, hash } from './manual.ts';

export const SITE_EVENTS = ['PageView', 'ViewContent', 'InitiateCheckout'] as const;
export const ORDER_EVENTS = ['Lead', 'Contact', 'Purchase'] as const;
export type SiteEventName = typeof SITE_EVENTS[number];
export type OrderEventName = typeof ORDER_EVENTS[number];

const GRAPH_VERSION = 'v26.0';
const GATEWAY = 'https://connector-gateway.lovable.dev/meta_ads';
const MAX_EVENT_AGE_SECONDS = 7 * 86400;
// Minutes to wait before each automatic retry; after the last one only a manual resend remains.
export const RETRY_MINUTES = [5, 15, 60, 180, 360, 720, 1440];

type Db = ReturnType<typeof adminClient>;
type Row = Record<string, any>;

// ---------- configuration ----------
export interface MetaConfig { pixelId: string; capiEnabled: boolean; testMode: boolean; testCode: string; events: Record<string, boolean> }
export function readMetaConfig(row: Row | null | undefined): MetaConfig {
  const events = row?.meta_events_enabled && typeof row.meta_events_enabled === 'object' ? row.meta_events_enabled as Record<string, boolean> : {};
  return { pixelId: String(row?.pixel_id ?? ''), capiEnabled: row?.meta_capi_enabled === true, testMode: row?.meta_test_mode === true, testCode: String(row?.meta_test_event_code ?? ''), events };
}
/** Why an event cannot be sent with this configuration, or null when it can. */
export function configBlock(cfg: MetaConfig, eventName: string): string | null {
  if (!/^[0-9]{5,30}$/.test(cfg.pixelId)) return 'Pixel ID não configurado';
  if (!cfg.capiEnabled) return 'API de Conversões desactivada';
  if (cfg.events[eventName] === false) return 'Evento desactivado nas configurações';
  if (cfg.testMode && !cfg.testCode) return 'Modo de teste sem código de eventos de teste';
  return null;
}
async function loadConfig(db: Db): Promise<MetaConfig> {
  const { data } = await db.from('checkout_settings').select('pixel_id,meta_capi_enabled,meta_test_mode,meta_test_event_code,meta_events_enabled').eq('id', 1).maybeSingle();
  return readMetaConfig(data);
}

// ---------- permission rules ----------
export interface MetaOrderPermission { is_test?: boolean; deleted_at?: string | null; status: string; advertising_at_order: boolean; paid_at?: string | null; paid_by?: string | null; whatsapp_clicked_at?: string | null; client_user_agent: string }
export function metaAllowed(o: MetaOrderPermission, eventName: string, advertising: boolean): boolean {
  if (!(ORDER_EVENTS as readonly string[]).includes(eventName) || o.is_test || o.deleted_at || o.status === 'cancelled' || !o.advertising_at_order || !advertising || !o.client_user_agent) return false;
  // Purchase exists only after an administrator explicitly confirmed the payment.
  if (eventName === 'Purchase') return !!o.paid_at && !!o.paid_by;
  if (eventName === 'Contact') return !!o.whatsapp_clicked_at;
  return true;
}
export interface MetaSitePermission { event_name: string; is_test: boolean; deleted_at?: string | null; client_user_agent: string }
export function siteEventAllowed(e: MetaSitePermission, advertising: boolean): boolean {
  return (SITE_EVENTS as readonly string[]).includes(e.event_name) && !e.is_test && !e.deleted_at && advertising && !!e.client_user_agent;
}

// ---------- market ----------
// The store now sells in Angola. Orders placed while it sold in Mozambique keep their Mozambican province and were agreed in meticais.
const MOZAMBIQUE = ['Cidade de Maputo', 'Província de Maputo', 'Gaza', 'Inhambane', 'Sofala', 'Manica', 'Tete', 'Zambézia', 'Nampula', 'Cabo Delgado', 'Niassa'];
export function market(province?: string | null): { currency: 'AOA' | 'MZN'; country: 'ao' | 'mz'; prefix: string } {
  return MOZAMBIQUE.includes(province ?? '') ? { currency: 'MZN', country: 'mz', prefix: '258' } : { currency: 'AOA', country: 'ao', prefix: '244' };
}

// ---------- payload ----------
export function metaCustomData(totalCents: number, productId: string, quantity: number, extra: { name?: string; orderNumber?: string; unitCents?: number; province?: string | null } = {}) {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0 || !Number.isInteger(quantity) || quantity < 1) throw new Error('Valores de encomenda inválidos');
  const data: Record<string, unknown> = { currency: market(extra.province).currency, value: totalCents / 100, content_ids: [productId], content_type: 'product', num_items: quantity };
  if (extra.name) data.content_name = extra.name;
  if (extra.orderNumber) data.order_id = extra.orderNumber;
  if (typeof extra.unitCents === 'number') data.contents = [{ id: productId, quantity, item_price: extra.unitCents / 100 }];
  return data;
}
const lettersOnly = (value: string) => value.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '');
/** Meta's normalisation for matching fields, before SHA-256. Empty results are left out, never invented. */
export function normaliseMatching(o: { customer_name?: string | null; phone?: string | null; email?: string | null; city?: string | null; province?: string | null }) {
  const out: Record<string, string> = {};
  const names = (o.customer_name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = lettersOnly(names[0] ?? ''); const last = names.length > 1 ? lettersOnly(names[names.length - 1]) : '';
  const phone = (o.phone ?? '').replace(/\D/g, ''); const email = (o.email ?? '').trim().toLowerCase();
  const city = lettersOnly(o.city ?? ''); const province = lettersOnly(o.province ?? '');
  if (email) out.em = email;
  const { country, prefix } = market(o.province);
  // Older Mozambican numbers were rewritten from 2588… to 2449… in the database; the last eight digits are the original ones.
  if (phone) out.ph = country === 'mz' && phone.startsWith('2449') ? '2588' + phone.slice(-8) : phone.startsWith(prefix) ? phone : prefix + phone;
  if (first) out.fn = first;
  if (last) out.ln = last;
  if (city) out.ct = city;
  if (province) out.st = province;
  out.country = country;
  return out;
}
async function hashedMatching(o: Row): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(normaliseMatching(o))) out[key] = [await hash(value)];
  const stable = typeof o.utm?.visitor_id === 'string' ? o.utm.visitor_id : o.id;
  out.external_id = [await hash(stable)];
  return out;
}
function stripUrl(url: string): string { try { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; } catch { return ''; } }

// ---------- transmission ----------
export interface SendOutcome { ok: boolean; status: number | null; eventsReceived: number | null; fbtrace: string | null; error: string | null; permanent: boolean }
/** Temporary failures are retried automatically; configuration and validation errors wait for a person. */
export function classifyFailure(status: number | null, code?: number, transient?: boolean): 'temporary' | 'permanent' {
  if (status === null || status === 429 || status >= 500 || transient === true) return 'temporary';
  if (code !== undefined && [1, 2, 4, 17, 341, 368].includes(code)) return 'temporary';
  return 'permanent';
}
export function nextAttempt(attempts: number, now = Date.now()): string | null {
  const minutes = RETRY_MINUTES[attempts - 1];
  return minutes === undefined ? null : new Date(now + minutes * 60000).toISOString();
}
async function transmit(cfg: MetaConfig, events: Record<string, unknown>[]): Promise<SendOutcome> {
  const gatewayKey = Deno.env.get('LOVABLE_API_KEY'); const connectionKey = Deno.env.get('META_ADS_API_KEY');
  if (!gatewayKey || !connectionKey) return { ok: false, status: null, eventsReceived: null, fbtrace: null, error: 'Ligação Meta em falta', permanent: true };
  try {
    const payload: Record<string, unknown> = { partner_agent: 'lovable', data: events };
    if (cfg.testMode) payload.test_event_code = cfg.testCode;
    const result = await fetch(`${GATEWAY}/${GRAPH_VERSION}/${cfg.pixelId}/events`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    // Never store provider bodies: they can echo credentials or personal identifiers. Keep diagnostic codes only.
    const body = await result.json().catch(() => ({}));
    const fbtrace = typeof body.fbtrace_id === 'string' ? body.fbtrace_id : typeof body.error?.fbtrace_id === 'string' ? body.error.fbtrace_id : null;
    const received = typeof body.events_received === 'number' ? body.events_received : null;
    if (result.ok && received === events.length) return { ok: true, status: result.status, eventsReceived: received, fbtrace, error: null, permanent: false };
    const code = typeof body.error?.code === 'number' ? body.error.code : undefined;
    const kind = result.ok ? 'temporary' : classifyFailure(result.status, code, body.error?.is_transient === true);
    const error = result.ok ? `Meta confirmou ${received ?? 0} de ${events.length} eventos` : `HTTP ${result.status}${code !== undefined ? ` · código ${code}` : ''}${body.error?.error_subcode ? `/${body.error.error_subcode}` : ''}${body.error?.type ? ` · ${String(body.error.type).slice(0, 40)}` : ''}`;
    return { ok: false, status: result.status, eventsReceived: received, fbtrace, error, permanent: kind === 'permanent' };
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return { ok: false, status: null, eventsReceived: null, fbtrace: null, error: timeout ? 'Meta não respondeu a tempo' : 'Falha de rede ao contactar a Meta', permanent: false };
  }
}

type Table = 'meta_events' | 'meta_site_events';
const stamp = () => new Date().toISOString();
async function block(db: Db, table: Table, id: string, reason: string) {
  await db.from(table).update({ state: 'blocked', last_error: reason, next_attempt_at: null, updated_at: stamp() }).eq('id', id).in('state', ['pending', 'failed', 'sending']);
}
/** Durable claim: only one worker moves an event to "sending", and the event keeps its ID across attempts. */
async function claim(db: Db, table: Table, row: Row, cfg: MetaConfig): Promise<Row | null> {
  const { data } = await db.from(table).update({ state: 'sending', attempted_at: stamp(), attempts: (row.attempts ?? 0) + 1, environment: cfg.testMode ? 'test' : 'production', pixel_id: cfg.pixelId, updated_at: stamp() }).eq('id', row.id).eq('attempts', row.attempts ?? 0).in('state', ['pending', 'failed']).select().maybeSingle();
  return data;
}
async function record(db: Db, table: Table, row: Row, outcome: SendOutcome) {
  const base = { response_code: outcome.status, events_received: outcome.eventsReceived, fbtrace_id: outcome.fbtrace, updated_at: stamp() };
  if (outcome.ok) await db.from(table).update({ ...base, state: 'sent', sent_at: stamp(), last_error: null, next_attempt_at: null }).eq('id', row.id);
  else await db.from(table).update({ ...base, state: 'failed', last_error: outcome.error, next_attempt_at: outcome.permanent ? null : nextAttempt(row.attempts) }).eq('id', row.id);
}
/** While no Pixel is chosen, events wait instead of being lost; they go out once one is configured. */
async function hold(db: Db, table: Table, id: string) {
  await db.from(table).update({ state: 'failed', last_error: 'A aguardar a escolha do Pixel', next_attempt_at: new Date(Date.now() + 15 * 60000).toISOString(), updated_at: stamp() }).eq('id', id).in('state', ['pending', 'failed']);
}
const waitsForPixel = (cfg: MetaConfig, eventTime: string) => !cfg.pixelId && cfg.capiEnabled && !expired(eventTime);
const expired = (eventTime: string) => Date.now() / 1000 - new Date(eventTime).getTime() / 1000 > MAX_EVENT_AGE_SECONDS;

// ---------- order events: Lead, Contact, Purchase ----------
export async function sendMeta(orderId: string, eventName: string): Promise<{ state: string; error?: string | null }> {
  if (!(ORDER_EVENTS as readonly string[]).includes(eventName)) return { state: 'blocked' };
  const db = adminClient();
  try {
    const { data: pending } = await db.from('meta_events').select('*').eq('order_id', orderId).eq('event_name', eventName).maybeSingle();
    if (!pending || !['pending', 'failed'].includes(pending.state)) return { state: pending?.state ?? 'blocked' };
    const cfg = await loadConfig(db);
    if (waitsForPixel(cfg, pending.event_time)) { await hold(db, 'meta_events', pending.id); return { state: 'failed', error: 'A aguardar a escolha do Pixel' }; }
    const reason = configBlock(cfg, eventName);
    if (reason) { await block(db, 'meta_events', pending.id, reason); return { state: 'blocked', error: reason }; }
    const { data: o } = await db.from('orders').select('*').eq('id', orderId).maybeSingle();
    if (!o) return { state: 'blocked' };
    const consent = async () => (await db.from('checkout_consents').select('advertising,advertising_explicit').eq('id', o.consent_id).maybeSingle()).data;
    const first = await consent();
    if (!metaAllowed(o, eventName, first?.advertising === true)) { await block(db, 'meta_events', pending.id, o.is_test ? 'Encomenda de teste' : 'Sem permissão de publicidade'); return { state: 'blocked' }; }
    const e = await claim(db, 'meta_events', pending, cfg);
    if (!e) return { state: 'already_claimed' };
    // Recheck the latest permission immediately before a delayed transmission.
    const latest = await consent();
    if (!latest?.advertising) { await block(db, 'meta_events', e.id, 'Permissão de publicidade retirada'); return { state: 'blocked' }; }
    if (expired(e.event_time)) { await db.from('meta_events').update({ state: 'failed', last_error: 'Evento fora do prazo de envio da Meta (7 dias)', next_attempt_at: null }).eq('id', e.id); return { state: 'failed', error: 'Evento fora do prazo de envio' }; }
    // Only the original customer's browser data is used; nothing comes from the administrator's session.
    const userData: Record<string, unknown> = { client_user_agent: o.client_user_agent };
    if (o.client_ip) userData.client_ip_address = o.client_ip;
    if (o.fbp) userData.fbp = o.fbp;
    if (o.fbc) userData.fbc = o.fbc;
    // Contact details are matched only when the customer explicitly accepted advertising, then and now.
    if (o.matching_at_order && latest.advertising_explicit) Object.assign(userData, await hashedMatching(o));
    const outcome = await transmit(cfg, [{ event_name: eventName, event_id: e.event_id, event_time: Math.floor(new Date(e.event_time).getTime() / 1000), action_source: 'website', event_source_url: stripUrl(o.source_url), user_data: userData, custom_data: metaCustomData(o.total_cents, o.product_id, o.quantity, { name: o.product_name, orderNumber: o.order_number, unitCents: o.unit_price_cents, province: o.province }) }]);
    await record(db, 'meta_events', e, outcome);
    return outcome.ok ? { state: 'sent' } : { state: 'failed', error: outcome.error };
  } catch {
    // A Meta problem must never undo an order or a confirmed payment: keep the event for a later attempt.
    await db.from('meta_events').update({ state: 'failed', last_error: 'Erro interno ao preparar o evento', next_attempt_at: new Date(Date.now() + 5 * 60000).toISOString() }).eq('order_id', orderId).eq('event_name', eventName).eq('state', 'sending');
    return { state: 'failed', error: 'Erro interno ao preparar o evento' };
  }
}

// ---------- site events: PageView, ViewContent, InitiateCheckout ----------
function siteCustomData(e: Row): Record<string, unknown> {
  if (e.event_name === 'PageView') return {};
  const data: Record<string, unknown> = {};
  if (e.content_name) data.content_name = e.content_name;
  if (e.content_category) data.content_category = e.content_category;
  if (e.product_id) {
    data.content_ids = [e.product_id]; data.content_type = 'product';
    // The known product value only: no delivery is chosen yet at this point.
    if (typeof e.value_cents === 'number') { data.value = e.value_cents / 100; data.currency = 'AOA'; }
    if (e.event_name === 'InitiateCheckout') { data.num_items = 1; data.contents = [{ id: e.product_id, quantity: 1, ...(typeof e.value_cents === 'number' ? { item_price: e.value_cents / 100 } : {}) }]; }
  }
  return data;
}
/** Sends the given site events in one request; all must belong to one visitor permission record. */
export async function sendSiteEvents(ids: string[]): Promise<{ sent: number; failed: number; blocked: number }> {
  const result = { sent: 0, failed: 0, blocked: 0 };
  if (!ids.length) return result;
  const db = adminClient();
  const claimed: Row[] = [];
  try {
    const { data: rows } = await db.from('meta_site_events').select('*').in('id', ids).in('state', ['pending', 'failed']);
    if (!rows?.length) return result;
    const cfg = await loadConfig(db);
    const consentId = rows[0].consent_id;
    const consent = async () => (await db.from('checkout_consents').select('advertising,advertising_explicit').eq('id', consentId).maybeSingle()).data;
    const first = await consent();
    for (const row of rows) {
      if (waitsForPixel(cfg, row.event_time)) { await hold(db, 'meta_site_events', row.id); result.failed++; continue; }
      const reason = row.consent_id !== consentId ? null : configBlock(cfg, row.event_name) ?? (siteEventAllowed(row, first?.advertising === true) ? null : 'Sem permissão de publicidade');
      if (row.consent_id !== consentId) continue;
      if (reason) { await block(db, 'meta_site_events', row.id, reason); result.blocked++; continue; }
      if (expired(row.event_time)) { await db.from('meta_site_events').update({ state: 'failed', last_error: 'Evento fora do prazo de envio da Meta (7 dias)', next_attempt_at: null }).eq('id', row.id); result.failed++; continue; }
      const e = await claim(db, 'meta_site_events', row, cfg);
      if (e) claimed.push(e);
    }
    if (!claimed.length) return result;
    const latest = await consent();
    if (!latest?.advertising) { for (const e of claimed) await block(db, 'meta_site_events', e.id, 'Permissão de publicidade retirada'); result.blocked += claimed.length; return result; }
    const events = [];
    for (const e of claimed) {
      const userData: Record<string, unknown> = { client_user_agent: e.client_user_agent };
      if (e.client_ip) userData.client_ip_address = e.client_ip;
      if (e.fbp) userData.fbp = e.fbp;
      if (e.fbc) userData.fbc = e.fbc;
      if (latest.advertising_explicit) userData.external_id = [await hash(e.visitor_id)];
      events.push({ event_name: e.event_name, event_id: e.event_id, event_time: Math.floor(new Date(e.event_time).getTime() / 1000), action_source: 'website', event_source_url: stripUrl(e.source_url), user_data: userData, custom_data: siteCustomData(e) });
    }
    const outcome = await transmit(cfg, events);
    for (const e of claimed) await record(db, 'meta_site_events', e, { ...outcome, eventsReceived: outcome.ok ? 1 : outcome.eventsReceived });
    if (outcome.ok) result.sent += claimed.length; else result.failed += claimed.length;
    return result;
  } catch {
    for (const e of claimed) await db.from('meta_site_events').update({ state: 'failed', last_error: 'Erro interno ao preparar o evento', next_attempt_at: new Date(Date.now() + 5 * 60000).toISOString() }).eq('id', e.id).eq('state', 'sending');
    return result;
  }
}

// ---------- retry queue ----------
/** Retries due failures and picks up events left unsent by an interrupted request. Same event IDs and original times. */
export async function processDueMetaEvents(limit = 10): Promise<{ processed: number }> {
  const db = adminClient(); const now = stamp(); let processed = 0;
  const staleSending = new Date(Date.now() - 10 * 60000).toISOString(); const stalePending = new Date(Date.now() - 2 * 60000).toISOString();
  for (const table of ['meta_events', 'meta_site_events'] as const) {
    await db.from(table).update({ state: 'failed', last_error: 'Envio interrompido', next_attempt_at: now }).eq('state', 'sending').lt('attempted_at', staleSending);
    await db.from(table).update({ state: 'failed', last_error: 'Envio não iniciado', next_attempt_at: now }).eq('state', 'pending').lt('created_at', stalePending);
  }
  const { data: orders } = await db.from('meta_events').select('order_id,event_name').eq('state', 'failed').lte('next_attempt_at', now).order('next_attempt_at').limit(limit);
  for (const e of orders ?? []) { await sendMeta(e.order_id, e.event_name); processed++; }
  const { data: site } = await db.from('meta_site_events').select('id,consent_id').eq('state', 'failed').lte('next_attempt_at', now).order('next_attempt_at').limit(limit);
  const groups = new Map<string, string[]>();
  for (const e of site ?? []) groups.set(e.consent_id, [...(groups.get(e.consent_id) ?? []), e.id]);
  for (const ids of groups.values()) { await sendSiteEvents(ids); processed += ids.length; }
  return { processed };
}

// ---------- connection check ----------
export async function testMetaConnection(): Promise<{ ok: boolean; pixel_name?: string; last_fired_time?: string | null; error?: string }> {
  const db = adminClient(); const cfg = await loadConfig(db);
  if (!/^[0-9]{5,30}$/.test(cfg.pixelId)) return { ok: false, error: 'Pixel ID não configurado' };
  const gatewayKey = Deno.env.get('LOVABLE_API_KEY'); const connectionKey = Deno.env.get('META_ADS_API_KEY');
  if (!gatewayKey || !connectionKey) return { ok: false, error: 'Ligação Meta em falta' };
  try {
    const result = await fetch(`${GATEWAY}/${GRAPH_VERSION}/${cfg.pixelId}?fields=id,name,last_fired_time`, { signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectionKey } });
    const body = await result.json().catch(() => ({}));
    if (!result.ok || body.id !== cfg.pixelId) return { ok: false, error: `A Meta recusou o acesso a este Pixel (HTTP ${result.status}${typeof body.error?.code === 'number' ? ` · código ${body.error.code}` : ''})` };
    return { ok: true, pixel_name: String(body.name ?? ''), last_fired_time: body.last_fired_time ?? null };
  } catch { return { ok: false, error: 'A Meta não respondeu. Tente novamente.' }; }
}
