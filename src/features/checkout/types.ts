import type { Database } from '@/integrations/supabase/types';
export type CatalogueProduct=Database['public']['Tables']['checkout_products']['Row'];
export type Shipping=Database['public']['Tables']['shipping_methods']['Row'];
export type Settings=Database['public']['Tables']['checkout_settings']['Row'];
export type Order=Database['public']['Tables']['orders']['Row'];
export interface Receipt {id:string;order_number:string;product_id:string;product_name:string;product_image:string;quantity:number;unit_price_cents:number;shipping_cents:number;total_cents:number;shipping_name:string;status:string;is_test:boolean}
export type WalletId='multicaxia'|'transferencia';
export interface PaymentWallet {id:WalletId;name:string;number:string;holder:string}
export interface PaymentInfo {wallets:PaymentWallet[];seller_notice:string;store_name:string;proof:{wallet:string;status:string;created_at:string}|null}
export type PaymentProof=Database['public']['Tables']['payment_proofs']['Row'];
export interface ReceiptResponse {order:Receipt|null;payment?:PaymentInfo;event_id?:string;events?:Record<string,string>}
// Províncias de Angola.
export const provinces=['Bengo','Benguela','Bié','Cabinda','Cuando Cubango','Cuanza Norte','Cuanza Sul','Cunene','Huambo','Huíla','Luanda','Lunda Norte','Lunda Sul','Malanje','Moxico','Namibe','Uíge','Zaire'] as const;
export const statusLabels:Record<string,string>={awaiting_payment:'Aguardando pagamento',proof_review:'Comprovativo em análise',paid:'Pagamento confirmado',proof_rejected:'Comprovativo recusado',in_service:'Em atendimento',preparing:'Em preparação',shipped:'Enviado',delivered:'Entregue',cancelled:'Cancelado'};
// Valores em Kwanza angolano (AOA).
export function money(cents:number){const [whole,fraction]=(cents/100).toFixed(2).split('.');return 'Kz '+whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+fraction;}
export function totalCents(unit:number,quantity:number,shipping:number){return unit*quantity+shipping;}
export function validPrice(price:unknown):price is number{return typeof price==='number'&&Number.isSafeInteger(price)&&price>=0;}
