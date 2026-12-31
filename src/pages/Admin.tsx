import { useEffect,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Login } from '@/features/admin/Login';
import { Choice } from '@/features/admin/Controls';
import { Orders } from '@/features/admin/Orders';
import { Dashboard } from '@/features/admin/Dashboard';
import { Settings } from '@/features/admin/Settings';
import { EventHistory } from '@/features/admin/EventHistory';
import { TrackingSettings } from '@/features/admin/TrackingSettings';
import { useProofNotifications } from '@/features/admin/useProofNotifications';
import { cn } from '@/lib/utils';
export default function Admin(){const [session,setSession]=useState<Session|null>(null);const [loading,setLoading]=useState(true);const [params,setParams]=useSearchParams();const qc=useQueryClient();const tab=params.get('tab')??'dashboard';const period=params.get('period')??'7';const today=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Maputo'});const fromDate=params.get('from')??today;const toDate=params.get('to')??today;
 useEffect(()=>{supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false);});const {data}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);setLoading(false);});return()=>data.subscription.unsubscribe();},[]);
 const role=useQuery({queryKey:['admin-role',session?.user.id],enabled:!!session,queryFn:async()=>{const {data,error}=await supabase.rpc('has_role',{_user_id:session!.user.id,_role:'admin'});if(error)throw error;return data;}});
 // Instalacao do painel como app + aviso quando chega um comprovativo.
 useProofNotifications(!!role.data);
 useEffect(()=>{if(!role.data)return;const channel=supabase.channel('admin-orders-'+crypto.randomUUID()).on('postgres_changes',{event:'INSERT',schema:'public',table:'orders'},()=>{qc.invalidateQueries({queryKey:['admin-orders']});qc.invalidateQueries({queryKey:['admin-metrics']});}).on('postgres_changes',{event:'UPDATE',schema:'public',table:'orders'},()=>{qc.invalidateQueries({queryKey:['admin-orders']});qc.invalidateQueries({queryKey:['admin-metrics']});}).subscribe();return()=>{void supabase.removeChannel(channel);};},[role.data,qc]);
 function param(key:string,value:string){setParams(p=>{p.set(key,value);if(key==='tab')p.delete('page');return p;});}
 const midnight=new Date(today+'T00:00:00+02:00');let from:string;let to:string;if(period==='custom'){from=new Date(fromDate+'T00:00:00+02:00').toISOString();to=new Date(new Date(toDate+'T00:00:00+02:00').getTime()+86400000).toISOString();}else{const days=period==='today'?1:period==='yesterday'?1:Number(period)||7;from=new Date(midnight.getTime()-(period==='yesterday'?1:days-1)*86400000).toISOString();to=new Date(midnight.getTime()+(period==='yesterday'?0:1)*86400000).toISOString();}
 if(loading||session&&role.isPending)return <main className="checkout-theme bg-background text-foreground min-h-screen p-8" role="status">A verificar acesso…</main>;
 if(!session)return <Login/>;
 if(!role.data)return <main className="checkout-theme bg-background text-foreground min-h-screen p-8"><h1 className="text-xl font-semibold">Acesso não autorizado</h1><p className="my-4">Sessão iniciada como {session.user.email}. Esta conta não tem permissão para gerir encomendas.</p><Button onClick={()=>supabase.auth.signOut()}>Terminar sessão</Button></main>;
 return <div className="checkout-theme min-h-screen bg-background text-foreground"><header className="bg-card border-b"><div className="max-w-7xl mx-auto px-5 py-5 flex justify-between gap-3 items-center"><div><h1 className="font-bold text-xl">Gestão de encomendas</h1><p className="text-xs text-muted-foreground mt-1">Pagamento por carteira móvel com comprovativo</p></div><div className="flex items-center gap-3"><span className="text-xs hidden md:block">{session.user.email}</span><Button variant="outline" onClick={()=>supabase.auth.signOut()}>Sair</Button></div></div></header><main className="max-w-7xl mx-auto p-5 md:p-8"><nav className="flex flex-wrap gap-2 mb-7" aria-label="Painel">{[['dashboard','Visão geral'],['orders','Encomendas'],['events','Histórico de eventos Meta'],['tracking','Rastreamento e Integrações'],['settings','Configurações']].map(([value,label])=><Button key={value} variant={tab===value?'default':'outline'} onClick={()=>param('tab',value)}>{label}</Button>)}</nav>{tab!=='settings'&&tab!=='tracking'&&<div className="mb-7 grid sm:grid-cols-3 gap-4 max-w-2xl"><Choice label="Período · Africa/Maputo" value={period} onChange={v=>param('period',v)} options={[{value:'today',label:'Hoje'},{value:'yesterday',label:'Ontem'},{value:'7',label:'Últimos 7 dias'},{value:'30',label:'Últimos 30 dias'},{value:'custom',label:'Personalizado'}]}/>{period==='custom'&&<><label className="text-sm">De<Input className="bg-card mt-2" type="date" value={fromDate} onChange={e=>e.target.value&&param('from',e.target.value)}/></label><label className="text-sm">Até<Input className="bg-card mt-2" type="date" value={toDate} min={fromDate} onChange={e=>e.target.value&&param('to',e.target.value)}/></label></>}</div>}<div className={cn('pb-10')}>{tab==='settings'?<Settings/>:tab==='tracking'?<TrackingSettings/>:tab==='events'?<EventHistory from={from} to={to}/>:tab==='orders'?<Orders from={from} to={to}/>:<Dashboard from={from} to={to}/>}</div></main></div>;
}
