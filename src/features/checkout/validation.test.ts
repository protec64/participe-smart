import { describe,it,expect } from 'vitest';
import { customerSchema,addressSchema,formSchema,shippingAvailable } from './validation';
import { money,totalCents,validPrice } from './types';
import { storePriceCents } from '@/lib/store-currency';
describe('checkout moçambicano',()=>{
 it('aceita telefone local válido, não CPF nem número brasileiro',()=>{const c={customer_name:'Cliente Teste',phone:'841234567',email:''};expect(customerSchema.safeParse(c).success).toBe(true);expect(customerSchema.safeParse({...c,phone:'5582981803668'}).success).toBe(false);});
 it('permite morada sem rua e número, mas exige referência e província válida',()=>{const a={province:'Sofala',city:'Beira',neighbourhood:'Macuti',street:'',house_number:'',reference_point:'Junto ao mercado',notes:''};expect(addressSchema.safeParse(a).success).toBe(true);expect(addressSchema.safeParse({...a,reference_point:''}).success).toBe(false);expect(addressSchema.safeParse({...a,province:'São Paulo'}).success).toBe(false);});
 it('restringe entregas por província e activação',()=>{const m={active:true,nationwide:false,provinces:['Sofala']};expect(shippingAvailable(m,'Sofala')).toBe(true);expect(shippingAvailable(m,'Gaza')).toBe(false);expect(shippingAvailable({...m,nationwide:true},'Gaza')).toBe(true);expect(shippingAvailable({...m,active:false,nationwide:true},'Gaza')).toBe(false);});
 it('requer quantidade válida e recusa envios automáticos',()=>{const d={customer_name:'Cliente Teste',phone:'841234567',email:'',province:'Sofala',city:'Beira',neighbourhood:'Macuti',street:'',house_number:'',reference_point:'Junto ao mercado',notes:'',shipping_id:'00000000-0000-4000-8000-000000000001',quantity:1,website:''};expect(formSchema.safeParse(d).success).toBe(true);expect(formSchema.safeParse({...d,quantity:0}).success).toBe(false);expect(formSchema.safeParse({...d,website:'spam'}).success).toBe(false);});
 it('formata valor real em meticais',()=>{expect(money(150000)).toBe('1.500,00 MT');});
});
describe('valores e novas encomendas',()=>{
 it('produtos 3–5 têm normal grátis e expressa de 80,90 MT; produtos 1–2 pagam 100 MT ou 197 MT',()=>{
  const base={active:true,nationwide:true,provinces:[]};
  const original={...base,product_legacy_ids:[1,2]};
  const promotional={...base,product_legacy_ids:[3,4,5]};
  for(const id of [3,4,5]){
   expect(shippingAvailable(promotional,'Sofala',id)).toBe(true);
   expect(shippingAvailable(original,'Sofala',id)).toBe(false);
  }
  for(const id of [1,2]){
   expect(shippingAvailable(original,'Sofala',id)).toBe(true);
   expect(shippingAvailable(promotional,'Sofala',id)).toBe(false);
  }
  expect(money(totalCents(109386,1,0))).toBe('1.093,86 MT');
  expect(money(totalCents(109386,1,8090))).toBe('1.174,76 MT');
 });
 it('soma os portes em MZN ao produto convertido, sem reconverter a entrega',()=>{
  const unit=storePriceCents(97.90);
  expect(money(unit)).toBe('1.093,86 MT');
  expect(money(totalCents(unit,1,10000))).toBe('1.193,86 MT');
  expect(money(totalCents(unit,1,19700))).toBe('1.290,86 MT');
 });
 it('zero e preço positivo são válidos; nulo, negativo e inválido não são',()=>{expect(validPrice(0)).toBe(true);expect(validPrice(150000)).toBe(true);expect(validPrice(null)).toBe(false);expect(validPrice(-1)).toBe(false);expect(validPrice(NaN)).toBe(false);});
 it('aceita preço zero e calcula apenas entrega normal ou expressa',()=>{expect(money(0)).toBe('0,00 MT');expect(money(totalCents(0,1,10000))).toBe('100,00 MT');expect(money(totalCents(0,1,19700))).toBe('197,00 MT');expect(money(totalCents(150000,2,10000))).toBe('3.100,00 MT');});
});
