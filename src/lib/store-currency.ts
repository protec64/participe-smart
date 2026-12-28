// Fixed quotation: refresh explicitly, never change an order's agreed price.
// Loja em Angola: os preços do catálogo são convertidos de BRL para Kwanza (AOA).
export const storeExchange = {
  brlToAoa: 155,
  date: '28/12/2026',
  source: 'Cotação fixa definida manualmente para Angola (1 BRL = 155 AOA).',
} as const;

export function storePriceCents(brl: number): number {
  if (!Number.isFinite(brl) || brl < 0) throw new RangeError('Preço inválido');
  return Math.round(brl * storeExchange.brlToAoa * 100);
}

export function formatStorePrice(brl: number): string {
  return `Kz ${(storePriceCents(brl) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
