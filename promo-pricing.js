"use strict";
globalThis.EMILY_PROMO=(()=>{
 let policy=Object.freeze({enabled:false,vat_bps:1500,commission_bps:500,commission_vat_bps:1500});
 function configure(r){if(!r||typeof r.enabled!=="boolean"||![r.vat_bps,r.commission_bps,r.commission_vat_bps].every(Number.isInteger)||r.vat_bps<0||r.vat_bps>2500||r.commission_bps<0||r.commission_bps>2000||r.commission_vat_bps<0||r.commission_vat_bps>2500)throw Error("Tarifas de precios no disponibles.");policy=Object.freeze({...r});return policy;}
 function publishedBase(product,rule=policy){
  const cents=Math.round(Number(product.precio)*100);if(!Number.isSafeInteger(cents)||cents<0)return 0;
  if(!rule.enabled)return cents/100;
  const vat=BigInt(rule.vat_bps),fee=BigInt(rule.commission_bps),feeVat=BigInt(rule.commission_vat_bps),den=1000000000000n-fee*(10000n+feeVat)*(10000n+vat);
  if(den<=0n)throw Error("Tarifa inválida.");const num=BigInt(cents)*100000000n*(10000n+vat),result=(num+den-1n)/den;
  if(result>9999999999n)throw Error("Precio fuera del rango permitido.");return Number(result)/100;
 }
 function effective(product,rules){
  const base=Math.round(publishedBase(product)*100);
  if(!Number.isSafeInteger(base)||base<0)return {price:0,base:0,rule:null};
  let best=base,rule=null;
  for(const r of (Array.isArray(rules)?rules:[])){
   if(!(r.scope==="category"&&r.target===product.categoria||r.scope==="product"&&r.target===product.id&&r.product_name===product.nombre))continue;
   const amount=Math.round(Number(r.value)*100);if(!Number.isSafeInteger(amount)||amount<=0)continue;
   const offer=r.kind==="percent"&&amount<10000?Math.round(base*(10000-amount)/10000):r.kind==="fixed"?base-amount:base;
   if(offer>0&&(offer<best||offer===best&&rule&&String(r.id)<String(rule.id))){best=offer;rule=r;}
  }
  return {price:best/100,base:base/100,rule};
 }
 return {effective,configure,publishedBase,policy:()=>policy};
})();