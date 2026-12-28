import type { adminClient } from './manual.ts';

const ENDPOINT = 'https://api.utmify.com.br/api-credentials/orders';
const PAID = ['paid', 'preparing', 'shipped', 'delivered'];

type Db = ReturnType<typeof adminClient>;

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Sends the order to the UTMify webhook. Silent when the integration is off, the token is missing,
 * the order is a test or it was already sent in this status. Never breaks the order flow.
 */
export async function sendUtmifyOrder(db: Db, orderId: string): Promise<void> {
  const { data: order } = await db.from('orders').select('*').eq('id', orderId).maybeSingle();
  if (!order || order.deleted_at || order.is_test) return;

  const { data: cfg } = await db
    .from('checkout_settings')
    .select('utmify_enabled,utmify_api_token')
    .eq('id', 1)
    .maybeSingle();
  if (!cfg) return;
  const settings = cfg as unknown as { utmify_enabled?: boolean; utmify_api_token?: string };
  const token = text(settings.utmify_api_token);
  if (settings.utmify_enabled !== true || !token) return;

  const status = PAID.includes(order.status) ? 'paid' : order.status === 'cancelled' ? 'refused' : 'waiting_payment';
  const sentColumn = status === 'paid' ? 'utmify_paid_at' : status === 'refused' ? 'utmify_refused_at' : 'utmify_created_at';
  if (order[sentColumn]) return;

  const utm = (order.utm ?? {}) as Record<string, unknown>;
  const payload = {
    orderId: order.id,
    platform: 'Kamba Card',
    paymentMethod: 'pix',
    status,
    createdAt: order.created_at,
    approvedDate: status === 'paid' ? (order.paid_at ?? order.updated_at) : null,
    refundedAt: null,
    customer: {
      name: order.customer_name,
      email: text(order.email),
      phone: order.phone,
      document: null,
    },
    product: {
      id: order.product_id,
      name: order.product_name,
      quantity: order.quantity,
      priceInCents: order.unit_price_cents,
    },
    trackingParameters: {
      src: null,
      sck: null,
      utm_source: text(utm.utm_source),
      utm_medium: text(utm.utm_medium),
      utm_campaign: text(utm.utm_campaign),
      utm_content: text(utm.utm_content),
      utm_term: text(utm.utm_term),
      utm_id: text(utm.utm_id),
      utm_id_ext: null,
      gclid: null,
      fbclid: text(order.fbclid),
    },
    commission: {
      totalPriceInCents: order.total_cents,
      gatewayFeeInCents: 0,
      userCommissionInCents: order.total_cents,
      fixedFee: 0,
    },
    isTest: false,
  };

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-token': token },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return;
    await db.from('orders').update({ [sentColumn]: new Date().toISOString() }).eq('id', order.id);
  } catch {
    // A falha de envio para a UTMify nunca afecta a encomenda.
  }
}
