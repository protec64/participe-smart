// Payment proofs: a customer's proof never confirms a payment; only an administrator does.
export const PROOF_BUCKET = 'payment-proofs';
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
// Formas de pagamento em Angola.
export const WALLETS = { multicaxia: 'MULTICAIXA Express', transferencia: 'Transferência bancária' } as const;
export type WalletId = keyof typeof WALLETS;
export const PROOF_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' } as const;
export type ProofMime = keyof typeof PROOF_TYPES;
/** Order states in which the customer may still send a proof. */
export const PROOF_OPEN = ['awaiting_payment', 'in_service', 'proof_rejected'];

export interface PaymentWallet { id: WalletId; name: string; number: string; holder: string }

/** Only payment methods with a number/IBAN and a holder are offered to the customer. */
export function readWallets(raw: unknown): PaymentWallet[] {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const wallets: PaymentWallet[] = [];
  for (const id of Object.keys(WALLETS) as WalletId[]) {
    const entry = source[id] && typeof source[id] === 'object' ? (source[id] as Record<string, unknown>) : {};
    const number = typeof entry.number === 'string' ? entry.number.trim() : '';
    const holder = typeof entry.holder === 'string' ? entry.holder.trim() : '';
    if (number && holder) wallets.push({ id, name: WALLETS[id], number, holder });
  }
  return wallets;
}

/** The real file type, read from its first bytes rather than from what the browser declared. */
export function sniffProof(bytes: Uint8Array): ProofMime | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (starts(0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

export function proofPathValid(orderId: string, path: string): boolean {
  return new RegExp(`^${orderId}/[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`).test(path);
}
