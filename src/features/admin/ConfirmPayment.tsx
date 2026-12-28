import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { invoke } from '@/features/checkout/api';
import { money, provinces, type Order } from '@/features/checkout/types';
import { Choice } from './Controls';

export const PAYMENT_METHODS = ['M-Pesa', 'e-Mola', 'mKesh', 'MULTICAIXA Express', 'Transferência bancária', 'Outro'] as const;
const UNSET = 'unset';

interface ConfirmResult {
  meta?: { state: string; error?: string | null } | null;
  utmify?: { ok: boolean; skipped?: boolean; error?: string } | null;
}

function metaMessage(state?: string): string {
  if (state === 'sent') return 'Pagamento confirmado. Purchase aceite pela Meta.';
  if (state === 'failed') return 'Pagamento confirmado. O envio do Purchase falhou e será tentado de novo automaticamente.';
  if (state === 'blocked') return 'Pagamento confirmado. Purchase não enviado (sem permissão de publicidade, teste ou evento desactivado).';
  return 'Pagamento confirmado.';
}

function utmifyMessage(u?: { ok: boolean; skipped?: boolean; error?: string } | null): string {
  if (!u) return '';
  if (u.ok && u.skipped) return ' UTMify: envio ignorado (integração desligada, sem token ou encomenda de teste).';
  if (u.ok) return ' UTMify: venda aprovada enviada.';
  return ` UTMify: falhou — ${u.error ?? 'motivo desconhecido'}. Registe-se no histórico da encomenda.`;
}

function initialMethod(defaultMethod?: string): string {
  return defaultMethod && (PAYMENT_METHODS as readonly string[]).includes(defaultMethod) ? defaultMethod : UNSET;
}

/** Confirmação manual e explícita do pagamento. Só esta acção cria o evento Purchase. */
export function ConfirmPayment({ order, className, defaultMethod }: { order: Order; className?: string; defaultMethod?: string }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<string>(initialMethod(defaultMethod));
  const [reference, setReference] = useState('');
  const [result, setResult] = useState('');
  const [utmifyResult, setUtmifyResult] = useState('');
  const qc = useQueryClient();
  const confirm = useMutation({
    mutationFn: () =>
      invoke<ConfirmResult>('manual-admin', {
        action: 'confirm_payment',
        order_id: order.id,
        expected_total: order.total_cents,
        method: method === UNSET ? undefined : method,
        reference: reference.trim() || undefined,
      }),
    onSuccess: (r) => {
      setResult(metaMessage(r.meta?.state));
      setUtmifyResult(utmifyMessage(r.utmify));
      setOpen(false);
      for (const key of ['admin-orders', 'admin-metrics', 'admin-order', 'admin-meta-events']) qc.invalidateQueries({ queryKey: [key] });
    },
  });

  if (order.paid_at)
    return (
      <div className={className}>
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
          <Check className="w-4 h-4" aria-hidden="true" />
          PAGAMENTO CONFIRMADO
        </p>
        {result && <p role="status" className="text-xs text-muted-foreground mt-1">{result}</p>}
        {utmifyResult && <p role="status" className="text-xs text-muted-foreground mt-1">{utmifyResult}</p>}
      </div>
    );
  if (order.status === 'cancelled') return null;

  const rows: [string, string][] = [
    ['Encomenda', `#${order.order_number}`],
    ['Cliente', order.customer_name],
    ['Produto', `${order.product_name} × ${order.quantity}`],
    ['Valor do produto', money(order.unit_price_cents * order.quantity)],
    ['Valor do frete', money(order.shipping_cents)],
    ['Valor total', money(order.total_cents)],
    ['Moeda', (provinces as readonly string[]).includes(order.province) ? 'AOA (kwanza)' : 'MZN (metical)'],
  ];
  return (
    <div className={className}>
      <Button className="font-semibold" onClick={() => { confirm.reset(); setOpen(true); }}>
        <Check className="w-4 h-4" aria-hidden="true" />
        CONFIRMAR PAGAMENTO
      </Button>
      <Dialog open={open} onOpenChange={(next) => !confirm.isPending && setOpen(next)}>
        <DialogContent className="checkout-theme bg-card text-card-foreground max-h-[90vh] overflow-y-auto">
          <DialogTitle>Confirmar pagamento</DialogTitle>
          <DialogDescription>Confirma que recebeu o pagamento desta encomenda?</DialogDescription>
          <dl className="text-sm divide-y border rounded-lg">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-3 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <Choice label="Método de pagamento" value={method} onChange={setMethod} options={[{ value: UNSET, label: 'Não indicado' }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: m }))]} />
          <label className="block text-sm">
            Referência da transacção (opcional)
            <Input className="bg-card mt-2" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
          </label>
          {order.is_test && <p className="text-xs text-muted-foreground">Encomenda de teste: fica fora das vendas reais e não envia Purchase.</p>}
          {confirm.error && <p role="alert" className="text-sm text-destructive">{confirm.error.message}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" disabled={confirm.isPending} onClick={() => setOpen(false)}>CANCELAR</Button>
            <Button disabled={confirm.isPending} onClick={() => confirm.mutate()}>{confirm.isPending ? 'A confirmar…' : 'CONFIRMAR RECEBIMENTO'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
