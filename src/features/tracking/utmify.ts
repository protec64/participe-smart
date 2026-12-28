// UTMify's UTM script, supplied by the owner (28/12/2026). The original snippet only hid this address and its options.
import { canTrack } from '@/lib/consent';
import { isPreviewHost } from './environment';
import { isTrackedPath } from './tracker';

const UTMS_URL = 'https://cdn.utmify.com.br/scripts/utms/latest.js';

let loaded = false;

function addScript(src: string, attributes: string[] = []) {
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.defer = true;
  for (const name of attributes) script.setAttribute(name, '');
  document.head.appendChild(script);
}

/** Loads UTMify once per visit on every customer page, under the same rules as the Meta Pixel. */
export async function loadUtmify(pathname: string, hostname?: string): Promise<void> {
  // Administration and sign-in addresses can carry customer data and session codes, so UTMify never runs there.
  if (loaded || !isTrackedPath(pathname) || isPreviewHost(hostname)) return;
  if (!(await canTrack('advertising')) || loaded) return;
  loaded = true;
  addScript(UTMS_URL, ['data-utmify-prevent-xcod-sck', 'data-utmify-prevent-subids']);
}
