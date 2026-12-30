"use strict";
window.EMILY_SHIPPING_ADMIN=(()=>{
 const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
 let target=null,initialized=false;
 const shipping=()=>window.EMILY_SHIPPING,prices=()=>window.EMILY_PRICE;
 const admin=()=>window.EMILY_CLOUD?.accessRole()==="admin";
 function ready(){
  if(initialized)return true;
  const dialog=$("shippingDialog"),button=$("shippingOpen");if(!dialog||!button||!shipping()||!prices())return false;
  initialized=true;
  shipping().fill($("shipOriginCountry"));shipping().fill($("shipDestCountry"));
  const sync=()=>{button.hidden=!admin()||$("adminMain").hidden;};
  new MutationObserver(sync).observe($("adminMain"),{attributes:true,attributeFilter:["hidden"]});sync();
  button.onclick=()=>open();$("shippingClose").onclick=()=>dialog.close();
  $("shippingForm").addEventListener("input",update);
  $("shippingForm").addEventListener("change",update);
  $("shippingForm").addEventListener("submit",async evt=>{
   evt.preventDefault();if(!admin()||!$("shippingForm").reportValidity())return;
   const result=update();if(!result)return;
   const carrier=$("shipCarrier").value.trim(),origin=$("shipOriginCity").value.trim()+", "+shipping().name($("shipOriginCountry").value),dest=$("shipDestCity").value.trim()+", "+shipping().name($("shipDestCountry").value);
   const line=["Emily · Cotización de envío",target?"Pedido "+target.ref:"", "Origen: "+origin,"Destino: "+dest,carrier?"Transportista: "+carrier:"","Productos: "+money(result.products),"Envío: "+money(result.shipping),"Total: "+money(result.total)+" USD", $("shipDuties").value, "Sujeto a disponibilidad, restricciones del transportista y confirmación de la tienda. No implica un cobro."].filter(Boolean).join("\n");
   $("shippingQuoteText").value=line;$("shippingQuoteText").hidden=false;
   try{await navigator.clipboard.writeText(line);$("shippingStatus").textContent="Cotización copiada. Puedes compartirla con el comprador.";}catch{$("shippingQuoteText").focus();$("shippingQuoteText").select();$("shippingStatus").textContent="Seleccionamos la cotización para que puedas copiarla.";}
  });
  return true;
 }
 function update(){
  const productsRaw=$("shipProducts").value,cost=$("shipCost").value,products=Number(productsRaw),shippingGross=prices().gross(cost);
  const ok=productsRaw!==""&&Number.isFinite(products)&&products>=0&&Number.isSafeInteger(Math.round(products*100))&&shippingGross!==null&&$("shipProducts").validity.valid&&$("shipCost").validity.valid;
  $("shipGross").textContent=ok?money(shippingGross):"—";
  const total=ok?(Math.round(products*100)+Math.round(shippingGross*100))/100:null;
  $("shipFinal").textContent=ok?money(total):"—";
  $("shippingQuoteText").hidden=true;$("shippingStatus").textContent="";
  const cross=$("shipOriginCountry").value!==$("shipDestCountry").value;
  $("shipRoute").textContent=cross?"Envío internacional · confirma aduana, impuestos, permisos y cobertura.":"Envío nacional · confirma cobertura y costo de transporte.";
  return ok?{shipping:shippingGross,total,products}:null;
 }
 function open(order=null){
  if(!ready()||!admin())return;
  target=order?{ref:"PED-"+String(order.id).padStart(6,"0")}:null;
  $("shippingForm").reset();$("shipProducts").readOnly=Boolean(order);
  $("shipProducts").value=order?Number(order.total).toFixed(2):"";
  const dest=shipping().destination(order?.customer?.city||"");
  $("shipOriginCountry").value="EC";$("shipDestCountry").value=dest.country;$("shipDestCity").value=dest.city;
  $("shippingOrderLabel").textContent=target?target.ref+" · El importe de productos está tomado del pedido.":"Cotiza desde cualquier país de origen.";
  $("shipDuties").selectedIndex=0;update();$("shippingDialog").showModal();
 }
 document.addEventListener("DOMContentLoaded",ready);
 return {open};
})();
