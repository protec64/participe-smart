import { ShieldAlert } from 'lucide-react';

export interface PaymentInstructionsProps {
  walletName: string;
  sellerNotice: string;
}

export function PaymentInstructions({ walletName, sellerNotice }: PaymentInstructionsProps) {
  const steps = [
    `Aceda à sua carteira ${walletName}.`,
    'Seleccione a opção de transferência de dinheiro.',
    'Introduza o número indicado acima.',
    'Introduza o valor exacto do seu pedido.',
    'Verifique se o nome do destinatário corresponde ao indicado.',
    `Confirme a transferência na sua carteira ${walletName}.`,
    'Guarde o comprovativo e envie-o abaixo.',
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
        Nunca pedimos o PIN nem códigos de segurança da sua carteira. Não os partilhe com ninguém.
      </p>
    </section>
  );
}
