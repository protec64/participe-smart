import { z } from 'zod';
import { provinces } from './types';
export const customerSchema=z.object({customer_name:z.string().trim().min(2,'Indique o nome completo').max(100),phone:z.string().regex(/^9[0-9]{8}$/,'Indique um número angolano válido com 9 algarismos'),email:z.union([z.string().email('E-mail inválido').max(255),z.literal('')])});
export const addressSchema=z.object({province:z.enum(provinces,{errorMap:()=>({message:'Seleccione a província'})}),city:z.string().trim().min(2,'Indique a cidade ou distrito').max(100),neighbourhood:z.string().trim().min(2,'Indique o bairro').max(100),street:z.string().trim().max(150),house_number:z.string().trim().max(30),reference_point:z.string().trim().min(3,'Indique um ponto de referência').max(300),notes:z.string().trim().max(1000)});
export const formSchema=customerSchema.merge(addressSchema).extend({quantity:z.coerce.number().int().min(1).max(10),shipping_id:z.string().uuid('Seleccione a entrega'),website:z.string().max(0)});
export type CheckoutFields=z.infer<typeof formSchema>;
export function shippingAvailable(method:{active:boolean;nationwide:boolean;provinces:string[];product_legacy_ids?:number[]|null},province:string,productId?:number){return method.active&&(method.nationwide||method.provinces.includes(province))&&(!method.product_legacy_ids||(productId!==undefined&&method.product_legacy_ids.includes(productId)));}
