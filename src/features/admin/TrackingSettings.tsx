import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { invoke } from '@/features/checkout/api';
import type { Settings } from '@/features/checkout/types';
import { UtmifySettings } from './UtmifySettings';

const EVENTS: [string, string][] = [
  ['PageView', 'Ao entrar em qualquer página pública'],
  ['ViewContent', 'Quando o conteúdo principal da página carrega'],
  ['InitiateCheckout', 'Ao abrir um checkout válido'],
  ['Lead', 'Quando a encomenda é guardada (aguardando pagamento)'],
  ['Contact', 'Clique de contacto (já não é usado: o pagamento passou para o site)'],
  ['Purchase', 'Só após confirmar o pagamento no painel'],
];
interface Connection { ok: boolean; pixel_name?: string; last_fired_time?: string | null; error?: string }

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm border rounded-lg px-3 py-2.5">
      <span>{label}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

function Form({ value }: { value: Settings }) {
  const qc = useQueryClient();
  const [name, setName] = useState(value.meta_integration_name);
  const [pixelId, setPixelId] = useState(value.pixel_id);
  const [testCode, setTestCode] = useState(value.meta_test_event_code);
  const [pixel, setPixel] = useState(value.meta_pixel_enabled);
  const [capi, setCapi] = useState(value.meta_capi_enabled);
  const [testMode, setTestMode] = useState(value.meta_test_mode);
  const [events, setEvents] = useState<Record<string, boolean>>(() => ({ ...(value.meta_events_enabled as Record<string, boolean>) }));
  const [connection, setConnection] = useState<Connection | null>(null);
  const [problem, setProblem] = useState('');

  const save = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Indique o nome da integração.');
      if (pixelId && !/^[0-9]{5,30}$/.test(pixelId)) throw new Error('O Pixel ID deve ter apenas algarismos.');
      if (!/^[A-Za-z0-9_-]{0,40}$/.test(testCode)) throw new Error('Código de teste inválido.');
      if (testMode && !testCode) throw new Error('Indique o código de eventos de teste para activar o modo de teste.');
      const { error } = await supabase.from('checkout_settings').update({ meta_integration_name: name.trim(), pixel_id: pixelId, meta_test_event_code: testCode, meta_pixel_enabled: pixel, meta_capi_enabled: capi, meta_test_mode: testMode, meta_events_enabled: events, updated_at: new Date().toISOString() }).eq('id', 1);
      if (error) throw error;
    },
    onMutate: () => setProblem(''),
    onError: (e) => setProblem(e.message),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-settings'] }); qc.invalidateQueries({ queryKey: ['admin-tracking'] }); },
  });
  const test = useMutation({
    mutationFn: () => invoke<{ connection: Connection }>('manual-admin', { action: 'test_connection' }),
    onSuccess: (r) => setConnection(r.connection),
    onError: (e) => setConnection({ ok: false, error: e.message }),
  });

  const status = !value.pixel_id ? { icon: '🔴', text: 'Pixel ID em falta' } : !value.meta_pixel_enabled && !value.meta_capi_enabled ? { icon: '⚪', text: 'Integração desactivada' } : value.meta_test_mode ? { icon: '🟡', text: 'Modo de teste: os eventos do servidor vão para «Testar eventos» e não contam nas campanhas' } : { icon: '🟢', text: 'Activa em produção' };

  return (
    <form className="bg-card border rounded-xl p-6 space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p role="status" className="text-sm font-medium border rounded-lg px-3 py-2.5">{status.icon} Estado da integração: {status.text}</p>
      <label className="block text-sm">Nome da integração<Input className="bg-card mt-2" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block text-sm">Meta Pixel ID<Input className="bg-card mt-2" inputMode="numeric" value={pixelId} maxLength={30} onChange={(e) => setPixelId(e.target.value.replace(/\D/g, ''))} /></label>
      <div className="text-sm border rounded-lg px-3 py-2.5">
        <p className="font-medium">Token de acesso da Conversions API</p>
        <p className="text-xs text-muted-foreground mt-1">Não é necessário colar um token: o acesso é feito pela ligação Meta do projecto, guardada de forma protegida no servidor e nunca enviada para o navegador. Para a trocar, peça no chat «reconectar Meta».</p>
      </div>
      <label className="block text-sm">Código de eventos de teste (Test Event Code)<Input className="bg-card mt-2" value={testCode} maxLength={40} placeholder="TEST12345" onChange={(e) => setTestCode(e.target.value.trim())} /></label>
      <div className="grid sm:grid-cols-3 gap-3">
        <Toggle label="Meta Pixel" hint="Navegador" checked={pixel} onChange={setPixel} />
        <Toggle label="Conversions API" hint="Servidor" checked={capi} onChange={setCapi} />
        <Toggle label="Modo de teste" hint="Usa o código de teste" checked={testMode} onChange={setTestMode} />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium mb-2">Eventos</legend>
        {EVENTS.map(([event, hint]) => <Toggle key={event} label={event} hint={hint} checked={events[event] !== false} onChange={(v) => setEvents((old) => ({ ...old, [event]: v }))} />)}
      </fieldset>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {save.isSuccess && !problem && <p role="status" className="text-sm">Configurações guardadas.</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={save.isPending}>Guardar configurações</Button>
        <Button type="button" variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>{test.isPending ? 'A testar…' : 'Testar conexão'}</Button>
      </div>
      {connection && <p role="status" className="text-sm">{connection.ok ? `🟢 Ligação à Meta confirmada: Pixel «${connection.pixel_name}»${connection.last_fired_time ? ` · último evento recebido em ${new Date(connection.last_fired_time).toLocaleString('pt-PT', { timeZone: 'Africa/Maputo' })}` : ''}. O teste usa as configurações guardadas.` : `🔴 ${connection.error}`}</p>}
      <p className="text-xs text-muted-foreground">O Pixel não é carregado no painel nem na página de início de sessão. Na pré-visualização só há envios com o modo de teste activo. A medição respeita as escolhas de privacidade guardadas e o sinal de privacidade do navegador de cada visitante.</p>
    </form>
  );
}

export function TrackingSettings() {
  const q = useQuery({
    queryKey: ['admin-tracking'],
    queryFn: async () => {
      const { data, error } = await supabase.from('checkout_settings').select('*').eq('id', 1).maybeSingle();
      if (error || !data) throw new Error('Não foi possível carregar as configurações');
      return data;
    },
  });
  return (
    <section className="space-y-5 max-w-2xl">
      <h2 className="font-semibold text-xl">Rastreamento e Integrações</h2>
      {q.isPending ? <p role="status">A carregar configurações…</p> : q.error ? <p role="alert">{q.error.message}</p> : <Form key={q.data.updated_at} value={q.data} />}
      <UtmifySettings />
    </section>
  );
}
