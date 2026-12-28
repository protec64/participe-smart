import type { adminClient } from './manual.ts';
import { market } from './meta.ts';

const ENDPOINT = 'https://api.utmify.com.br/api-credentials/orders';
const PAID = ['paid', 'preparing', 'shipped', 'delivered'];
const PLATFORM = 'KambaCard';
const TRACKING_KEYS = ['src', 'sck', 'utm_source', 'utm_campaign', 'utm_medium', 'utm_content', 'utm_term'] as const;
// Cotação de 28/12/2026 (open.er-api.com): conversão dos pedidos para Real brasileiro (BRL) na UTMify.
export const UTMIFY_RATES_TO_BRL = {
  AOA: 0.006089,
  MZN: 0.088279,
} as const;

/** Converte centavos na moeda da encomenda (AOA ou MZN) para centavos de Real (BRL). */
export function toBrlCents(cents: number, currency: 'AOA' | 'MZN'): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  const converted = Math.round(cents * UTMIFY_RATES_TO_BRL[currency]);
  return Math.max(1, converted);
}

type Db = ReturnType<typeof adminClient>;
export type UtmifyTrackingParameters = Record<(typeof TRACKING_KEYS)[number], string | null>;

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Extrai os 7 parâmetros oficiais (secção 2.5), usando landing_url como reserva. */
export function buildTrackingParameters(utm: Record<string, unknown>): UtmifyTrackingParameters {
  let urlParams: URLSearchParams | null = null;
  const landing = text(utm.landing_url);
  if (landing) {
    try {
      urlParams = new URL(landing).searchParams;
    } catch {
      urlParams = null;
    }
  }
  const out = {} as UtmifyTrackingParameters;
  for (const key of TRACKING_KEYS) {
    out[key] = text(utm[key]) ?? text(urlParams?.get(key));
  }
  return out;
}

function customerEmail(order: { email?: unknown; phone?: unknown; order_number?: unknown }): string {
  const direct = text(order.email);
  if (direct && direct.includes('@')) return direct;
  const digits = String(order.phone ?? '').replace(/\D+/g, '');
  const tag = digits || String(order.order_number ?? 'cliente').toLowerCase().replace(/[^a-z0-9]/g, '') || 'cliente';
  return `cliente+${tag}@kambacard.co`;
}

/** UTMify espera "YYYY-MM-DD HH:MM:SS" (não ISO 8601 com T e Z). */
function utmifyDate(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(typeof value === 'string' ? value : String(value));
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** Token da API UTMify, ou null quando a integração está desligada / sem token guardado. */
async function credentials(db: Db): Promise<string | null> {
  const { data: cfg } = await db
    .from('checkout_settings')
    .select('utmify_enabled,utmify_api_token')
    .eq('id', 1)
    .maybeSingle();
  if (!cfg) return null;
  const settings = cfg as unknown as { utmify_enabled?: boolean; utmify_api_token?: string };
  const token = text(Deno.env.get('UTMIFY_API_TOKEN')) ?? text(settings.utmify_api_token);
  if (settings.utmify_enabled !== true || !token) return null;
  return token;
}

interface PostResult { ok: boolean; code: number; message: string | null }

async function post(token: string, payload: unknown): Promise<PostResult> {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-token': token },
      body: JSON.stringify(payload),
    });
    let message: string | null = null;
    try {
      const body = await res.json() as { message?: unknown; error?: unknown };
      if (typeof body?.message === 'string') message = body.message;
      else if (typeof body?.error === 'string') message = body.error;
    } catch {
      try {
        const raw = await res.text();
        if (raw) message = raw.slice(0, 200);
      } catch { /* nada a ler */ }
    }
    return { ok: res.ok, code: res.status, message };
  } catch {
    return { ok: false, code: 0, message: null };
  }
}

function refusalError(res: PostResult, kind: 'venda' | 'venda de teste'): string {
  const tail = res.message ? ` — ${res.message}` : '';
  if (!res.code) return `Não foi possível contactar a UTMify.${tail}`;
  if (res.code === 401 || res.code === 403) return `A UTMify recusou ${kind} (token inválido). Confirme o token da API.${tail}`;
  if (res.code === 400 || res.code === 422) return `A UTMify recusou ${kind} (dados inválidos).${tail}`;
  return `A UTMify recusou ${kind} (código ${res.code}).${tail}`;
}

/** Deixa uma nota no histórico para a recusa ficar visível no painel. */
async function noteFailure(db: Db, order: { id: string; status: string }, error: string) {
  try {
    await db.from('order_history').insert({
      order_id: order.id,
      old_status: order.status,
      new_status: order.status,
      note: `UTMify: ${error}`,
    });
  } catch {
    // A nota é conveniência: nunca quebra o fluxo da encomenda.
  }
}

