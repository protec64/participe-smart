import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { capability, invoke } from '@/features/checkout/api';
import { statusLabels, type ReceiptResponse } from '@/features/checkout/types';
import { ReceiptSummary } from '@/features/checkout/Summary';
import { OrderLoading } from '@/features/checkout/OrderLoading';
import { PaymentFlow } from '@/features/checkout/payment/PaymentFlow';
import { onConsentChange } from '@/lib/consent';
import { currentPermission, trackOrderEvent } from '@/features/tracking/tracker';

const CONFIRMED = ['paid', 'preparing', 'shipped', 'delivered'];

/** Payment page of a saved order. The order is recovered from this device, so a reload never duplicates it. */
export default function OrderReceipt() {
  const { id = '1' } = useParams();
  const cap = capability(id);
  async function syncConsent() {
    await invoke('manual-checkout', { action: 'consent', capability: cap, ...(await currentPermission()) });
  }
  const query = useQuery({
    queryKey: ['receipt', cap],
    queryFn: async () => {
      await syncConsent();
      return invoke<ReceiptResponse>('manual-checkout', { action: 'receipt', capability: cap });
    },
  });
  useEffect(() => onConsentChange(() => { void syncConsent().catch(() => query.refetch()); }), [cap]);
  // Lead in the browser: once per order on this device, never again on reload. The server sent the same event ID.
  const order = query.data?.order;
  const payment = query.data?.payment;
  const leadId = query.data?.events?.Lead;
  useEffect(() => { if (order) void trackOrderEvent('Lead', leadId, order); }, [order, leadId]);

  const askedAgain = order?.status === 'proof_rejected' || (order?.status !== 'proof_review' && payment?.proof?.status === 'resubmit_requested');
  return (
    <main className="checkout-theme min-h-screen bg-background text-foreground px-4 py-6 md:py-12">
      <section className="max-w-lg mx-auto bg-card border rounded-xl p-5 md:p-7 space-y-5">
        {query.isPending ? (
          <OrderLoading />
        ) : query.error ? (
          <>
            <p role="alert">{query.error.message}</p>
            <Button onClick={() => query.refetch()}>Tentar novamente</Button>
          </>
        ) : !order ? (
          <>
            <h1 className="font-semibold text-xl">Nenhuma encomenda neste dispositivo</h1>
            <a className="underline" href={`/checkout/${id}` + window.location.search}>Voltar ao checkout</a>
          </>
        ) : order.status === 'proof_review' ? (
          <div role="status" className="text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-primary mx-auto" aria-hidden="true" />
            <h1 className="text-xl font-semibold">Comprovativo enviado com sucesso!</h1>
            <p className="text-sm text-muted-foreground leading-6">Recebemos o seu comprovativo de pagamento. A nossa equipa irá verificar a transferência e confirmar o seu pedido assim que o pagamento for identificado.</p>
            <p className="text-sm">Pedido nº <strong>#{order.order_number}</strong></p>
            <ReceiptSummary order={order} />
            <p className="text-xs font-semibold bg-accent rounded-lg py-2 flex items-center justify-center gap-2"><Clock className="w-4 h-4" aria-hidden="true" />{statusLabels.proof_review}</p>
          </div>
        ) : CONFIRMED.includes(order.status) || order.status === 'cancelled' ? (
          <div className="text-center space-y-3">
            {order.status !== 'cancelled' && <CheckCircle2 className="w-12 h-12 text-primary mx-auto" aria-hidden="true" />}
            <h1 className="text-xl font-semibold">{order.status === 'cancelled' ? 'Encomenda cancelada' : 'Pagamento confirmado'}</h1>
            <p className="text-sm">Pedido nº <strong>#{order.order_number}</strong></p>
            <ReceiptSummary order={order} />
            <p className="text-xs font-semibold bg-accent rounded-lg py-2">{statusLabels[order.status]}</p>
          </div>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-xl font-semibold">Finalize o seu pagamento</h1>
              <p className="text-sm mt-2">Pedido nº <strong>#{order.order_number}</strong></p>
            </div>
            {askedAgain && (
              <p role="alert" className="text-sm border border-destructive text-destructive rounded-lg p-3 flex gap-2 items-start">
                <CircleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {order.status === 'proof_rejected' ? 'Não foi possível validar o comprovativo enviado. Envie um novo comprovativo.' : 'A nossa equipa pediu um novo comprovativo. Envie-o abaixo.'}
              </p>
            )}
            <ReceiptSummary order={order} />
            {payment && <PaymentFlow capability={cap} order={order} payment={payment} />}
          </>
        )}
      </section>
      <footer className="text-center text-xs text-muted-foreground mt-5"><a href={'/privacidade' + window.location.search}>Privacidade</a></footer>
    </main>
  );
}
