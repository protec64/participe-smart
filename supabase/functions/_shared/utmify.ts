import type { adminClient } from './manual.ts';

const ENDPOINT = 'https://api.utmify.com.br/api-credentials/orders';
const PAID = ['paid', 'preparing', 'shipped', 'delivered'];
const PLATFORM = 'Kamba Card';

type Db = ReturnType<typeof adminClient>;

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Token of the UTMify API, or null when the integration is off or there is no token saved. */
async function credentials(db: Db): Promise<string | null> {
  const { data: cfg } = await db
    .from('checkout_settings')
    .select('utmify_enabled,utmify_api_token')
    .eq('id', 1)
    .maybeSingle();
  if (!cfg) return null;
  const settings = cfg as unknown as { utmify_enabled?: boolean; utmify_api_token?: string };
  const token = text(settings.utmify_api_token);
  if (settings.utmify_enabled !== true || !token) return null;
  return token;
}

async function post(token: string, payload: unknown): Promise<{ ok: boolean; code: number }> {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-token': token },
      body: JSON.stringify(payload),
    });
    return { ok: res.ok, code: res.status };
  } catch {
    return { ok: false, code: 0 };
  }
}

/** Leaves a note in the order history so a refused UTMify sale is visible in the admin panel. */
async function noteFailure(db: Db, order: { id: string; status: string }, label: string, error: string) {
  try {
    await db.from('order_history').insert({
      order_id: order.id,
      old_status: order.status,
      new_status: order.status,
      note: `UTMify: envio da venda «${label}» falhou. ${error}`,
    });
  } catch {
    // The history note is a convenience: never break the order flow because of it.
  }
}

/**
 * Sends the order to the UTMify webhook. Silent when the integration is off, the token is missing,
 * the order is a test or it was already sent in this status. Never breaks the order flow.
 */
export async function sendUtmifyOrder(db: Db, orderId: string): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { data: order } = await db.from('orders').select('*').eq('id', orderId).maybeSingle();
  if (!order || order.deleted_at || order.is_test) return { ok: true, skipped: true };

  const token = await credentials(db);
  if (!token) return { ok: true, skipped: true };

  const status = PAID.includes(order.status) ? 'paid' : order.status === 'cancelled' ? 'refused' : 'waiting_payment';
  const sentColumn = status === 'paid' ? 'utmify_paid_at' : status === 'refused' ? 'utmify_refused_at' : 'utmify_created_at';
  if (order[sentColumn]) return { ok: true, skipped: true };

  const utm = (order.utm ?? {}) as Record<string, unknown>;
  const payload = {
    orderId: order.id,
    platform: PLATFORM,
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

  const res = await post(token, payload);
  if (!res.ok) {
    const error = res.code
      ? `A UTMify recusou a venda (código ${res.code}). Confirme o token da API.`
      : 'Não foi possível contactar a UTMify.';
    // The waiting_payment notice is sent on order creation: only failures of the paid/refused sale are noted.
    if (status !== 'waiting_payment') await noteFailure(db, order, status, error);
    return { ok: false, error };
  }
  await db.from('orders').update({ [sentColumn]: new Date().toISOString() }).eq('id', order.id);
  return { ok: true };
}

/**
 * Sends a fictional, already approved sale to UTMify. Used by the admin panel to check the
 * integration without creating a real order. Nothing is written to the orders table.
 */
export async function sendUtmifyTestOrder(db: Db): Promise<{ ok: boolean; error?: string }> {
  const token = await credentials(db);
  if (!token) {
    return { ok: false, error: 'Active o envio para a UTMify e guarde o token da API antes de enviar a venda de teste.' };
  }
  const now = new Date();
  const payload = {
    orderId: `teste-${now.getTime()}`,
    platform: PLATFORM,
    paymentMethod: 'pix',
    status: 'paid',
    createdAt: now.toISOString(),
    approvedDate: now.toISOString(),
    refundedAt: null,
    customer: {
      name: 'Cliente de teste',
      email: 'teste@kambacard.co',
      phone: '244900000000',
      document: null,
    },
    product: {
      id: 'teste',
      name: 'Venda de teste · Kamba Card',
      quantity: 1,
      priceInCents: 10000,
    },
    trackingParameters: {
      src: null,
      sck: null,
      utm_source: 'teste',
      utm_medium: null,
      utm_campaign: 'teste-webhook',
      utm_content: null,
      utm_term: null,
      utm_id: null,
      utm_id_ext: null,
      gclid: null,
      fbclid: null,
    },
    commission: {
      totalPriceInCents: 10000,
      gatewayFeeInCents: 0,
      userCommissionInCents: 10000,
      fixedFee: 0,
    },
    isTest: false,
  };

  const res = await post(token, payload);
  if (!res.ok) {
    return {
      ok: false,
      error: res.code
        ? `A UTMify recusou a venda de teste (código ${res.code}). Confirme o token da API.`
        : 'Não foi possível contactar a UTMify. Tente novamente.',
    };
  }
  return { ok: true };
}
