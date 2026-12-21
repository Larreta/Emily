"use strict";
// Lógica de inventario compartida entre la tienda y el editor local.
window.STOCK = (() => {
  const units = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  const colors = p => Array.isArray(p.colores) && p.colores.length ? p.colores : [p.color || "Único"];
  const sizes = p => Array.isArray(p.tallas) && p.tallas.length ? p.tallas : ["Única"];
  const hasVariants = p => Array.isArray(p.inventario);
  const row = (p,size,color) => hasVariants(p) ? p.inventario.find(v=>v.talla===size && v.color===color) : undefined;
  const variant = (p,size,color) => {
    if(!sizes(p).includes(size)||!colors(p).includes(color))return 0;
    return hasVariants(p) ? units(row(p,size,color)?.stock) : units(p.stock);
  };
  const total = p => hasVariants(p) ? sizes(p).reduce((s,size)=>s+colors(p).reduce((v,color)=>v+variant(p,size,color),0),0) : units(p.stock);
  const inCart = (p,cart,size,color) => cart.filter(x=>x.id===p.id&&(!hasVariants(p)||(x.size===size&&x.color===color))).reduce((s,x)=>s+units(x.qty),0);
  const remaining = (p,cart,size,color) => Math.max(0,variant(p,size,color)-inCart(p,cart,size,color));
  const remainingTotal = (p,cart) => Math.max(0,total(p)-cart.filter(x=>x.id===p.id).reduce((s,x)=>s+units(x.qty),0));
  function sanitizeCart(raw,products){
    const result=[];
    const lookup=Object.fromEntries(products.map(p=>[p.id,p]));
    for(const x of Array.isArray(raw)?raw:[]){
      if(!x||!lookup[x.id])continue;
      const p=lookup[x.id];
      if(!sizes(p).includes(x.size)||!colors(p).includes(x.color))continue;
      const same=result.find(r=>r.id===x.id&&r.size===x.size&&r.color===x.color);
      const qty=Math.min(units(x.qty),remaining(p,result,x.size,x.color),99-(same?.qty||0));
      if(qty<=0)continue;
      if(same)same.qty+=qty;
      else result.push({id:p.id,size:x.size,color:x.color,qty});
    }
    return result;
  }
  return {units,colors,sizes,hasVariants,row,variant,total,inCart,remaining,remainingTotal,sanitizeCart};
})();
