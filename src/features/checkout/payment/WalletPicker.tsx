import { cn } from '@/lib/utils';
import { money, type PaymentWallet, type WalletId } from '@/features/checkout/types';
import { CopyButton } from './CopyButton';
import { amountToType } from './proof';

// Each wallet keeps its own brand colour so customers recognise it at a glance.
const BRAND: Record<WalletId, { badge: string; mark: string }> = {
  mpesa: { badge: 'bg-wallet-mpesa text-primary-foreground', mark: 'M' },
  emola: { badge: 'bg-wallet-emola text-primary-foreground', mark: 'e' },
  mkesh: { badge: 'bg-wallet-mkesh text-foreground', mark: 'mK' },
};

export interface WalletPickerProps {
  wallets: PaymentWallet[];
  selected: WalletId | null;
  totalCents: number;
  onSelect: (id: WalletId) => void;
}

export function WalletPicker({ wallets, selected, totalCents, onSelect }: WalletPickerProps) {
  const wallet = wallets.find((w) => w.id === selected);
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm text-muted-foreground mb-3">Escolha a sua carteira móvel para efectuar o pagamento.</legend>
        <div className="grid grid-cols-3 gap-2">
          {wallets.map((w) => (
            <label
              key={w.id}
              className={cn(
                'border rounded-xl px-2 py-3 flex flex-col items-center gap-2 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                selected === w.id ? 'border-primary bg-accent' : 'bg-card',
              )}
            >
              <input type="radio" name="wallet" className="sr-only" checked={selected === w.id} onChange={() => onSelect(w.id)} />
              <span className={cn('w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm', BRAND[w.id].badge)} aria-hidden="true">
                {BRAND[w.id].mark}
              </span>
              <span className="text-sm font-semibold">{w.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {wallet && (
        <div className="border rounded-xl divide-y" aria-live="polite">
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Número {wallet.name} para transferência</p>
              <p className="text-2xl font-bold tracking-wide mt-1">{wallet.number}</p>
            </div>
            <CopyButton value={wallet.number} label="Copiar o número" />
          </div>
          <div className="p-4">
            <p className="text-xs text-muted-foreground">Titular</p>
            <p className="font-semibold mt-1">{wallet.holder}</p>
          </div>
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Valor exacto a pagar</p>
              <p className="text-xl font-bold mt-1">{money(totalCents)}</p>
            </div>
            <CopyButton value={amountToType(totalCents)} label="Copiar o valor" />
          </div>
        </div>
      )}
    </div>
  );
}
