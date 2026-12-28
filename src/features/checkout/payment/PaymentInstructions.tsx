import { ShieldAlert } from 'lucide-react';
import type { WalletId } from '@/features/checkout/types';

export interface PaymentInstructionsProps {
  walletId: WalletId;
  walletName: string;
  sellerNotice: string;
}

export function PaymentInstructions({ walletId, walletName, sellerNotice }: PaymentInstructionsProps) {
  const steps = walletId === 'transferencia'
    ? [
        'Abra a aplicação do seu banco (homebanking ou app).',
        'Selecione a opção de transferência bancária.',
        'Introduza o IBAN indicado acima.',
        'Introduza o valor total do pedido.',
        'Confira os dados do destinatário e confirme a transferência.',
        'Envie o comprovativo de pagamento.',
      ]
    : [
        `Abra a aplicação ${walletName}.`,
        'Selecione a opção Transferência Express.',
        'Introduza o número de telemóvel indicado.',
        'Introduza o valor total do pedido.',
        'Confira os dados do destinatário e confirme a transferência.',
        'Envie o comprovativo de pagamento.',
      ];
  return (
    <section aria-labelledby="payment-steps" className="space-y-3">
      <h2 id="payment-steps" className="font-semibold text-base">Como efectuar o pagamento</h2>
      <ol className="space-y-2 text-sm leading-6">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="w-6 h-6 shrink-0 rounded-full bg-accent text-xs font-semibold flex items-center justify-center" aria-hidden="true">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {sellerNotice && <p className="text-sm bg-muted rounded-lg p-3 leading-6">{sellerNotice}</p>}
      <p className="text-xs text-muted-foreground flex gap-2 items-start">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        Nunca partilhe o seu PIN ou códigos de segurança. Confira o destinatário antes de transferir.
      </p>
    </section>
  );
}
