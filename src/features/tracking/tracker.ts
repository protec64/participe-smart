// Site-wide Meta measurement: one logical event gets one ID, sent by the browser Pixel and by the server.
import { supabase } from '@/integrations/supabase/client';
import { canTrack, readChoice } from '@/lib/consent';
import { invoke, visitor } from '@/features/checkout/api';
import { captureAttribution, clearAttribution, metaIdentifiers } from './attribution';
import { isPreviewHost } from './environment';
import { pixelTrack, revokePixel } from './pixel';

export type SiteEvent = 'PageView' | 'ViewContent' | 'InitiateCheckout';
export type OrderEvent = 'Lead' | 'Contact';

interface TrackingConfig {
  pixelId: string;
  pixelEnabled: boolean;
  capiEnabled: boolean;
  testMode: boolean;
  events: Record<string, boolean>;
}
interface TrackedProduct {
  id: string;
  name: string;
  price_cents: number | null;
  is_test: boolean;
  active: boolean;
}
export interface Permission {
  advertising: boolean;
  explicit: boolean;
  analytics: boolean;
  gpc: boolean;
}

const SYNCED_KEY = 'mz-tracking-synced';
let configPromise: Promise<TrackingConfig | null> | undefined;
const products = new Map<number, Promise<TrackedProduct | null>>();

function loadConfig(): Promise<TrackingConfig | null> {
  return (configPromise ??= (async () => {
    const { data, error } = await supabase
      .from('checkout_settings')
      .select('pixel_id,meta_pixel_enabled,meta_capi_enabled,meta_test_mode,meta_events_enabled')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return null;
    const events = data.meta_events_enabled && typeof data.meta_events_enabled === 'object' ? (data.meta_events_enabled as Record<string, boolean>) : {};
    return { pixelId: data.pixel_id, pixelEnabled: data.meta_pixel_enabled, capiEnabled: data.meta_capi_enabled, testMode: data.meta_test_mode, events };
  })());
}

function loadProduct(legacyId: number): Promise<TrackedProduct | null> {
  let pending = products.get(legacyId);
  if (!pending) {
    pending = (async () => {
      const { data } = await supabase.from('checkout_products').select('id,name,price_cents,is_test,active').eq('legacy_id', legacyId).maybeSingle();
      return data;
    })();
    products.set(legacyId, pending);
  }
  return pending;
}

/** The visitor's current permission. Advertising follows the saved choice, else the regional default; contact matching needs an explicit acceptance. */
export async function currentPermission(): Promise<Permission> {
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  const advertising = !gpc && (await canTrack('advertising'));
  return { advertising, explicit: advertising && readChoice('advertising') === 'granted', analytics: !gpc && readChoice('analytics') === 'granted', gpc };
}

/** Administration and sign-in pages are never part of commercial measurement. */
export function isTrackedPath(pathname: string): boolean {
  // "/" only redirects to the first checkout, which reports the visit itself.
  return pathname !== '/' && !pathname.startsWith('/admin') && !pathname.startsWith('/auth');
}

/** Checkouts published under their own address, by catalogue number. Keep in step with the routes in App.tsx. */
const CHECKOUT_PATHS: Record<string, number> = { '/k7f2m9x4q1': 6, '/b3n8v6t2y5': 7, '/r9h4c2j7w3': 8 };

export function describePage(pathname: string): { category: string; legacyId?: number; checkout: boolean } {
  const direct = CHECKOUT_PATHS[pathname.replace(/\/$/, '')];
  if (direct) return { category: 'Checkout', legacyId: direct, checkout: true };
  const product = /^\/(produto|checkout)\/([1-9]\d?)\/?$/.exec(pathname);
  if (product) return { category: product[1] === 'checkout' ? 'Checkout' : 'Produto', legacyId: Number(product[2]), checkout: product[1] === 'checkout' };
  if (pathname.startsWith('/loja')) return { category: 'Loja', checkout: false };
  if (pathname.startsWith('/encomenda/')) return { category: 'Encomenda registada', checkout: false };
  return { category: 'Página', checkout: false };
}

function remember(synced: boolean) {
  try {
    if (synced) localStorage.setItem(SYNCED_KEY, '1');
    else localStorage.removeItem(SYNCED_KEY);
  } catch {
    // Storage unavailable: the next page entry simply syncs again.
  }
}
function wasSynced(): boolean {
  try {
    return localStorage.getItem(SYNCED_KEY) === '1';
  } catch {
    return false;
  }
}

async function send(permission: Permission, events: { name: SiteEvent; event_id: string }[], page: { category: string; legacyId?: number; checkout: boolean }) {
  const ids = permission.advertising ? metaIdentifiers() : {};
  await invoke('manual-checkout', {
    action: 'track',
    capability: visitor(),
    ...permission,
    events,
    source_url: window.location.href,
    page_title: document.title.slice(0, 250) || undefined,
    page_category: page.category,
    product_legacy_id: page.legacyId,
    checkout: page.checkout,
    user_agent: navigator.userAgent,
    fbp: ids.fbp,
    fbc: ids.fbc,
  });
  remember(permission.advertising || permission.analytics);
}

