import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { invoke } from '@/features/checkout/api';
import { money, type Order, type PaymentProof } from '@/features/checkout/types';

interface ProofLink {
  view_url: string;
  download_url: string;
  mime_type: string;
}

const PROOF_STATE: Record<string, string> = {
  in_review: 'Em análise',
  confirmed: 'Pagamento confirmado',
  rejected: 'Recusado',
  resubmit_requested: 'Novo comprovativo solicitado',
};

export function sentAt(value: string): string {
  return new Date(value).toLocaleString('pt-PT', { timeZone: 'Africa/Maputo' });
}

/** The proof a customer sent for an order. Viewing, refusing or asking again never confirms the payment. */
export function ProofPanel({ order, proof }: { order: Order; proof?: PaymentProof }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const link = useMutation({
    mutationFn: () => invoke<ProofLink>('manual-admin', { action: 'proof_link', proof_id: proof?.id }),
    onSuccess: () => setOpen(true),
  });
  const review = useMutation({
    mutationFn: (decision: 'reject' | 'resubmit') => invoke('manual-admin', { action: 'review_proof', order_id: order.id, decision }),
    onSuccess: () => {
      for (const key of ['admin-orders', 'admin-metrics', 'admin-order']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
  if (!proof) return null;
  const inReview = order.status === 'proof_review' && proof.status === 'in_review';
  const busy = link.isPending || review.isPending;
  const error = link.error ?? review.error;
  return (
    <div className="border rounded-lg p-3 space-y-3 text-sm">
      <p>
        <strong>Comprovativo · {proof.wallet}</strong>
        <br />
        <span className="text-xs text-muted-foreground">Enviado em {sentAt(proof.created_at)} · {PROOF_STATE[proof.status] ?? proof.status}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => link.mutate()}>
          <Eye className="w-4 h-4" aria-hidden="true" />
          Visualizar comprovativo
        </Button>
        {inReview && (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm('Recusar este comprovativo? O cliente poderá enviar outro.')) review.mutate('reject'); }}>Recusar comprovativo</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm('Pedir um novo comprovativo ao cliente?')) review.mutate('resubmit'); }}>Solicitar novo comprovativo</Button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error.message}</p>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="checkout-theme bg-card text-card-foreground max-h-[90vh] overflow-y-auto">
          <DialogTitle>Comprovativo · #{order.order_number}</DialogTitle>
          <DialogDescription>{order.customer_name} · +{order.phone} · {order.product_name} · {money(order.total_cents)} · {proof.wallet} · {sentAt(proof.created_at)}</DialogDescription>
          {link.data && (link.data.mime_type === 'application/pdf'
            ? <iframe title="Comprovativo em PDF" src={link.data.view_url} className="w-full h-[60vh] border rounded-lg" />
            : <img src={link.data.view_url} alt="Comprovativo de pagamento" className="w-full max-h-[60vh] object-contain rounded-lg bg-muted" />)}
          {link.data && (
            <Button asChild variant="outline">
              <a href={link.data.download_url} target="_blank" rel="noopener noreferrer"><Download className="w-4 h-4" aria-hidden="true" />Descarregar comprovativo</a>
            </Button>
          )}
          <p className="text-xs text-muted-foreground">A ligação expira em cinco minutos. Confirme o pagamento apenas depois de ver o dinheiro na carteira.</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
