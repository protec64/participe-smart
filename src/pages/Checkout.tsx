import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, ArrowLeft, LockKeyhole, Check, ShoppingBag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Fields } from '@/features/checkout/Fields';
import { ProductSummary, FinancialSummary } from '@/features/checkout/Summary';
import { CheckoutHeader, Steps, DeliveryOptions, Processing, CheckoutFooter } from '@/features/checkout/CheckoutLayout';
import { formSchema, shippingAvailable, type CheckoutFields } from '@/features/checkout/validation';
import { capability, invoke, visitor } from '@/features/checkout/api';
import { validPrice, type ReceiptResponse } from '@/features/checkout/types';
import { onConsentChange } from '@/lib/consent';
import { currentPermission, trackCheckoutStart } from '@/features/tracking/tracker';
import { captureAttribution, readAttribution, metaIdentifiers } from '@/features/tracking/attribution';
import { cn } from '@/lib/utils';
import { OrderLoading } from '@/features/checkout/OrderLoading';

// Produtos marcados no catalogo com requires_address = false nao pedem morada de entrega.
const NO_ADDRESS = { province: 'Luanda', city: 'N/D', neighbourhood: 'N/D', reference_point: 'N/D' } as const;

export default function Checkout({ id: fixedId }: { id?: string } = {}) {
  const { id: paramId = '1' } = useParams();
  const id = fixedId ?? paramId;
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [consentReady, setConsentReady] = useState(false);
  const cap = capability(id);
  const form = useForm<CheckoutFields>({ resolver: zodResolver(formSchema), mode: 'onChange', defaultValues: { customer_name: '', phone: '', email: '', city: '', neighbourhood: '', street: '', house_number: '', reference_point: '', notes: '', quantity: 1, shipping_id: '', website: '' } });
  const query = useQuery({ queryKey: ['checkout-config', id], queryFn: async () => { const [p, s, c] = await Promise.all([supabase.from('checkout_products').select('*').eq('legacy_id', Number(id)).maybeSingle(), supabase.from('shipping_methods').select('*').eq('active', true).is('deleted_at', null), supabase.from('checkout_settings').select('*').eq('id', 1).maybeSingle()]); if (p.error || s.error || c.error) throw new Error('Não foi possível carregar o checkout'); if (!p.data || !c.data) throw new Error('Produto não encontrado'); return { product: p.data, shipping: s.data ?? [], settings: c.data }; } });
  // Sem morada: os campos de endereco ficam preenchidos com valores neutros, o passo 2 e saltado e o frete e zero.
  const requiresAddress = (query.data?.product as unknown as { requires_address?: boolean } | undefined)?.requires_address !== false;

  useEffect(() => {
    if (!query.data || requiresAddress) return;
    form.setValue('province', NO_ADDRESS.province);
    form.setValue('city', NO_ADDRESS.city);
    form.setValue('neighbourhood', NO_ADDRESS.neighbourhood);
    form.setValue('reference_point', NO_ADDRESS.reference_point);
    // Produtos sem entrega fisica usam o metodo de entrega sem custo (frete zero), escolhido automaticamente.
    const free = query.data.shipping.find(s => s.price_cents === 0 && shippingAvailable(s, NO_ADDRESS.province, query.data!.product.legacy_id));
    if (free && form.getValues('shipping_id') !== free.id) form.setValue('shipping_id', free.id, { shouldValidate: true });
  }, [query.data, requiresAddress, form]);

  useEffect(() => {
    let active = true;
    async function sync() {
      try {
        setConsentReady(false);
        await invoke('manual-checkout', { action: 'consent', capability: cap, ...await currentPermission() });
        if (active) setConsentReady(true);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }
    void sync();
    const unsub = onConsentChange(() => void sync());
    return () => { active = false; unsub(); };
  }, [cap]);

  // InitiateCheckout: as soon as a valid checkout is loaded and no order exists yet; never tied to typing or clicking.
  useEffect(() => {
    if (!consentReady || !query.data) return;
    const d = query.data;
    void invoke<ReceiptResponse>('manual-checkout', { action: 'receipt', capability: cap }).then(r => {
      if (r.order) { window.location.href = `/encomenda/${id}` + window.location.search; return; }
      if (d.settings.manual_enabled && d.product.active && validPrice(d.product.price_cents)) trackCheckoutStart(d.product.legacy_id, cap);
    }).catch(e => setError(e.message));
  }, [consentReady, query.data, cap, id]);

  // Attribution and Meta identifiers travel with the order only while advertising measurement is permitted.
  const create = useMutation({
    mutationFn: async (values: CheckoutFields) => {
      const d = query.data!;
      const shipping = d.shipping.find(s => s.id === values.shipping_id)!;
      const permission = await currentPermission();
      const utm: Record<string, string> = {};
      let ids: ReturnType<typeof metaIdentifiers> = {};
      if (permission.advertising) {
        captureAttribution();
        const { fbclid: _fbclid, fbc: _fbc, ...rest } = readAttribution();
        Object.assign(utm, rest, { visitor_id: visitor() });
        ids = metaIdentifiers();
      }
      return invoke<ReceiptResponse>('manual-checkout', { action: 'create', capability: cap, user_agent: navigator.userAgent, data: { ...values, phone: '244' + values.phone, product_id: d.product.id, expected_unit: d.product.price_cents, expected_shipping: shipping.price_cents, utm, fbclid: ids.fbclid, fbp: ids.fbp, fbc: ids.fbc, source_url: window.location.href } });
    },
    onSuccess: r => { if (r.order) window.location.href = `/encomenda/${id}` + window.location.search; },
    onError: e => setError(e.message),
  });

  async function next() {
    const keys = (step === 1 ? ['customer_name', 'phone', 'email'] : ['province', 'city', 'neighbourhood', 'street', 'house_number', 'reference_point', 'notes']) as (keyof CheckoutFields)[];
    if (await form.trigger(keys)) setStep(step === 1 && !requiresAddress ? 3 : step + 1);
  }

  if (query.isPending) return <main className="checkout-theme bg-background text-foreground min-h-screen flex items-center justify-center p-8"><OrderLoading /></main>;
  if (query.error) return <main className="checkout-theme bg-background text-foreground min-h-screen p-8"><p role="alert">{query.error.message}</p><Button onClick={() => query.refetch()}>Tentar novamente</Button></main>;
  const { product, shipping, settings } = query.data;
  const available = shipping.filter(s => shippingAvailable(s, form.watch('province'), product.legacy_id));
  const selected = available.find(s => s.id === form.watch('shipping_id'));
  const ready = settings.manual_enabled && product.active && validPrice(product.price_cents);
  if (create.isPending) return <Processing />;
  return (
    <div className={cn('checkout-theme min-h-screen bg-background text-foreground', `checkout-${settings.checkout_color}`)}>
      <CheckoutHeader settings={settings} />
      <main className="max-w-5xl mx-auto px-4 py-4 md:py-7">
        <div className="grid md:grid-cols-[1.15fr_1fr] gap-5 items-start">
          <div className="md:col-start-2 md:row-start-1 space-y-4">
            <ProductSummary product={product} quantity={form.watch('quantity')} />
            <div className="hidden md:block bg-card border rounded-xl p-5">
              <FinancialSummary product={product} quantity={form.watch('quantity')} shipping={selected} hideShipping={!requiresAddress} />
            </div>
          </div>
          <section className="md:col-start-1 md:row-start-1 space-y-4">
            <Steps step={step} requiresAddress={requiresAddress} />
            {!ready && <p role="status" className="bg-card border rounded-xl p-3 text-xs text-muted-foreground">{!product.active ? 'Este produto está desactivado.' : product.price_cents === null ? 'O preço deste produto ainda não foi definido.' : 'O checkout ainda não está disponível.'}</p>}
            <form className="bg-card border rounded-xl p-4 md:p-5" onSubmit={form.handleSubmit(v => create.mutate(v))}>
              <div key={step} className="checkout-step">
                <h2 className="text-base font-semibold mb-4">{step === 1 ? 'Dados pessoais' : step === 2 ? 'Morada de entrega' : requiresAddress ? 'Escolha o método de entrega' : 'Confirmar encomenda'}</h2>
                {step < 3 ? <Fields form={form} step={step} /> : (
                  <div className="space-y-4">
                    {requiresAddress && <DeliveryOptions methods={available} selected={form.watch('shipping_id')} onChange={v => form.setValue('shipping_id', v, { shouldValidate: true })} />}
                    <div className={cn(requiresAddress && 'border-t pt-4')}>
                      <FinancialSummary product={product} quantity={form.watch('quantity')} shipping={selected} hideShipping={!requiresAddress} />
                    </div>
                    <p className="text-xs text-muted-foreground">As instruções de pagamento serão disponibilizadas após o registo da encomenda.</p>
                  </div>
                )}
                <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" {...form.register('website')} />
                {error && <p role="alert" className="text-destructive text-xs mt-3">{error}</p>}
                <Button type={step === 3 ? 'submit' : 'button'} onClick={step < 3 ? next : undefined} disabled={create.isPending || !consentReady || (step === 3 && (!ready || (requiresAddress && !selected)))} className="w-full h-[52px] rounded-xl font-semibold mt-5">{step === 3 ? 'Finalizar encomenda' : 'Continuar'}<ArrowRight className="w-4 h-4" /></Button>
                {step > 1 && <button type="button" className="text-xs text-muted-foreground flex gap-1.5 mx-auto mt-3 items-center" onClick={() => setStep(!requiresAddress && step === 3 ? 1 : step - 1)}><ArrowLeft className="w-3 h-3" />Voltar</button>}
              </div>
            </form>
          </section>
        </div>
      </main>
      <CheckoutFooter>© {new Date().getFullYear()} kamba card</CheckoutFooter>
    </div>
  );
}
