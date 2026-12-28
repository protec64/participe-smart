import { Smartphone, Landmark } from 'lucide-react';
import { cn } from '@/lib/utils';
import { money, type PaymentWallet, type WalletId } from '@/features/checkout/types';
import { CopyButton } from './CopyButton';
import { amountToType } from './proof';

export interface WalletPickerProps {
  wallets: PaymentWallet[];
  selected: WalletId | null;
  totalCents: number;
  onSelect: (id: WalletId) => void;
}

const ICONS: Record<WalletId, typeof Smartphone> = {
  multicaxia: Smartphone,
  transferencia: Landmark,
};

export function WalletPicker({ wallets, selected, totalCents, onSelect }: WalletPickerProps) {
  const wallet = wallets.find((w) => w.id === selected);
  const bank = wallet?.id === 'transferencia';
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm text-muted-foreground mb-3">Escolha a forma de pagamento para concluir o seu pedido.</legend>
        <div className="grid grid-cols-2 gap-3">
          {wallets.map((w) => {
            const Icon = ICONS[w.id];
            const active = selected === w.id;
            return (
              <label
                key={w.id}
                className={cn(
                  'border rounded-xl px-3 py-4 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  active ? 'border-primary bg-accent text-primary' : 'bg-card',
                )}
              >
                <input type="radio" name="wallet" className="sr-only" checked={active} onChange={() => onSelect(w.id)} />
                <Icon className="w-7 h-7" aria-hidden="true" />
                <span className="text-sm font-semibold text-center leading-tight">{w.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {wallet && (
        <div className="border rounded-xl divide-y" aria-live="polite">
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{bank ? 'IBAN para transferência' : 'Número de telemóvel para transferência'}</p>
              <p className={cn('font-bold tracking-wide mt-1 break-all', bank ? 'text-lg' : 'text-2xl')}>{wallet.number}</p>
            </div>
            <CopyButton value={wallet.number} label={bank ? 'Copiar o IBAN' : 'Copiar'} />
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
            <CopyButton value={amountToType(totalCents)} label="Copiar" />
          </div>
        </div>
      )}
    </div>
  );
}
