import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { describePage, isTrackedPath } from './tracker';
import { isPreviewHost } from './environment';

describe('páginas medidas', () => {
  it('exclui o painel e o início de sessão do rastreio comercial', () => {
    expect(isTrackedPath('/admin')).toBe(false);
    expect(isTrackedPath('/auth/callback')).toBe(false);
    expect(isTrackedPath('/')).toBe(false);
    for (const path of ['/k7f2m9x4q1', '/checkout/3', '/encomenda/3']) expect(isTrackedPath(path)).toBe(true);
  });
  it('só o checkout é início de checkout; produto e checkout usam o produto real', () => {
    expect(describePage('/checkout/3')).toEqual({ category: 'Checkout', legacyId: 3, checkout: true });
    expect(describePage('/checkout/6')).toEqual({ category: 'Checkout', legacyId: 6, checkout: true });
    expect(describePage('/k7f2m9x4q1')).toEqual({ category: 'Checkout', legacyId: 6, checkout: true });
    expect(describePage('/b3n8v6t2y5').legacyId).toBe(7);
    expect(describePage('/r9h4c2j7w3').legacyId).toBe(8);
    expect(describePage('/produto/5')).toEqual({ category: 'Produto', legacyId: 5, checkout: false });
    expect(describePage('/loja')).toEqual({ category: 'Loja', checkout: false });
    expect(describePage('/encomenda/3').legacyId).toBeUndefined();
  });
});

describe('ambientes de teste', () => {
  it('trata pré-visualizações e desenvolvimento local como não públicos', () => {
    for (const host of ['localhost', 'id-preview--fe8341a5-4f40-463d-829c-24bb9ef1990f.lovable.app', 'id-preview-6--fe8341a5-4f40-463d-829c-24bb9ef1990f.lovable.app', 'preview--participe-smart.lovable.app', 'abc.lovableproject.com']) expect(isPreviewHost(host)).toBe(true);
  });
  it('trata o site publicado e domínios próprios como públicos', () => {
    for (const host of ['participe-smart.lovable.app', 'www.minhaloja.co.mz']) expect(isPreviewHost(host)).toBe(false);
  });
});
