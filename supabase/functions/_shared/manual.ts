import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
export { corsHeaders };
export function adminClient() { return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth:{persistSession:false,autoRefreshToken:false}}); }
export function response(data: unknown, status=200) { return new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}}); }
export async function hash(value: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join(''); }
export const provinces=['Bengo','Benguela','Bié','Cabinda','Cuando Cubango','Cuanza Norte','Cuanza Sul','Cunene','Huambo','Huíla','Luanda','Lunda Norte','Lunda Sul','Malanje','Moxico','Namibe','Uíge','Zaire'] as const;
export function receipt(o: Record<string, unknown>) { return {id:o.id,order_number:o.order_number,product_id:o.product_id,product_name:o.product_name,product_image:o.product_image,quantity:o.quantity,unit_price_cents:o.unit_price_cents,shipping_cents:o.shipping_cents,total_cents:o.total_cents,shipping_name:o.shipping_name,status:o.status,is_test:o.is_test}; }
