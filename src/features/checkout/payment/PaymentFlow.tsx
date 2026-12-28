import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { invoke } from '@/features/checkout/api';
import type { PaymentInfo, Receipt, ReceiptResponse, WalletId } from '@/features/checkout/types';
import { WalletPicker } from './WalletPicker';
import { PaymentInstructions } from './PaymentInstructions';
import { ProofUpload } from './ProofUpload';
import { prepareProof } from './proof';

export interface PaymentFlowProps {
  capability: string;
  order: Receipt;
  payment: PaymentInfo;
}

/** Wallet choice, instructions and proof upload. Sending a proof never confirms the payment. */
export function PaymentFlow({ capability, order, payment }: PaymentFlowProps) {
  const [walletId, setWalletId] = useState<WalletId | null>(null);
  const qc = useQueryClient();
  const wallet = payment.wallets.find((w) => w.id === walletId);

  const send = useMutation({
    mutationFn: async (chosen: File) => {
      const file = await prepareProof(chosen);
      const start = await invoke<{ path: string; token: string }>('manual-checkout', { action: 'proof_start', capability, wallet: walletId, mime: file.type, size: file.size });
      const upload = await supabase.storage.from('payment-proofs').uploadToSignedUrl(start.path, start.token, file, { contentType: file.type });
      if (upload.error) throw new Error('Não foi possível enviar o ficheiro. Verifique a ligação e tente novamente.');
      return invoke<ReceiptResponse>('manual-checkout', { action: 'proof_submit', capability, wallet: walletId, path: start.path });
    },
    onSuccess: (result) => qc.setQueryData(['receipt', capability], result),
    // Uma recusa quase sempre significa que o estado mudou noutro separador ou dispositivo:
    // recarregar o recibo mostra o estado real (por exemplo, comprovativo já em análise).
    onError: () => { void qc.invalidateQueries({ queryKey: ['receipt', capability] }); },
  });

  if (!payment.wallets.length) return <p role="status" className="text-sm text-muted-foreground">Os dados de pagamento ainda não estão disponíveis. Volte a esta página dentro de momentos.</p>;
  return (
    <div className="space-y-6">
      <WalletPicker wallets={payment.wallets} selected={walletId} totalCents={order.total_cents} onSelect={setWalletId} />
      {wallet && <PaymentInstructions walletId={wallet.id} walletName={wallet.name} sellerNotice={payment.seller_notice} />}
      <ProofUpload ready={!!wallet} pending={send.isPending} error={send.error?.message ?? ''} onSubmit={(file) => send.mutate(file)} onFileChange={() => send.reset()} />
    </div>
  );
}