/**
 * Envia a encomenda para a UTMify. Silencioso quando a integração está desligada, falta token,
 * é encomenda de teste ou já foi enviada neste estado. Nunca quebra o fluxo da encomenda.
 */
export async function sendUtmifyOrder(db: Db, orderId: string, options?: { force?: boolean }): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { data: order } = await db.from('orders').select('*').eq('id', orderId).maybeSingle();
  if (!order || order.deleted_at || order.is_test) return { ok: true, skipped: true };

  const token = await credentials(db);
  if (!token) return { ok: true, skipped: true };

  // Pago sempre que o estado de logística esteja à frente OU o pagamento foi confirmado (paid_at).
  const isPaid = PAID.includes(order.status) || Boolean(order.paid_at);
  const status = order.status === 'cancelled' ? 'refused' : isPaid ? 'paid' : 'waiting_payment';
  const sentColumn = status === 'paid' ? 'utmify_paid_at' : status === 'refused' ? 'utmify_refused_at' : 'utmify_created_at';
  const force = options?.force === true;
  if (!force && order[sentColumn]) return { ok: true, skipped: true };

  const utm = (order.utm ?? {}) as Record<string, unknown>;
  const phone = String(order.phone ?? '').replace(/\D+/g, '') || null;
  const ip = text(order.client_ip);
  const orderMarket = market(order.province);
  const country = orderMarket.country.toUpperCase();
  const unitBrlCents = toBrlCents(order.unit_price_cents, orderMarket.currency);
  const totalBrlCents = toBrlCents(order.total_cents, orderMarket.currency);
  const payload = {
    orderId: order.id,
    platform: PLATFORM,
    paymentMethod: totalBrlCents === 0 ? 'free_price' : 'pix',
    status,
    createdAt: utmifyDate(order.created_at),
    approvedDate: status === 'paid' ? utmifyDate(order.paid_at ?? order.updated_at) : null,
    refundedAt: null,
    customer: {
      name: text(order.customer_name) ?? 'Cliente',
      email: customerEmail(order),
      phone,
      document: null,
      country,
      ...(ip ? { ip } : {}),
    },
    products: [
      {
        id: String(order.product_id ?? ''),
        name: order.product_name,
        planId: null,
        planName: null,
        quantity: order.quantity,
        priceInCents: unitBrlCents,
      },
    ],
    trackingParameters: buildTrackingParameters(utm),
    commission: {
      totalPriceInCents: totalBrlCents,
      gatewayFeeInCents: 0,
      userCommissionInCents: totalBrlCents,
      currency: 'BRL',
    },
    isTest: false,
  };

  const res = await post(token, payload);
  if (!res.ok) {
    const error = refusalError(res, 'venda');
    // O aviso de "aguarda pagamento" é dispensável: só as falhas de venda paga/recusada ficam registadas.
    if (status !== 'waiting_payment') await noteFailure(db, order, error);
    return { ok: false, error };
  }
  await db.from('orders').update({ [sentColumn]: new Date().toISOString() }).eq('id', order.id);
  return { ok: true };
}

/**
 * Envia uma venda fictícia já aprovada para a UTMify. Serve para testar a integração sem
 * criar encomenda real. Nada é escrito na tabela de encomendas.
 */
export async function sendUtmifyTestOrder(db: Db, options?: { dryRun?: boolean }): Promise<{ ok: boolean; error?: string }> {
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
    createdAt: utmifyDate(now.toISOString()),
    approvedDate: utmifyDate(now.toISOString()),
    refundedAt: null,
    customer: {
      name: 'Cliente de teste',
      email: 'teste@kambacard.co',
      phone: '244900000000',
      document: null,
      country: 'AO',
    },
    products: [
      {
        id: 'teste',
        name: 'Venda de teste · Kamba Card',
        planId: null,
        planName: null,
        quantity: 1,
        priceInCents: 10000,
      },
    ],
    trackingParameters: {
      src: null,
      sck: null,
      utm_source: 'teste',
      utm_campaign: 'teste-webhook',
      utm_medium: null,
      utm_content: null,
      utm_term: null,
    },
    commission: {
      totalPriceInCents: 10000,
      gatewayFeeInCents: 0,
      userCommissionInCents: 10000,
      currency: 'BRL',
    },
    isTest: options?.dryRun === true,
  };

  const res = await post(token, payload);
  if (!res.ok) return { ok: false, error: refusalError(res, 'venda de teste') };
  return { ok: true };
}
