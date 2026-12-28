import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { invoke } from '@/features/checkout/api';

interface Row { utmify_enabled: boolean; utmify_api_token: string; updated_at: string }

function Form({ value }: { value: Row }) {
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(value.utmify_enabled);
  const [token, setToken] = useState(value.utmify_api_token);
  const [problem, setProblem] = useState('');
  const [testResult, setTestResult] = useState('');
  const [resendResult, setResendResult] = useState('');

  const save = useMutation({
    mutationFn: async () => {
      if (enabled && !token.trim()) throw new Error('Indique o token da API da UTMify para activar o envio.');
      const patch: Record<string, unknown> = {
        utmify_enabled: enabled,
        utmify_api_token: token.trim(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('checkout_settings').update(patch as never).eq('id', 1);
      if (error) throw error;
    },
    onMutate: () => setProblem(''),
    onError: (e: Error) => setProblem(e.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-utmify'] }),
  });

  const testOrder = useMutation({
    mutationFn: async () => {
      const r = await invoke<{ utmify?: { ok: boolean; error?: string } }>('manual-admin', { action: 'utmify_test' });
      if (!r.utmify || !r.utmify.ok) throw new Error(r.utmify?.error ?? 'Não foi possível enviar a venda de teste.');
      return r.utmify;
    },
    onMutate: () => setTestResult(''),
    onSuccess: () => setTestResult('🟢 Venda de teste aprovada enviada para a UTMify.'),
    onError: (e: Error) => setTestResult(`🔴 ${e.message}`),
  });

  const resendLast = useMutation({
    mutationFn: async () => {
      const r = await invoke<{ utmify?: { ok: boolean; error?: string; skipped?: boolean }; order?: { order_number?: string } }>('manual-admin', { action: 'utmify_resend_last' });
      if (!r.utmify || !r.utmify.ok) throw new Error(r.utmify?.error ?? 'Não foi possível reenviar a última venda paga.');
      return r.order;
    },
    onMutate: () => setResendResult(''),
    onSuccess: (order) => setResendResult(`🟢 Última venda paga${order?.order_number ? ` (#${order.order_number})` : ''} reenviada para a UTMify.`),
    onError: (e: Error) => setResendResult(`🔴 ${e.message}`),
  });

  return (
    <form className="bg-card border rounded-xl p-6 space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p role="status" className="text-sm font-medium border rounded-lg px-3 py-2.5">
        {enabled && token.trim() ? '🟢 Envio para a UTMify activo' : '⚪ Envio para a UTMify desligado'}
      </p>
      <label className="flex items-center justify-between gap-4 text-sm border rounded-lg px-3 py-2.5">
        <span>Enviar encomendas para a UTMify<span className="block text-xs text-muted-foreground">Aguarda pagamento, pago e recusado</span></span>
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enviar encomendas para a UTMify" />
      </label>
      <label className="block text-sm">Token da API UTMify
        <Input className="bg-card mt-2" value={token} maxLength={500} autoComplete="off" placeholder="x-api-token" onChange={(e) => setToken(e.target.value.trim())} />
      </label>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {save.isSuccess && !problem && <p role="status" className="text-sm">Configurações guardadas.</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={save.isPending}>Guardar UTMify</Button>
        <Button type="button" variant="outline" disabled={testOrder.isPending} onClick={() => testOrder.mutate()}>
          {testOrder.isPending ? 'A enviar…' : 'Enviar venda de teste aprovada'}
        </Button>
        <Button type="button" variant="outline" disabled={resendLast.isPending} onClick={() => resendLast.mutate()}>
          {resendLast.isPending ? 'A reenviar…' : 'Reenviar última venda paga'}
        </Button>
      </div>
      {testResult && <p role="status" className="text-sm">{testResult}</p>}
      {resendResult && <p role="status" className="text-sm">{resendResult}</p>}
      <p className="text-xs text-muted-foreground">O token é copiado da UTMify (Integrações → Webhook / API) e fica guardado nas configurações da loja. As encomendas de teste não são enviadas. A venda de teste aprovada é fictícia: aparece na UTMify mas não cria encomenda nem soma na receita desta loja. Guarde o token antes de a enviar. «Reenviar última venda paga» reenvia a encomenda paga mais recente mesmo que já tenha sido enviada antes.</p>
    </form>
  );
}

export function UtmifySettings() {
  const q = useQuery({
    queryKey: ['admin-utmify'],
    queryFn: async () => {
      const { data, error } = await supabase.from('checkout_settings').select('*').eq('id', 1).maybeSingle();
      if (error || !data) throw new Error('Não foi possível carregar as configurações');
      const row = data as unknown as Row;
      return {
        utmify_enabled: row.utmify_enabled === true,
        utmify_api_token: row.utmify_api_token ?? '',
        updated_at: row.updated_at,
      };
    },
  });

  return (
    <section className="space-y-4 max-w-2xl pt-4">
      <h2 className="font-semibold text-xl">UTMify · Webhook de encomendas</h2>
      {q.isPending ? <p role="status">A carregar configurações…</p> : q.error ? <p role="alert">{q.error.message}</p> : <Form key={q.data.updated_at} value={q.data} />}
    </section>
  );
}
