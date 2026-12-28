import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
const canTrack = vi.hoisted(() => vi.fn());
vi.mock('@/lib/consent', () => ({ canTrack, readChoice: () => null }));

const scripts = () => [...document.querySelectorAll<HTMLScriptElement>('script[src*="utmify"]')].map((s) => s.src);

beforeEach(() => {
  vi.resetModules();
  document.head.innerHTML = '';
  canTrack.mockResolvedValue(true);
});

it('carrega os dois códigos UTMify uma só vez nas páginas de clientes', async () => {
  const { loadUtmify } = await import('./utmify');
  await loadUtmify('/k7f2m9x4q1', 'kampa-pagamentos.online');
  await loadUtmify('/encomenda/6', 'kampa-pagamentos.online');
  expect(scripts()).toEqual(['https://cdn.utmify.com.br/scripts/pixel/pixel.js', 'https://cdn.utmify.com.br/scripts/utms/latest.js']);
});

it('não carrega no painel nem depois de uma recusa', async () => {
  const { loadUtmify } = await import('./utmify');
  await loadUtmify('/admin', 'kampa-pagamentos.online');
  canTrack.mockResolvedValue(false);
  await loadUtmify('/k7f2m9x4q1', 'kampa-pagamentos.online');
  expect(scripts()).toEqual([]);
});
