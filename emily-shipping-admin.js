"use strict";
window.EMILY_SHIPPING_ADMIN=(()=>{
 const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
 let target=null,initialized=false,saving=false,rateReady=false;
 const shipping=()=>window.EMILY_SHIPPING,prices=()=>window.EMILY_PRICE;
 const admin=()=>window.EMILY_CLOUD?.accessRole()==="admin";
 function ready(){
  if(initialized)return true;
  const dialog=$("shippingDialog"),button=$("shippingOpen");if(!dialog||!button||!shipping()||!prices())return false;
  initialized=true;
  shipping().fill($("shipOriginCountry"));shipping().fill($("shipDestCountry"));
  const sync=()=>{button.hidden=!admin()||$("adminMain").hidden;};
  new MutationObserver(sync).observe($("adminMain"),{attributes:true,attributeFilter:["hidden"]});sync();
  button.onclick=()=>open();$("shippingClose").onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener("cancel",e=>{if(saving)e.preventDefault();});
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
  $("shippingSave").onclick=async()=>{
   if(!admin()||saving||!target?.id||!$("shippingForm").reportValidity())return;
   const result=update();if(!result)return;
   if(result.approved&&($("shipDuties").selectedIndex!==2||!$("shipCarrier").value.trim())){$("shippingStatus").textContent="Selecciona gastos a cargo del comprador y confirma el transportista.";return;}
   const pending=target.id;
   const values={origin_country:$("shipOriginCountry").value,destination_country:$("shipDestCountry").value,origin_city:$("shipOriginCity").value.trim(),destination_city:$("shipDestCity").value.trim(),carrier:$("shipCarrier").value.trim(),duties:["pending","included","buyer"][$("shipDuties").selectedIndex],cost:Number($("shipCost").value),export_approved:result.approved,destination_label:shipping().name($("shipDestCountry").value),export_reference:result.approved?$("shipExportRef").value.trim():"",freight_tax:result.approved?$("shipFreightTax").value:""};
   const controls=[...dialog.querySelectorAll("button,input,select")].map(el=>[el,el.disabled]);controls.forEach(([el])=>el.disabled=true);saving=true;
   $("shippingStatus").textContent="Guardando importe del pedido…";
   try{
    const q=await window.EMILY_CLOUD.saveShippingQuote(pending,values);
    if(!q||q.currency!=="USD"||Number(q.total)!==result.total)throw Error("El importe cambió. Actualiza el pedido antes de continuar.");
    target.quote=q;
    document.dispatchEvent(new CustomEvent("emily:shipping-quoted",{detail:{id:pending,quote:q}}));
    $("shippingStatus").textContent=q.export_approved?"Exportación aprobada. El cliente puede consultar Mi pedido y pagar con tarjeta durante 48 horas. No se realizó ningún cobro.":"Cotización guardada. El comprador podrá verla en Mi pedido durante 48 horas. No se realizó ningún cobro.";
   }catch(e){$("shippingStatus").textContent=e.message||"No se pudo guardar el importe. Actualiza el pedido antes de intentarlo nuevamente.";}
   finally{saving=false;controls.forEach(([el,was])=>el.disabled=was);}
  };
  return true;
 }
 function update(){
  const productsRaw=$("shipProducts").value,cost=$("shipCost").value,products=Number(productsRaw);
  const domestic=$("shipOriginCountry").value==="EC"&&$("shipDestCountry").value==="EC";
  const exportRoute=Boolean(target)&&$("shipOriginCountry").value==="EC"&&$("shipDestCountry").value!==""&&$("shipDestCountry").value!=="EC";
  $("shipExportFields").hidden=!exportRoute;
  $("shipExportApprove").disabled=!exportRoute;
  if(!exportRoute)$("shipExportApprove").checked=false;
  const approved=exportRoute&&$("shipExportApprove").checked;
  for(const id of ["shipExportRef","shipFreightTax"]){$(id).disabled=!approved;$(id).required=approved;}
  $("shipCarrier").required=approved;
  const validCost=cost!==""&&Number.isFinite(Number(cost))&&Number(cost)>=0&&$("shipCost").validity.valid;
  let shippingGross=null;
  if(validCost&&rateReady){const policy=window.EMILY_PROMO.policy();if(!policy.enabled)return null;
   const vat=domestic||(approved&&$("shipFreightTax").value==="general")?policy.vat_bps:0;
   if(!approved||["zero","general"].includes($("shipFreightTax").value))shippingGross=window.EMILY_PROMO.publishedBase({precio:Number(cost)},{...policy,vat_bps:vat});
  }
  const ok=productsRaw!==""&&Number.isFinite(products)&&products>=0&&Number.isSafeInteger(Math.round(products*100))&&shippingGross!==null&&$("shipProducts").validity.valid&&$("shipCost").validity.valid;
  $("shipGross").textContent=ok?money(shippingGross):"—";
  const total=ok?(Math.round(products*100)+Math.round(shippingGross*100))/100:null;
  $("shipFinal").textContent=ok?money(total):"—";
  $("shippingQuoteText").hidden=true;$("shippingStatus").textContent="";
  const cross=$("shipOriginCountry").value!==$("shipDestCountry").value;
  $("shipRoute").textContent=cross?(exportRoute?"Exportación ecuatoriana · confirma la ruta y documentación antes de habilitar el cobro.":"Envío internacional desde otro país · solo cotización por correo, sin cobro automático."):(domestic?"Ecuador · ingresa el costo neto antes de IVA; el precio incluye las tarifas vigentes.":"Envío nacional · confirma cobertura y costo de transporte.");
  return ok?{shipping:shippingGross,total,products,approved}:null;
 }
 function open(order=null){
  if(!ready()||!admin())return;
  target=order?{id:order.id,ref:"PED-"+String(order.id).padStart(6,"0"),quote:order.customer?.shipping_quote}:null;
  $("shippingSave").hidden=!order||order.demo||!order.lines?.length||order.status!=="pending";
  $("shippingForm").reset();$("shipProducts").readOnly=Boolean(order);
  $("shipProducts").value=order?Number(order.total).toFixed(2):"";
  const dest=shipping().destination(order?.customer?.city||"");
  $("shipOriginCountry").value="EC";$("shipDestCountry").value=dest.country;$("shipDestCity").value=dest.city;
  $("shippingOrderLabel").textContent=target?target.ref+" · El importe de productos está tomado del pedido.":"Cotiza desde cualquier país de origen.";
  $("shipDuties").selectedIndex=0;
  const q=target?.quote;
  if(q?.currency==="USD"){
   if(shipping().name(q.origin_country))$("shipOriginCountry").value=q.origin_country;
   if(shipping().name(q.destination_country))$("shipDestCountry").value=q.destination_country;
   $("shipOriginCity").value=q.origin_city||"";$("shipDestCity").value=q.destination_city||"";
   $("shipCarrier").value=q.carrier||"";$("shipCost").value=Number(q.cost).toFixed(2);
   $("shipDuties").selectedIndex=Math.max(0,["pending","included","buyer"].indexOf(q.duties));
   $("shipExportApprove").checked=Boolean(q.export_approved);
   $("shipExportRef").value=q.export_reference||"";
   $("shipFreightTax").value=q.freight_tax||"";
  }
  rateReady=false;update();if(q?.expires_at)$("shippingStatus").textContent=new Date(q.expires_at)>new Date()?"Este pedido ya tiene una cotización guardada. Puedes actualizarla.":"Cotización vencida. Verifica la tarifa antes de actualizarla.";
  $("shippingDialog").showModal();
  const current=target;window.EMILY_CLOUD.pricePolicy().then(()=>{if(target!==current||!$("shippingDialog").open)return;rateReady=true;update();}).catch(()=>{if(target===current&&$("shippingDialog").open){rateReady=false;$("shippingStatus").textContent="No pudimos comprobar las tarifas vigentes. Cierra y vuelve a abrir la cotización.";}});
 }
 document.addEventListener("DOMContentLoaded",ready);
 return {open};
})();