function contentParams(page: { category: string }, product: TrackedProduct | null): Record<string, unknown> {
  if (!product) return { content_name: document.title, content_category: page.category };
  const params: Record<string, unknown> = { content_name: product.name, content_category: page.category, content_ids: [product.id], content_type: 'product' };
  if (typeof product.price_cents === 'number') {
    params.value = product.price_cents / 100;
    params.currency = 'AOA';
  }
  return params;
}

/** Whether measurement runs here at all: the public site always, previews only in Meta test mode. */
function runsHere(config: TrackingConfig): boolean {
  return !isPreviewHost() || config.testMode;
}

function fire(config: TrackingConfig, permission: Permission, name: string, eventId: string, params: Record<string, unknown> = {}) {
  if (!permission.advertising || !config.pixelEnabled || config.events[name] === false) return;
  pixelTrack(config.pixelId, name, eventId, params);
}

async function dispatch(names: SiteEvent[], pathname: string) {
  const [config, permission] = await Promise.all([loadConfig(), currentPermission()]);
  if (!config || !runsHere(config)) return;
  if (!permission.advertising && !permission.analytics) {
    // A refusal after an earlier permission is passed on once, so pending server events stop too.
    if (wasSynced()) await withdraw(permission);
    return;
  }
  if (permission.advertising) captureAttribution();
  const page = describePage(pathname);
  const product = page.legacyId ? await loadProduct(page.legacyId) : null;
  if (product?.is_test) return;
  if (names.includes('InitiateCheckout') && !product) return;
  const events = names.filter((name) => config.events[name] !== false || (permission.analytics && page.checkout && name !== 'ViewContent')).map((name) => ({ name, event_id: crypto.randomUUID() }));
  for (const event of events) fire(config, permission, event.name, event.event_id, event.name === 'PageView' ? {} : event.name === 'InitiateCheckout' ? { ...contentParams(page, product), num_items: 1 } : contentParams(page, product));
  if (events.length && (config.capiEnabled || permission.analytics)) await send(permission, events, page);
}

/** Orders made on this device keep their own permission record: a changed choice must reach each of them too. */
async function syncOrderPermissions(permission: Permission) {
  const capabilities: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const value = key?.startsWith('mz-order-capability:') ? localStorage.getItem(key) : null;
      if (value) capabilities.push(value);
    }
  } catch {
    return;
  }
  await Promise.all(capabilities.map((capability) => invoke('manual-checkout', { action: 'consent', capability, ...permission }).catch(() => undefined)));
}

async function withdraw(permission: Permission) {
  revokePixel();
  clearAttribution();
  await syncOrderPermissions(permission);
  await invoke('manual-checkout', { action: 'track', capability: visitor(), ...permission, events: [], source_url: window.location.href });
  remember(false);
}

let lastEntry = '';
/** One real page entry: PageView, then ViewContent for the page's main content. */
export function trackPageEntry(entryKey: string, pathname: string) {
  if (!isTrackedPath(pathname) || lastEntry === entryKey) return;
  lastEntry = entryKey;
  void dispatch(['PageView', 'ViewContent'], pathname).catch(() => undefined);
}

/** Once per checkout start: reloading or moving between steps in the same visit does not repeat it. */
export function trackCheckoutStart(legacyId: number, attemptKey: string) {
  const key = `mz-checkout-started:${legacyId}:${attemptKey}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    // Without session storage the in-memory guard of the caller applies.
  }
  void dispatch(['InitiateCheckout'], `/checkout/${legacyId}`).catch(() => undefined);
}

/** Browser half of an order event; the server already sent the same event name and ID. */
export async function trackOrderEvent(name: OrderEvent, eventId: string | undefined, order: { product_id: string; product_name: string; quantity: number; total_cents: number; order_number: string; is_test: boolean }) {
  if (!eventId || order.is_test) return;
  const key = `mz-pixel-sent:${eventId}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch {
    return;
  }
  const [config, permission] = await Promise.all([loadConfig(), currentPermission()]);
  if (!config || !runsHere(config) || !permission.advertising || !config.pixelEnabled || config.events[name] === false) return;
  localStorage.setItem(key, '1');
  pixelTrack(config.pixelId, name, eventId, { value: order.total_cents / 100, currency: 'AOA', content_ids: [order.product_id], content_type: 'product', content_name: order.product_name, num_items: order.quantity, order_id: order.order_number });
}

/** Applies a changed cookie choice at once, in the browser and on the server. */
export async function syncPermission() {
  const permission = await currentPermission();
  if (!permission.advertising) {
    revokePixel();
    clearAttribution();
  }
  await syncOrderPermissions(permission);
  if (wasSynced() || permission.advertising || permission.analytics) {
    await invoke('manual-checkout', { action: 'track', capability: visitor(), ...permission, events: [], source_url: window.location.href }).catch(() => undefined);
    remember(permission.advertising || permission.analytics);
  }
}
