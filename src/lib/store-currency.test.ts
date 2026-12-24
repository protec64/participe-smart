import { describe, expect, it } from 'vitest';
import { formatStorePrice, storePriceCents } from './store-currency';

describe('conversão BRL para MT na loja', () => {
  it('converte os valores pela cotação de 23/12/2026, arredondando a centavos', () => {
    expect(storePriceCents(97.90)).toBe(109386);
    expect(storePriceCents(126.90)).toBe(141789);
    expect(storePriceCents(180)).toBe(201119);
    expect(storePriceCents(44.75)).toBe(50000);
    expect(formatStorePrice(44.75)).toBe('500,00 MT');
    expect(storePriceCents(927)).toBe(1035762);
  });
  it('preserva zero sem o transformar num preço pago', () => {
    expect(storePriceCents(0)).toBe(0);
    expect(formatStorePrice(0)).toBe('0,00 MT');
  });
  it('recusa valores inválidos', () => {
    expect(() => storePriceCents(-1)).toThrow(RangeError);
    expect(() => storePriceCents(NaN)).toThrow(RangeError);
  });
});