import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

const ICON = '/favicon.svg';

/** Registra o service worker do painel (necessario para instalar como app e mostrar notificacoes). */
async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    return existing ?? (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
  } catch {
    return null;
  }
}

async function notify(title: string, body: string, tag: string, url: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options: NotificationOptions = { body, icon: ICON, badge: ICON, tag, data: { url } };
  try {
    const reg = await registerWorker();
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    // Notificacoes indisponiveis neste dispositivo: ignorar sem interromper o painel.
  }
}

/**
 * Prepara o painel para ser instalado como app e avisa quando chega um novo comprovativo.
 * A notificacao aparece enquanto o painel estiver aberto (mesmo noutro separador).
 */
export function useProofNotifications(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let active = true;

    void registerWorker();

    const askPermission = () => {
      if (!('Notification' in window)) return;
      if (Notification.permission !== 'default') return;
      Notification.requestPermission().catch(() => undefined);
    };

    // Pede a autorizacao no primeiro toque/clique, que e quando o navegador permite.
    if ('Notification' in window && Notification.permission === 'default') {
      window.addEventListener('pointerdown', askPermission, { once: true });
      window.addEventListener('keydown', askPermission, { once: true });
    }

    const channel = supabase
      .channel('admin-proofs-' + crypto.randomUUID())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'payment_proofs' }, (payload) => {
        if (!active) return;
        const proof = payload.new as { order_id?: string; wallet?: string } | null;
        if (!proof?.order_id) return;
        const orderId = proof.order_id;
        const wallet = proof.wallet ?? 'carteira';
        void (async () => {
          const { data } = await supabase
            .from('orders')
            .select('order_number, customer_name, is_test')
            .eq('id', orderId)
            .maybeSingle();
          if (!active || !data || data.is_test) return;
          await notify(
            `Comprovativo · #${data.order_number}`,
            `${data.customer_name} enviou um comprovativo (${wallet}). Confirme o pagamento no painel.`,
            `proof-${orderId}`,
            '/admin?tab=orders',
          );
        })();
      })
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener('pointerdown', askPermission);
      window.removeEventListener('keydown', askPermission);
      void supabase.removeChannel(channel);
    };
  }, [enabled]);
}
