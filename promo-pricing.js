"use strict";
globalThis.EMILY_PROMO=(()=>{
 function effective(product,rules){
  const base=Math.round(Number(product.precio)*100);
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
 return {effective};
})();
