import { describe, expect, it } from 'vitest';
import { amountToType, proofProblem } from './proof';

describe('comprovativo de pagamento', () => {
  // Rule: JPG, JPEG, PNG, WEBP and PDF up to 10 MB.
  it('aceita JPG, PNG, WEBP e PDF até 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) expect(proofProblem({ type, size: 10 * 1024 * 1024 })).toBeNull();
  });
  it('recusa outros formatos e ficheiros acima de 10 MB', () => {
    expect(proofProblem({ type: 'image/gif', size: 1000 })).toMatch(/Formato/);
    expect(proofProblem({ type: 'video/mp4', size: 1000 })).toMatch(/Formato/);
    expect(proofProblem({ type: 'application/pdf', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(proofProblem({ type: 'image/png', size: 0 })).toMatch(/vazio/);
  });
  // Rule: the customer pays the exact order total.
  it('indica o valor exacto a transferir', () => {
    expect(amountToType(39439)).toBe('394.39');
    expect(amountToType(117476)).toBe('1174.76');
  });
});
