// First-touch advertising attribution, kept on the device only while advertising measurement is permitted.
// It holds campaign identifiers, never the customer's name, contact or address.
const KEY = 'mz-attribution';
const PARAMS = ['src', 'sck', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'campaign_id', 'adset_id', 'ad_id'] as const;

export type Attribution = Partial<Record<(typeof PARAMS)[number] | 'fbclid' | 'fbc' | 'landing_url' | 'referrer' | 'first_seen' | 'session_id', string>>;

const clip = (value: string) => value.slice(0, 300);

function stored(): Attribution {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return value && typeof value === 'object' ? (value as Attribution) : {};
  } catch {
    return {};
  }
}

function cookie(name: string): string | undefined {
  return document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.split('=').slice(1).join('=') || undefined;
}

/** Records the entry of this visit. A new ad click (new fbclid) replaces the previous attribution. */
export function captureAttribution(): Attribution {
  const params = new URLSearchParams(window.location.search);
  const current = stored();
  const fbclid = params.get('fbclid') ?? undefined;
  const fresh = !current.first_seen || (!!fbclid && fbclid !== current.fbclid);
  const hasUrlParams = PARAMS.some((name) => Boolean(params.get(name)));
  if (!fresh && !hasUrlParams) return current;
  const now = Date.now();
  const next: Attribution = fresh
    ? { landing_url: clip(window.location.href), first_seen: new Date(now).toISOString(), session_id: crypto.randomUUID() }
    : { ...current, landing_url: clip(window.location.href) };
  if (fresh && document.referrer) next.referrer = clip(document.referrer);
  for (const name of PARAMS) {
    const value = params.get(name);
    if (value) next[name] = clip(value);
  }
  if (fbclid) {
    next.fbclid = clip(fbclid);
    // Built from the real click identifier and the moment it was first seen, as Meta specifies; never invented.
    next.fbc = clip(`fb.1.${now}.${fbclid}`);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Without storage the attribution lives for this page only.
  }
  return next;
}

export function readAttribution(): Attribution {
  return stored();
}

export function clearAttribution() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

/** Meta browser identifiers: the Pixel's own cookies first, then the click identifier captured on entry. */
export function metaIdentifiers(): { fbp?: string; fbc?: string; fbclid?: string } {
  const saved = stored();
  return { fbp: cookie('_fbp'), fbc: cookie('_fbc') ?? saved.fbc, fbclid: saved.fbclid };
}
