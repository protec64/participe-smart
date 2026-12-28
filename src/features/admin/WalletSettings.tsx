import { useState, type FormEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { Settings, WalletId } from '@/features/checkout/types';

const WALLETS: [WalletId, string][] = [['multicaxia', 'MULTICAIXA Express'], ['transferencia', 'Transferência bancária']];

function read(raw: unknown, id: WalletId, key: 'number' | 'holder'): string {
  const entry = raw && typeof raw === 'object' ? (raw as Record<string, Record<string, unknown> | undefined>)[id] : undefined;
  return typeof entry?.[key] === 'string' ? (entry[key] as string) : '';
}

function validNumber(id: WalletId, raw: string): boolean {
  if (id === 'multicaxia') return /^9[0-9]{8}$/.test(raw.replace(/\D/g, ''));
  return /^[A-Za-z0-9]{20,34}$/.test(raw.replace(/[^A-Za-z0-9]/g, ''));
}

export interface WalletSettingsProps {
  value: Settings;
  busy: boolean;
  onSave: (data: Record<string, unknown>) => void;
}

/** Numbers/IBAN and holders of the payment methods shown to customers on the payment page. */
export function WalletSettings({ value, busy, onSave }: WalletSettingsProps) {
  const [problem, setProblem] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const wallets: Record<string, { number: string; holder: string }> = {};
    for (const [id, name] of WALLETS) {
      const bank = id === 'transferencia';
      const number = String(form.get(`${id}_number`) ?? '').trim();
      const holder = String(form.get(`${id}_holder`) ?? '').trim();
      if (!validNumber(id, number)) return setProblem(`${name}: ${bank ? 'indique um IBAN válido.' : 'indique um número angolano válido com 9 algarismos.'}`);
      if (holder.length < 3 || holder.length > 100) return setProblem(`${name}: indique o nome completo do titular.`);
      wallets[id] = { number, holder };
    }
    setProblem('');
    onSave({ payment_wallets: wallets, seller_notice: String(form.get('seller_notice') ?? '').trim() });
  }
  return (
    <form className="bg-card border rounded-xl p-6 space-y-5" onSubmit={submit}>
      <h2 className="font-semibold text-xl">Formas de pagamento</h2>
      <p className="text-sm text-muted-foreground">Estes dados aparecem ao cliente na página de pagamento, depois de gerar o pedido.</p>
      {WALLETS.map(([id, name]) => {
        const bank = id === 'transferencia';
        return (
          <fieldset key={id} className="grid sm:grid-cols-2 gap-4">
            <legend className="font-semibold text-sm mb-3">{name}</legend>
            <label className="block text-sm">
              {bank ? 'IBAN' : 'Número'}
              <Input className="bg-card mt-2" name={`${id}_number`} inputMode={bank ? 'text' : 'numeric'} maxLength={bank ? 40 : 9} required defaultValue={read(value.payment_wallets, id, 'number')} />
            </label>
            <label className="block text-sm">
              Titular
              <Input className="bg-card mt-2" name={`${id}_holder`} maxLength={100} required defaultValue={read(value.payment_wallets, id, 'holder')} />
            </label>
          </fieldset>
        );
      })}
      <label className="block text-sm">
        Identidade do vendedor e relação com os titulares (opcional)
        <Input className="bg-card mt-2" name="seller_notice" maxLength={500} defaultValue={value.seller_notice} placeholder="Texto mostrado ao cliente junto das instruções" />
      </label>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <Button disabled={busy}>Guardar formas de pagamento</Button>
    </form>
  );
}
