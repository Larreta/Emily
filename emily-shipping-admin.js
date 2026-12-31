"use strict";
window.EMILY_SHIPPING_ADMIN=(()=>{
 const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
 let target=null,initialized=false,saving=false,rateReady=false,wasDomestic=null;
 // Transport providers have no activated credentials. Only official manual quotation links
 // are used; an authenticated server-side quote adapter can be connected later.
 const providers=Object.freeze({
  manual:{name:"",url:"",help:"Consulta la tarifa real del transportista elegido y registra su costo."},
  servientrega:{name:"Servientrega",url:"https://www.servientrega.com.ec/Cotizador/Nacional",help:"Cotiza envíos nacionales de Ecuador en el sitio oficial. La API requiere una cuenta habilitada."},
  dhl:{name:"DHL Express",url:"https://mydhl.express.dhl/ec/es/home.html",help:"Cotiza la ruta con DHL Express. MyDHL API requiere una cuenta comercial y acceso autorizado."}
 });
 function providerUI(){
  const key=$("shipProvider").value,provider=providers[key]||providers.manual;
  const local=$("shipOriginCountry").value==="EC"&&$("shipDestCountry").value==="EC";
  $("shipProviderState").textContent=key==="manual"?"Cotización manual":"Cotización manual · API sin conectar";
  $("shipProviderHelp").textContent=key==="servientrega"&&!local?"Este cotizador corresponde a Ecuador nacional. Para esta ruta confirma el servicio internacional o elige DHL.":provider.help;
  const link=$("shipProviderSite"),url=key==="servientrega"&&!local?"":provider.url;
  link.hidden=!url;if(url)link.href=url;else link.removeAttribute("href");
 }
 function packageText(){
  const route=id=>shipping().name($(id).value);
  return ["Emily · Datos para cotizar", "Origen: "+$("shipOriginCity").value+", "+route("shipOriginCountry")+($("shipOriginPostal").value?" · CP "+$("shipOriginPostal").value:""),"Destino: "+$("shipDestCity").value+", "+route("shipDestCountry")+($("shipDestPostal").value?" · CP "+$("shipDestPostal").value:""),"Peso (kg): "+($("shipWeight").value||"Por confirmar"),"Largo × ancho × alto (cm): "+["shipLength","shipWidth","shipHeight"].map(id=>$(id).value||"?").join(" × ")].join("\n");
 }
 const shipping=()=>window.EMILY_SHIPPING,prices=()=>window.EMILY_PRICE;
 const admin=()=>window.EMILY_CLOUD?.accessRole()==="admin";
 function ready(){
  if(initialized)return true;
  const dialog=$("shippingDialog"),button=$("shippingOpen");if(!dialog||!button||!shipping()||!prices())return false;
  initialized=true;
  try{installDispatch();}catch(error){console.warn('No se pudo preparar el despacho',error);}
  shipping().fill($("shipOriginCountry"));shipping().fill($("shipDestCountry"));
  const sync=()=>{button.hidden=!admin()||$("adminMain").hidden;};
  new MutationObserver(sync).observe($("adminMain"),{attributes:true,attributeFilter:["hidden"]});sync();
  button.onclick=()=>open();$("shippingClose").onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener("cancel",e=>{if(saving)e.preventDefault();});
  $("shipProvider").addEventListener("change",()=>{const provider=providers[$("shipProvider").value];if(provider?.name)$("shipCarrier").value=provider.name;else $("shipCarrier").value="";providerUI();});
  $("shipCopyPackage").onclick=async()=>{if(!admin())return;try{await navigator.clipboard.writeText(packageText());$("shipPackageStatus").textContent="Datos copiados. Verifica el peso y las dimensiones antes de cotizar.";}catch{$("shippingQuoteText").value=packageText();$("shippingQuoteText").hidden=false;$("shippingQuoteText").focus();$("shippingQuoteText").select();$("shipPackageStatus").textContent="Datos seleccionados para copiar.";}};
  $("shippingForm").addEventListener("input",update);
  $("shippingForm").addEventListener("change",update);
  $("shippingForm").addEventListener("submit",async evt=>{
   evt.preventDefault();if(!admin()||!$("shippingForm").reportValidity())return;
   const result=update();if(!result)return;
   const carrier=$("shipCarrier").value.trim(),origin=$("shipOriginCity").value.trim()+", "+shipping().name($("shipOriginCountry").value),dest=$("shipDestCity").value.trim()+", "+shipping().name($("shipDestCountry").value);
   const line=["Emily · Cotización de envío",target?"Pedido "+target.ref:"", "Origen: "+origin,"Destino: "+dest,carrier?"Transportista: "+carrier:"","Productos: "+money(result.products),"Envío: "+money(result.shipping),"Total: "+money(result.total)+" USD", ($("shipDestCountry").value==="EC"&&$("shipOriginCountry").value==="EC"?"Envío nacional; sin aduana.":$("shipDuties").value), "Sujeto a disponibilidad, restricciones del transportista y confirmación de la tienda. No implica un cobro."].filter(Boolean).join("\n");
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
    $("shippingStatus").textContent=q.export_approved?"Exportación aprobada. El cliente puede consultar Mi pedido y pagar con tarjeta durante 48 horas. No se realizó ningún cobro.":values.origin_country==="EC"&&values.destination_country==="EC"?"Cotización nacional guardada. El comprador puede consultar el total y pagar con tarjeta si su pedido es elegible. No se realizó ningún cobro.":"Cotización guardada. El comprador podrá verla en Mi pedido durante 48 horas. No se realizó ningún cobro.";
   }catch(e){$("shippingStatus").textContent=e.message||"No se pudo guardar el importe. Actualiza el pedido antes de intentarlo nuevamente.";}
   finally{saving=false;controls.forEach(([el,was])=>el.disabled=was);}
  };
  return true;
 }
 function update(){
  providerUI();
  const productsRaw=$("shipProducts").value,cost=$("shipCost").value,products=Number(productsRaw);
  const domestic=$("shipOriginCountry").value==="EC"&&$("shipDestCountry").value==="EC";
  if(domestic){$("shipDuties").selectedIndex=1;$("shipDuties").disabled=true;}
  else {if(wasDomestic===true)$("shipDuties").selectedIndex=0;$("shipDuties").disabled=false;}
  wasDomestic=domestic;
  $("shipDutiesLabel").textContent=domestic?"Impuestos (sin aduana)":"Impuestos y aduana";
  $("shipDutiesDomestic").hidden=!domestic;
  $("shipDuties").hidden=domestic;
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

 // Read only the current administrator's dispatch settings.
 const dispatch=async(keys,value)=>window.EMILY_CLOUD.dispatchData(keys,value);
 async function store(k,data,msg){
  if(!admin())return false;
  msg.textContent='Guardando…';
  try{
   const result=await dispatch([k],data);
   if(!Object.hasOwn(result,k))throw Error();
   msg.textContent='Guardado en tu cuenta de Emily.';return true;
  }catch{msg.textContent='No se confirmó el guardado. Comprueba la conexión y vuelve a abrir la ficha.';return false;}
 }
 const fields=['shipWeight','shipLength','shipWidth','shipHeight'];
 const packKey=id=>'sku:'+String(id).trim();
 const validPack=a=>Array.isArray(a)&&a.length===4&&a.every((n,i)=>Number.isFinite(n)&&n>0&&n<=(i?1000:10000));
 function suggest(lines,values){
  if(!lines?.length)return;
  let grams=0,length=0,width=0,height=0,missing=[];
  for(const line of lines){
   const a=values[packKey(line.id)],qty=Number(line.qty);
   if(!validPack(a)||!Number.isSafeInteger(qty)||qty<1){missing.push(line.id);continue;}
   const [kg,l,w,h]=a;
   grams+=Math.round(kg*1000)*qty;length=Math.max(length,l);width=Math.max(width,w);height+=Math.round(h*10)*qty;
  }
  const result=[Math.ceil(grams/10)/100,length,width,height/10];
  const msg=$('shipPackageStatus');
  if(missing.length){msg.textContent='Completa las medidas o revisa cantidades de '+missing.join(', ')+'. Ingresa el paquete final manualmente.';return;}
  if(!validPack(result)){msg.textContent='Revisa si necesitas varios bultos.';return;}
  fields.forEach((id,i)=>$(id).value=result[i]);
  msg.textContent='Estimación con unidades apiladas. Verifica peso y medidas con el embalaje final.';
 }
 function installDispatch(){
  const panel=document.createElement('section');panel.id='dispatchMeasurements';
  panel.innerHTML='<h3>Envío por unidad</h3><p class="small-help">Medidas del producto empacado por SKU. Guarda las medidas por separado en tu cuenta.</p><div class="emily-shipping-fields"></div><button type="button" class="secondary">Guardar medidas</button> <span role="status"></span>';
  $('editorError').before(panel);
  const note=panel.querySelector('span');
  const inputs=['Peso (kg)','Largo (cm)','Ancho (cm)','Alto (cm)'].map(text=>{
   const label=document.createElement('label'),input=document.createElement('input');
   input.inputMode='decimal';input.maxLength=10;label.textContent=text;label.append(input);panel.querySelector('div').append(label);return input;
  });
  let revision=0;
  inputs.forEach(el=>el.oninput=()=>{revision++;note.textContent='Medidas sin guardar.';});
  async function restore(){
   const token=++revision,sku=$('itemId').value.trim();
   panel.hidden=!admin();note.textContent='';inputs.forEach(el=>el.value='');
   if(!admin()||!$('productEditor').open||!sku)return;
   const k=packKey(sku);
   try{
    const saved=(await dispatch([k]))[k];
    if(token!==revision||sku!==$('itemId').value.trim())return;
    inputs.forEach((el,i)=>el.value=validPack(saved)?saved[i]:'');
   }catch{if(token===revision)note.textContent='No se pudieron consultar las medidas.';}
  }
  new MutationObserver(restore).observe($('productEditor'),{attributes:true,attributeFilter:['open']});
  $('itemId').addEventListener('change',restore);
  panel.querySelector('button').onclick=()=>{
   const sku=$('itemId').value.trim(),a=inputs.map(el=>Number(el.value.trim().replace(',','.')));
   if(!sku||!validPack(a)||a.some((n,i)=>Math.abs(n*(i?10:1000)-Math.round(n*(i?10:1000)))>1e-7||n<(i?0.1:0.001))){note.textContent='Revisa el SKU, el peso en kg (hasta 3 decimales) y las medidas en cm (1 decimal). Usa valores positivos.';return;}
   revision++;store(packKey(sku),a,note);
  };
  const box=document.createElement('div');box.className='small-help';
  box.innerHTML='<button class="secondary" type="button">Recordar esta salida</button> <span role="status">Puedes cambiar la ciudad en cada despacho. Se guarda en tu cuenta.</span>';
  $('shipOriginCity').closest('label').after(box);
  box.querySelector('button').onclick=()=>{
   const city=$('shipOriginCity').value.trim(),postal=$('shipOriginPostal').value.trim(),msg=box.querySelector('span');
   if(!city||$('shipOriginCountry').value!=='EC'||(postal&&!/^\d{6}$/.test(postal))){msg.textContent='Indica una ciudad de Ecuador y, si corresponde, un código postal de 6 dígitos.';return;}
   store('origin',{city,postal},msg);
  };
  $('shipOriginCity').addEventListener('input',()=>$('shipOriginPostal').value='');
  const routeIds=['shipOriginCountry','shipOriginCity','shipOriginPostal','shipDestCountry','shipDestCity','shipDestPostal','shipProvider',...fields];
  const route=()=>routeIds.map(id=>$(id).value.trim());
  $('shippingForm').addEventListener('input',e=>{
   if(!routeIds.includes(e.target.id))return;
   $('shipCost').value='';$('shipExportApprove').checked=false;$('shipExportRef').value='';
   if(e.target.id==='shipDestCountry'){
    const carrier=$('shipDestCountry').value==='EC'?'servientrega':'dhl';
    $('shipProvider').value=carrier;$('shipCarrier').value=providers[carrier].name;
   }
   $('shipPackageStatus').textContent='Ruta o paquete actualizado. Verifica la nueva tarifa.';
  },true);
  // Optional authenticated server adapter. Never embed carrier credentials here.
  const rate=document.createElement('button');rate.type='button';rate.className='secondary';rate.textContent='Consultar tarifa en línea';
  $('shipCopyPackage').after(rate);
  $('shippingDialog').addEventListener('toggle',()=>rate.hidden=!window.EMILY_LOGISTICS?.quote);
  rate.hidden=!window.EMILY_LOGISTICS?.quote;
  rate.onclick=async()=>{
   const values=route(),[origin,city,postal,country,destination,zip,carrier,...dims]=values,order=target;
   const msg=$('shipPackageStatus');
   if(!admin()||origin!=='EC'||!city||!country||!destination||carrier!==(country==='EC'?'servientrega':'dhl')||!validPack(dims.map(Number))||fields.some(id=>!$(id).validity.valid)){msg.textContent='Verifica la ruta, el transportista y el paquete.';return;}
   rate.disabled=true;$('shipCost').value='';update();
   try{
    const r=await window.EMILY_LOGISTICS.quote({origin:{country:origin,city,postal},destination:{country,city:destination,postal:zip},carrier,kg:+dims[0],cm:dims.slice(1).map(Number)});
    if(!admin()||target!==order||!$('shippingDialog').open||JSON.stringify(values)!==JSON.stringify(route()))return;
    if(r.carrier!==carrier||r.currency!=='USD'||!Number.isSafeInteger(r.cents)||r.cents<=0||!(Date.parse(r.expires_at)>Date.now()))throw Error();
    $('shipCost').value=(r.cents/100).toFixed(2);update();msg.textContent='Tarifa recibida. Verifica antes de guardar.';
   }catch{msg.textContent='Sin tarifa verificada. Consulta al transportista.';}finally{rate.disabled=false;}
  };
  new MutationObserver(addTracking).observe($('ordersList'),{childList:true});addTracking();
 }

 function addTracking(){
  if(!admin())return;
  for(const card of $('ordersList').querySelectorAll('details.order-card[data-id]')){
   if(!card.querySelector('.order-shipped')||card.querySelector('.dispatch-guide')||card.querySelector('.order-shipped').textContent.includes('Prueba'))continue;
   const id=card.dataset.id,ref='PED-'+id.padStart(6,'0'),k='guide:'+id+':'+card.querySelector('summary div span').textContent.split(' · ').slice(1).join(' · ');
   const block=document.createElement('section');block.className='dispatch-guide';
   block.innerHTML='<h3>Seguimiento del envío</h3><div class="emily-shipping-fields"><label>Empresa<select><option value="servientrega">Servientrega</option><option value="dhl">DHL Express</option></select></label><label>Número de guía<input maxlength="48" autocomplete="off"></label></div><button type="button" class="secondary">Guardar guía</button> <a hidden>Preparar correo</a><p role="status" class="small-help"></p>';
   card.querySelector('.order-detail').append(block);
   const select=block.querySelector('select'),input=block.querySelector('input'),link=block.querySelector('a'),msg=block.querySelector('p');
   const email=card.querySelector('.order-contact a')?.textContent.trim();
   let version=0;
   function reset(){version++;link.hidden=true;link.removeAttribute('href');msg.textContent='Guardado por cuenta. El correo se revisa antes de enviar.';}
   async function show(carrier,guide){
    const current=++version;
    if(email&&/^[^@\s?&#]+@[^@\s?&#]+$/.test(email)){
     link.href='mailto:'+encodeURIComponent(email).replace('%40','@')+'?subject='+encodeURIComponent('Emily · Envío '+ref)+'&body='+encodeURIComponent('Tu pedido '+ref+' ya salió con '+providers[carrier].name+'. Tu número de guía es '+guide+'. Gracias por comprar en Emily.');link.hidden=false;
    }
    msg.textContent='Guía guardada en tu cuenta. Rastreo automático pendiente de conexión.';
    if(!window.EMILY_LOGISTICS?.track)return;
    try{
     const result=await window.EMILY_LOGISTICS.track({carrier,guide});
     if(!result?.status||result.guide!==guide||result.carrier!==carrier)throw Error();
     if(current===version&&admin())msg.textContent='Estado informado por el transportista: '+result.status;
    }catch{if(current===version)msg.textContent='No se pudo actualizar el seguimiento.';}
   }
   select.onchange=input.oninput=reset;reset();
   const initial=version;
   dispatch([k]).then(values=>{
    if(initial!==version||!block.isConnected)return;
    const old=values[k];
    if(['dhl','servientrega'].includes(old?.carrier)&&/^[A-Za-z0-9-]{4,48}$/.test(old.guide)){
    select.value=old.carrier;input.value=old.guide;show(old.carrier,old.guide);
   }
   }).catch(()=>{if(version===initial)msg.textContent='No se pudo consultar la guía.';});
   block.querySelector('button').onclick=async()=>{
    const carrier=select.value,guide=input.value.trim();
    if(!admin()||!/^[A-Za-z0-9-]{4,48}$/.test(guide)){msg.textContent='Revisa la guía. Usa letras, números o guiones.';return;}
    const current=++version;
    if(await store(k,{carrier,guide},msg)&&current===version)show(carrier,guide);
   };
  }
 }
 function open(order=null){
  if(!ready()||!admin())return;
  target=order?{id:order.id,ref:"PED-"+String(order.id).padStart(6,"0"),quote:order.customer?.shipping_quote}:null;
  $("shippingSave").hidden=!order||order.demo||!order.lines?.length||order.status!=="pending";
  $("shippingForm").reset();wasDomestic=null;$("shipProducts").readOnly=Boolean(order);
  $("shipProducts").value=order?Number(order.total).toFixed(2):"";
  const dest=shipping().destination(order?.customer?.city||"");
  $("shipOriginCountry").value="EC";$("shipDestCountry").value=dest.country;$("shipDestCity").value=dest.city;
  $("shippingOrderLabel").textContent=target?target.ref+" · El importe de productos está tomado del pedido.":"Elige la ciudad de salida en Ecuador.";
  $("shipDuties").selectedIndex=0;
  $("shipPackageStatus").textContent="";
  const postal=String(order?.customer?.address||"").match(/ · CP ([^·]+)$/);if(postal)$("shipDestPostal").value=postal[1].trim();
  $("shipProvider").value=dest.country==="EC"?"servientrega":"dhl";
  $("shipCarrier").value=providers[$("shipProvider").value].name;
  const q=target?.quote;
  if(!q&&window.EMILY_CLOUD.dispatchData){
   const opened=target,form=$('shippingForm');let edited=false;
   const touch=()=>{edited=true;};
   form.addEventListener('input',touch);
   $('shippingDialog').addEventListener('close',touch,{once:true});
   const keys=['origin',...new Set((order?.lines||[]).map(line=>packKey(line.id)))];
   dispatch(keys).then(values=>{
    if(edited||target!==opened||!$('shippingDialog').open)return;
    const origin=values.origin;
    if(origin?.city){$('shipOriginCity').value=origin.city;$('shipOriginPostal').value=origin.postal||'';}
    suggest(order?.lines,values);update();
   }).catch(()=>{if(!edited&&target===opened)$('shipPackageStatus').textContent='No se pudieron cargar los datos. Verifica el origen y el paquete manualmente.';})
   .finally(()=>{form.removeEventListener('input',touch);$('shippingDialog').removeEventListener('close',touch);});
  }
  if(q?.currency==="USD"){
   if(shipping().name(q.origin_country))$("shipOriginCountry").value=q.origin_country;
   if(shipping().name(q.destination_country))$("shipDestCountry").value=q.destination_country;
   $("shipOriginCity").value=q.origin_city||"";$("shipDestCity").value=q.destination_city||"";
   $("shipCarrier").value=q.carrier||""; $("shipProvider").value=/servientrega/i.test(q.carrier||"")?"servientrega":/dhl/i.test(q.carrier||"")?"dhl":"manual";$("shipCost").value=Number(q.cost).toFixed(2);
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
