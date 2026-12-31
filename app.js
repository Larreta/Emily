"use strict";
(async()=>{
// Seguimiento web: solo se consulta con número y código privado.
const trackingId=id=>document.getElementById(id);
const trackingCodeOk=code=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(code);
const trackingNumber=id=>"PED-"+String(id).padStart(6,"0");
const trackingStates={pending:["Pendiente","Recibimos tu solicitud. Emily revisará disponibilidad, entrega y pago."],confirmed:["Confirmado","Emily confirmó tu pedido."],shipped:["Enviado","Tu pedido va en camino."],delivered:["Entregado","El pedido ha sido marcado como entregado."],cancelled:["Cancelado","Este pedido fue cancelado."],returned:["Devuelto","Este pedido fue registrado como devuelto."]};
let trackingBusy=false,paymentTracking=null,paymentBusy=false,trackingGeneration=0;
function hideTrackingPayment(){const q=trackingId("trackingQuote");if(q)q.hidden=true;const r=trackingId("trackingResult");if(r)r.hidden=true;paymentTracking=null;trackingGeneration++;const el=trackingId("trackingPayment");if(el){el.hidden=true;trackingId("trackingPaymentLink").hidden=true;trackingId("trackingPaymentLink").removeAttribute("href");trackingId("trackingPaymentStatus").textContent="";}}
function displayTrackingPayment(result,id,code){
 const p=trackingId("trackingPayment"),q=result.shipping_quote;
 if(!p||!result.can_pay||["paid","review","verifying"].includes(result.payment?.status))return;
 const total=Number(q?.total??result.products_total);
 if(!Number.isFinite(total)||total<=0)return;
 paymentTracking={id,code,total};p.hidden=false;
 trackingId("trackingPaymentTotal").textContent="Total a pagar: "+new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(total);
 trackingId("trackingPaymentNote").textContent=q?.duties==="buyer"?"Los gastos aduaneros de destino corresponden al comprador según la cotización. El pago se procesa en Payphone.":"El pago se procesa en Payphone. Verificaremos las existencias antes de confirmarlo.";
 trackingId("trackingPaymentStart").disabled=false;
 if(result.payment?.status==="expired")trackingId("trackingPaymentStatus").textContent="El enlace anterior venció sin confirmarse. Puedes generar uno nuevo.";
 if(result.payment?.status==="prepared")trackingId("trackingPaymentStart").textContent="Continuar al pago con tarjeta";else trackingId("trackingPaymentStart").textContent="Pagar con tarjeta";
}
function trackingHostOk(){try{return location.protocol==="https:"&&new URL(window.TIENDA.urlTiendaPublica).origin===location.origin;}catch{return false;}}
function trackMessage(message,success=false){const el=trackingId("trackingResult");el.hidden=false;el.textContent=message;el.classList.toggle("success",success);}
async function consultTracking(openFor=null){
  if(trackingBusy)return;
  hideTrackingPayment();const generation=trackingGeneration;
  const number=trackingId("trackingNumber").value.trim().replace(/^PED-?/i,""),id=Number(number),code=trackingId("trackingCode").value.trim().toLowerCase();
  if(!/^\d{1,16}$/.test(number)||!Number.isSafeInteger(id)||id<1||!trackingCodeOk(code)){trackMessage("Escribe el número de pedido y el código privado completo que recibiste al registrarlo.");return;}
  if(!trackingHostOk()||!window.EMILY_CLOUD?.configured||typeof window.EMILY_CLOUD.trackOrder!=="function"){trackMessage("El seguimiento no está disponible aquí. Abre la tienda oficial de Emily o actualiza la página.");return;}
  trackingBusy=true;const btn=trackingId("trackingSubmit");btn.disabled=true;btn.textContent="Consultando…";trackMessage("Consultando el estado de tu pedido…",true);
  try{const result=await window.EMILY_CLOUD.trackOrder(id,code);if(generation!==trackingGeneration)return;if(!result?.found){trackMessage("No encontramos ese pedido con el código indicado. Verifica ambos datos.");return;}
    const state=Object.hasOwn(trackingStates,result.status)?trackingStates[result.status]:["Registrado","Consulta a Emily si necesitas más información."];
    let when="";try{when=new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(result.updated_at));}catch{}
    const q=result.shipping_quote,fmt=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
    let quote="";
    if(q?.currency==="USD"&&[q.products,q.shipping,q.total].every(n=>Number.isFinite(Number(n))&&Number(n)>=0)){
     const note=q.destination_country==="EC"?"Envío nacional cotizado; no requiere aduana.":({pending:"Los impuestos de destino aún deben confirmarse.",included:"Los impuestos de destino están incluidos según la cotización.",buyer:"Los gastos aduaneros de destino corresponden al comprador."}[q.duties]||"");
     trackingId("trackingProducts").textContent=fmt(q.products);
     trackingId("trackingShipping").textContent=fmt(q.shipping);
     trackingId("trackingQuotedTotal").textContent=fmt(q.total)+" USD";
     trackingId("trackingQuoteNote").textContent=[q.export_approved?"Exportación aprobada desde Ecuador.":"",note,result.can_pay?"Ya puedes pagar con tarjeta.":"",q.expires_at?"Válida hasta "+new Date(q.expires_at).toLocaleString("es-EC",{timeZone:"America/Guayaquil"}):""].filter(Boolean).join(" ");
     trackingId("trackingQuote").hidden=false;
    }
    const ps=result.payment?.status;
    if(ps==="paid")quote+="\nPago aprobado: "+fmt(result.payment.total)+" USD";
    else if(["review","verifying"].includes(ps))quote+="\nPago por verificar. No vuelvas a pagar hasta confirmar el resultado.";
    else if(ps==="expired")quote+="\nEl enlace anterior expiró sin confirmación en Emily.";
    else if(ps==="prepared")quote+="\nPago pendiente de completar en Payphone.";
    if(result.status==="pending"&&!result.can_pay&&!["paid","review","verifying"].includes(ps))quote+=q?"\nEl pago se habilitará cuando Emily confirme las condiciones y el total.":"\nSi solicitaste envío, espera la cotización de Emily. Si solicitaste retiro y no aparece el pago, contacta a la tienda.";
    trackMessage(trackingNumber(id)+" · "+state[0]+"\n"+state[1]+(when?"\nÚltima actualización: "+when:"")+quote,true);
    displayTrackingPayment(result,id,code);
    if(paymentTracking){
      const pay=trackingId("trackingPaymentStart");
      pay.textContent="Pagar "+fmt(paymentTracking.total)+" en Payphone";
      trackingId("trackingPayment").scrollIntoView({block:"center"});
      if(openFor && openFor.id===id && openFor.code===code && !q && !ps && result.status==="pending" && openFor.cents===Math.round(paymentTracking.total*100)) pay.click();
    }
  }catch{trackMessage("No pudimos consultar el estado. Comprueba la conexión y vuelve a intentarlo.");}
  finally{trackingBusy=false;btn.disabled=false;btn.textContent="Consultar pedido";}
}
function trackFromLink(){const params=new URLSearchParams(location.hash.slice(1)),number=params.get("pedido"),code=params.get("codigo");if(!number||!code||!trackingCodeOk(code))return;trackingId("trackingNumber").value=number;trackingId("trackingCode").value=code;trackingId("seguimiento").scrollIntoView({block:"start"});consultTracking();}
function showTrackingReceipt(receipt){const panel=trackingId("trackingReceipt");panel.hidden=true;if(receipt.demo||!trackingCodeOk(String(receipt.tracking_code||"")))return;
 const number=trackingNumber(receipt.id),code=String(receipt.tracking_code).toLowerCase();const link=new URL(window.TIENDA.urlTiendaPublica);link.search="";link.hash=new URLSearchParams({pedido:number,codigo:code}).toString();
 trackingId("receiptTrackingNumber").textContent=number;trackingId("receiptTrackingCode").value=code;trackingId("receiptTrackingLink").value=link.href;trackingId("receiptTrackingOpen").href=link.hash;trackingId("receiptTrackingCopyStatus").textContent="";panel.hidden=false;
}
if(trackingId("trackingForm")){
 trackingId("trackingNumber").addEventListener("input",hideTrackingPayment);
 trackingId("trackingCode").addEventListener("input",hideTrackingPayment);
 trackingId("trackingPaymentStart")?.addEventListener("click",async()=>{
  const target=paymentTracking;if(!target||paymentBusy)return;
  const generation=trackingGeneration,btn=trackingId("trackingPaymentStart"),status=trackingId("trackingPaymentStatus"),link=trackingId("trackingPaymentLink");
  paymentBusy=true;btn.disabled=true;link.hidden=true;status.textContent="Preparando pago seguro…";
  try{
   const result=await window.EMILY_CLOUD.paymentPrepareOrder(target.id,target.code);
   if(generation!==trackingGeneration)return;
   if(result?.test!==false||Number(result.amountCents)!==Math.round(target.total*100))throw Error("El importe cambió. Consulta el pedido otra vez.");
   if(!result.url){status.textContent="Ya hay un pago en proceso. Consulta de nuevo antes de pagar.";return;}
   const url=new URL(result.url);if(url.origin!=="https://pay.payphonetodoesposible.com"||url.pathname!=="/Anonymous/Index")throw Error("Enlace de pago no válido.");
   link.href=url.href;link.hidden=false;status.textContent="Abriendo el formulario seguro de Payphone. Si no se abre, utiliza el enlace de abajo.";
   // Same-tab navigation: no popup or second click is needed; retain the explicit fallback link.
   link.click();
  }catch(e){if(generation===trackingGeneration)status.textContent=e.message||"No se pudo preparar el pago.";}
  finally{paymentBusy=false;if(generation===trackingGeneration)btn.disabled=false;}
 });
 trackingId("trackingForm").addEventListener("submit",event=>{event.preventDefault();consultTracking();});
 trackingId("receiptTrackingCopy").addEventListener("click",async()=>{const field=trackingId("receiptTrackingLink");try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(field.value);trackingId("receiptTrackingCopyStatus").textContent="Enlace copiado. Guárdalo para consultar después.";}catch{field.focus();field.select();trackingId("receiptTrackingCopyStatus").textContent="Mantén pulsado el enlace para copiarlo.";}});
 window.addEventListener("hashchange",trackFromLink);trackFromLink();
}

// A QR link requests the exact product, after the updated public catalog has loaded.
const requestedParams=new URLSearchParams(location.search);
const requestedProduct=requestedParams.get("producto");
const qrNotice=document.getElementById("qrNotice");
function qrMessage(message){
  if(!qrNotice)return;
  qrNotice.hidden=false;qrNotice.textContent=message;
}
if(requestedProduct!==null)qrMessage("Cargando la ficha del producto…");
// Load shared catalog before enabling storefront controls.
let activePromotions=[], remoteMeta=null;
if(window.EMILY_CLOUD?.requested){
  const cloudNote=document.getElementById("cloudNote");
  cloudNote.hidden=false;cloudNote.textContent="Cargando catálogo publicado…";
  try{
    const C=window.EMILY_CLOUD;
    const [online,offers]=await Promise.all([C.catalogMeta(),C.publicPromotions()]);
    if(!Array.isArray(offers)||!online||!Array.isArray(online.categories))throw Error("Catálogo no disponible.");activePromotions=offers;
    if(online.initialized){
      // Load only previously saved cart items and a requested share/QR SKU. Do not sanitize a cart on network failure.
      let stored=[];try{const raw=JSON.parse(localStorage.getItem("emily-bolsa-v1")||"[]");if(Array.isArray(raw))stored=raw;}catch{}
      const ids=stored.filter(x=>x&&typeof x.id==="string").map(x=>x.id);
      if(requestedProduct!==null)ids.push(requestedProduct);
      window.PRODUCTOS=await C.catalogItems(ids);
      remoteMeta=online;window.TIENDA.catalogoDemo=online.demo;
    }
    else{window.TIENDA.catalogoDemo=true;cloudNote.textContent="Catálogo de ejemplo: pendiente de la primera publicación.";}
    if(online.initialized)cloudNote.hidden=true;
  }catch{
    cloudNote.textContent="No pudimos cargar el catálogo actualizado. Recarga esta página para intentarlo de nuevo.";
    if(requestedProduct!==null)qrMessage("No pudimos consultar el producto. Comprueba tu conexión y recarga la página.");
    for(const el of document.querySelectorAll("#openCart,#searchButton,#orderForm input,#orderForm select,#orderForm textarea,#orderForm button,#editCart,.catalog-tools input,.catalog-tools button,.catalog-tools select"))el.disabled=true;
    return;
  }
}

const config = window.TIENDA;
const orderEmail=String(config.correoPedidos||"").trim();
const hasOrderEmail=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(orderEmail);
const S = window.STOCK;
const lowStock=Number.isInteger(config.umbralStockBajo)&&config.umbralStockBajo>=0?config.umbralStockBajo:3;
const products = window.PRODUCTOS;
const byId = Object.assign(Object.create(null),Object.fromEntries(products.map(p => [p.id, p])));
function remember(items){
  for(const p of items){if(!p||typeof p.id!=="string")continue;
    if(!Object.hasOwn(byId,p.id))products.push(p);
    else {const i=products.findIndex(x=>x.id===p.id);if(i>=0)products[i]=p;}
    byId[p.id]=p;
  }
}
const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat("en-US", {style:"currency",currency:config.moneda || "USD"}).format(n);
const e = value => String(value).replace(/[&<>"']/g, v => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[v]);
const getOffer=p=>window.EMILY_PROMO.effective(p,activePromotions);
const price=p=>getOffer(p).price;
const priceMarkup=p=>{const q=getOffer(p);return q.rule?'<span class="promo-price"><s>'+money(q.base)+'</s> <strong>'+money(q.price)+'</strong><small>'+e(q.rule.name)+'</small></span>':money(q.price);};
const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const key = "emily-bolsa-v1";
const photo = (p, alt=p.nombre) => {
  const src = p.imagen || (Number.isInteger(p.imagenPos)?"assets/producto-"+String(p.imagenPos+1).padStart(2,"0")+".webp":"");
  return src?'<img class="product-photo image-photo" src="'+e(src)+'" alt="'+e(alt)+'" loading="lazy">':'<div class="product-photo no-photo" role="img" aria-label="'+e(alt)+' · Sin fotografía"><span>Sin fotografía</span></div>';
};
const colors = S.colors;
const sizes = S.sizes;
let cartAdjusted=false;
function loadCart(){
  try {
    const value=JSON.parse(localStorage.getItem(key)||"[]");
    const cleaned=S.sanitizeCart(value,products);
    if(Array.isArray(value)&&JSON.stringify(value)!==JSON.stringify(cleaned)){
      cartAdjusted=true;
      localStorage.setItem(key,JSON.stringify(cleaned));
    }
    return cleaned;
  } catch { return []; }
}
let cart=loadCart();
function stockState(n){
  if(n===0)return {kind:"out",label:"Agotado"};
  if(n<=lowStock)return {kind:"low",label:n===1?"¡Última unidad!":"¡Últimas unidades! ("+n+")"};
  return {kind:"in",label:"Disponible: "+n+(n===1?" unidad":" unidades")};
}
function stockBadge(p){
  const available=S.remainingTotal(p,cart);
  const st=stockState(available);
  const inBag=S.total(p)-available;
  const label=available===0&&inBag>0?"Agotado · "+inBag+" en tu bolsa":st.label;
  return '<span class="stock-badge '+st.kind+'"><span class="stock-dot" aria-hidden="true"></span>'+e(label)+'</span>';
}
let gender="Todos", category="Todos", modelType="Todos";
let visibleLimit=12;
let remoteItems=[],remoteNext=null,remoteCursor=null,remoteHistory=[],remoteKey="",remoteSeq=0,remoteLoading=false,remoteError=false,searchTimer;
let toastTimer;
let orderMessage="";
const sum = () => cart.reduce((s,x)=>s+Math.round(price(byId[x.id])*100)*x.qty,0)/100;
const count = () => cart.reduce((s,x)=>s+x.qty,0);
function notify(message){
  $("toast").textContent=message; $("toast").classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600);
}
function persist(){
  try { localStorage.setItem(key,JSON.stringify(cart)); } catch {}
  renderCart();renderProducts();
}
function showDialog(id){
  const dialog=$(id);
  if(!dialog.open) dialog.showModal();
}
function closeDialog(id){ const d=$(id); if(d.open) d.close(); }
for(const dialog of document.querySelectorAll("dialog")){
  dialog.addEventListener("click",event=>{if(event.target===dialog){
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) dialog.close();
  }});
  dialog.addEventListener("close",()=>{if(!document.querySelector("dialog[open]")) document.body.style.overflow="";});
}
const observer=new MutationObserver(()=>{document.body.style.overflow=document.querySelector("dialog[open]")?"hidden":"";});
document.querySelectorAll("dialog").forEach(d=>observer.observe(d,{attributes:true,attributeFilter:["open"]}));
document.querySelectorAll(".brand").forEach(x=>x.textContent=config.nombre);
document.title=config.nombre+" | Moda y accesorios";
$("contactEmail").textContent=hasOrderEmail?orderEmail:"Contacto por configurar";
$("contactEmail").href=hasOrderEmail?"mailto:"+orderEmail:"#pedido";
$("year").textContent=new Date().getFullYear();
$("demoNote").hidden=!config.catalogoDemo;
const categoryInfo=remoteMeta?remoteMeta.categories: [...new Set(products.map(p=>p.categoria))].map(name=>{
  const models=products.filter(p=>p.categoria===name);return {name,count:models.length,cover:models[0],types:[...new Set(models.map(p=>p.tipo).filter(Boolean))]};
});
const categories=categoryInfo.map(x=>x.name);
const categoryDescriptions={
  "Cadenas":"Descubre diseños con dijes, eslabones y acabados para hombre y mujer.",
  "Calzado":"Compara zapatillas, sandalias, mocasines, tacones y botines.",
  "Camisetas":"Encuentra camisetas básicas y polos de distintos estilos.",
  "Camisas":"Explora camisas de manga larga, manga corta y blusas.",
  "Bisutería y accesorios":"Elige entre aretes, pulseras, anillos, relojes y gafas."
};
$("categorySelect").innerHTML='<option value="Todos">Todas las categorías</option>'+categories.map(c=>'<option value="'+e(c)+'">'+e(c)+'</option>').join("");
$("categoryCards").innerHTML=categoryInfo.map(info=>{
  const cat=info.name;
  return '<button class="category-card" data-category="'+e(cat)+'" aria-label="Ver catálogo de '+e(cat)+', '+info.count+' modelos">'+photo(info.cover,cat)+'<span class="category-label"><span><strong>'+e(cat)+'</strong><small>'+info.count+' modelos</small></span><span class="category-arrow" aria-hidden="true">↗</span></span><span class="category-cta">Ver catálogo</span></button>';
}).join("");
function filter(g,c,scroll=true){
  if(c!==category){modelType="Todos";$("search").value="";}
  gender=g; category=c; visibleLimit=12;
  $("categorySelect").value=category;renderProducts();
  if(scroll) $("catalogo").scrollIntoView({behavior:"smooth"});
}
function renderCategory(){
  const isAll=category==="Todos";
  $("catalogBreadcrumb").hidden=isAll;
  $("catalog-title").textContent=isAll?(gender==="Todos"?"Todos los modelos":"Moda para "+gender.toLowerCase()):"Catálogo de "+category.toLowerCase();
  $("catalogDescription").textContent=isAll?"Explora la colección completa o busca un modelo específico.":(categoryDescriptions[category]||"Compara nuestros modelos y selecciona el que más te guste.");
  const types=isAll?[]:(categoryInfo.find(x=>x.name===category)?.types||[]).filter(Boolean);
  if(!types.includes(modelType))modelType="Todos";
  $("modelFilters").hidden=types.length===0;
  $("modelFilters").innerHTML=types.length?["Todos",...types].map(t=>'<button class="model-chip '+(modelType===t?'active':'')+'" data-type="'+e(t)+'" aria-pressed="'+(modelType===t)+'">'+e(t==="Todos"?"Todos los tipos":t)+'</button>').join(""):"";
  document.querySelectorAll("#categoryCards .category-card").forEach(b=>{
    const active=b.dataset.category===category;
    b.classList.toggle("selected",active);b.setAttribute("aria-pressed",String(active));
  });
}
function renderProducts(){
  renderCategory();
  if(remoteMeta){
    const filters={gender,category,type:modelType,search:$("search").value.trim(),availability:$("stockSelect").value||"Todos",sort:$("sort").value,low:lowStock};
    const quantities=Object.create(null);
    if(filters.availability!=="Todos")for(const item of cart)quantities[item.id]=(quantities[item.id]||0)+item.qty;
    const fingerprint=JSON.stringify([filters,quantities]);
    if(fingerprint!==remoteKey){
      remoteKey=fingerprint;remoteCursor=null;remoteHistory=[];remoteNext=null;remoteItems=[];remoteError=false;
      fetchRemote(filters,quantities,null,[]);
    }else if(!remoteLoading)paintRemote();
    return;
  }
  const term=normalize($("search").value.trim());
  let data=products.filter(p=>(gender==="Todos"||p.publico===gender||p.publico==="Unisex")&&(category==="Todos"||p.categoria===category)&&(modelType==="Todos"||p.tipo===modelType)&&(!term||normalize([p.nombre,p.categoria,p.tipo,p.publico,...colors(p),p.detalle,p.id,p.codigoQR||""].join(" ")).includes(term)));
  const availability=$("stockSelect").value||"Todos";
  if(availability==="Disponible")data=data.filter(p=>S.remainingTotal(p,cart)>0);
  if(availability==="Pocas")data=data.filter(p=>S.remainingTotal(p,cart)>0&&S.remainingTotal(p,cart)<=lowStock);
  if(availability==="Agotado")data=data.filter(p=>S.remainingTotal(p,cart)===0);
  const sort=$("sort").value;
  if(sort==="priceAsc") data.sort((a,b)=>price(a)-price(b));
  if(sort==="priceDesc") data.sort((a,b)=>price(b)-price(a));
  if(sort==="name") data.sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));
  $("resultCount").textContent=data.length+" "+(data.length===1?"modelo":"modelos");
  $("emptyResults").hidden=data.length!==0;
  const displayed=data.slice(0,visibleLimit);
  $("loadMoreWrap").hidden=displayed.length>=data.length;
  $("shownCount").textContent="Viendo "+displayed.length+" de "+data.length+" modelos";
  $("catalogPrevious").hidden=true;
  $("loadMore").textContent="Ver más modelos +";
  paintProducts(displayed);
}
function paintProducts(displayed){
  $("products").innerHTML=displayed.map(p=>{
    const sold=S.remainingTotal(p,cart)===0;
    return '<article class="product-card '+(sold?'sold-out':'')+'"><button class="photo-btn" data-product="'+e(p.id)+'" aria-label="Ver '+e(p.nombre)+'">'+photo(p)+(sold?'<span class="sold-banner">AGOTADO</span>':'')+'</button><div class="product-info"><div class="product-meta"><span>'+e(p.tipo||p.categoria)+'</span><span>'+e(p.publico)+'</span></div><h3>'+e(p.nombre)+'</h3><p class="model-ref">Ref. '+e(p.id)+'</p>'+stockBadge(p)+'<div class="card-bottom"><span class="product-price">'+priceMarkup(p)+'</span><button class="add-btn" data-product="'+e(p.id)+'" aria-label="'+(sold?'Agotado: ':'Elegir ')+e(p.nombre)+'" '+(sold?'disabled':'')+'>'+(sold?'Agotado':'Elegir <span aria-hidden="true">+</span>')+'</button></div><button class="share-card-btn" type="button" data-share-product="'+e(p.id)+'" aria-label="Compartir '+e(p.nombre)+'">Compartir <span aria-hidden="true">↗</span></button></div></article>';
  }).join("");
  document.querySelectorAll("#genderFilters .chip").forEach(b=>{const active=b.dataset.gender===gender;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
}
function paintRemote(){
  $("emptyResults").hidden=remoteItems.length!==0||remoteError||remoteLoading;
  const start=remoteHistory.length*12+1,end=start+remoteItems.length-1;
  const filters=JSON.parse(remoteKey||"[{}]")[0];
  const unfiltered=filters.gender==="Todos"&&filters.category==="Todos"&&filters.type==="Todos"&&!filters.search&&filters.availability==="Todos";
  $("resultCount").textContent=remoteError?"":unfiltered?remoteMeta.total+" modelos":remoteNext?"Más resultados disponibles":end>0?end+" "+(end===1?"modelo":"modelos"):"0 modelos";
  $("loadMoreWrap").hidden=!remoteNext&&!remoteHistory.length&&!remoteError;
  $("catalogPrevious").hidden=!remoteHistory.length;
  $("catalogPrevious").disabled=remoteLoading;
  $("loadMore").hidden=!remoteNext&&!remoteError;
  $("loadMore").disabled=remoteLoading;
  $("loadMore").textContent=remoteError?"Reintentar":"Siguientes modelos →";
  $("shownCount").textContent=remoteError?"No se pudo cargar la página. Reintenta.":remoteItems.length?"Mostrando "+start+"–"+end+(unfiltered?" de "+remoteMeta.total:""):"";
  paintProducts(remoteItems);
}
async function fetchRemote(filters,quantities,cursor,history){
  const seq=++remoteSeq;remoteLoading=true;remoteError=false;
  $("resultCount").textContent="Cargando modelos…";$("emptyResults").hidden=true;
  $("loadMore").disabled=true;$("catalogPrevious").disabled=true;
  $("products").setAttribute("aria-busy","true");
  // Old search results must not be shown for new filters.
  if(!remoteItems.length)paintProducts([]);
  try{
    const page=await window.EMILY_CLOUD.catalogPage(filters,cursor,quantities);
    if(seq!==remoteSeq)return;
    if(String(page.version)!==String(remoteMeta.version)){
      // Don't silently combine pages from two inventory versions.
      throw Error("El catálogo cambió. Recarga la página para ver las existencias actualizadas.");
    }
    remember(page.items);remoteItems=page.items;remoteNext=page.next;remoteCursor=cursor;remoteHistory=history;
  }catch(err){
    if(seq!==remoteSeq)return;
    remoteError=true;notify(err.message||"No se pudo cargar el catálogo.");
  }finally{
    if(seq===remoteSeq){remoteLoading=false;$("products").removeAttribute("aria-busy");paintRemote();}
  }
}
function navigateRemote(direction){
  if(!remoteMeta||remoteLoading||!remoteKey)return;
  const [filters,quantities]=JSON.parse(remoteKey);
  if(remoteError){fetchRemote(filters,quantities,remoteCursor,remoteHistory);return;}
  if(direction===1&&remoteNext)fetchRemote(filters,quantities,remoteNext,[...remoteHistory,remoteCursor]);
  else if(direction===-1&&remoteHistory.length)fetchRemote(filters,quantities,remoteHistory.at(-1),remoteHistory.slice(0,-1));
  $("catalogo").scrollIntoView({behavior:"smooth"});
}
function productShareHTML(p,expanded){
  // Always use the public storefront: never carry administrator or private order parameters.
  let url;try{url=new URL(config.urlTiendaPublica);if(url.protocol!=="https:")return "";url.search="";url.hash="";url.searchParams.set("producto",p.id);}catch{return "";}
  const link=url.href,title=p.nombre+" | "+config.nombre,message="Mira este producto de "+config.nombre+": "+p.nombre;
  const wa="https://wa.me/?text="+encodeURIComponent(message+"\n"+link),fb="https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(link);
  return '<details class="product-share" id="productShare" '+(expanded?'open':'')+'><summary>Compartir producto</summary><div class="share-options"><a class="share-option" href="'+e(wa)+'" target="_blank" rel="noopener noreferrer">WhatsApp</a><a class="share-option" href="'+e(fb)+'" target="_blank" rel="noopener noreferrer">Facebook</a>'+(typeof navigator.share==="function"?'<button class="share-option" type="button" id="nativeProductShare">Más opciones</button>':'')+'<button class="share-option" type="button" id="copyProductLink">Copiar enlace</button></div><input id="productShareLink" class="share-link" type="text" readonly aria-label="Enlace público del producto" value="'+e(link)+'" data-share-title="'+e(title)+'" data-share-text="'+e(message)+'" hidden><p class="share-feedback" id="productShareStatus" role="status" aria-live="polite" hidden></p></details>';
}
async function copyProductShare(){
  const input=$("productShareLink"),status=$("productShareStatus");if(!input||!status)return;
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(input.value);}else{input.hidden=false;input.focus();input.select();input.setSelectionRange(0,input.value.length);if(!document.execCommand("copy"))throw Error();}status.textContent="Enlace copiado. Ya puedes pegarlo donde quieras.";}
  catch{input.hidden=false;input.focus();input.select();input.setSelectionRange(0,input.value.length);status.textContent="Mantén pulsado el enlace o selecciónalo para copiarlo.";}
  status.hidden=false;
}
async function nativeProductShare(){
  const input=$("productShareLink");if(!input)return;
  try{await navigator.share({title:input.dataset.shareTitle,text:input.dataset.shareText,url:input.value});}
  catch(err){if(err?.name!=="AbortError")await copyProductShare();}
}
function relatedMarkup(p,related){
  return related.length?'<section class="related-models"><div class="related-heading"><h3>Otros modelos de '+e(p.categoria.toLowerCase())+'</h3><button class="text-link" type="button" data-model-catalog="'+e(p.categoria)+'">Ver catálogo completo ↗</button></div><div class="related-grid">'+related.map(item=>'<button class="related-card" data-product="'+e(item.id)+'" type="button" aria-label="Ver modelo '+e(item.nombre)+'">'+photo(item)+'<strong>'+e(item.nombre)+'</strong><span>'+priceMarkup(item)+'</span>'+stockBadge(item)+'</button>').join("")+'</div></section>':"";
}
function showProduct(id,initialVariant=null,shareOpen=false){
  const p=byId[id];if(!p)return;
  const colorOptions=colors(p).map(c=>'<option value="'+e(c)+'">'+e(c)+'</option>').join("");
  const related=products.filter(item=>item.categoria===p.categoria&&item.id!==id).slice(0,4);
  const relatedHTML=relatedMarkup(p,related);
  $("productDetail").innerHTML='<div class="detail-layout">'+photo(p)+'<div class="detail-copy"><span class="eyebrow">'+e(p.categoria)+' · '+e(p.publico)+'</span><h2 id="detailName">'+e(p.nombre)+'</h2><p class="model-ref">Referencia: '+e(p.id)+'</p><span class="product-price">'+priceMarkup(p)+'</span><p class="description">'+e(p.detalle)+'</p>'+productShareHTML(p,shareOpen)+(config.catalogoDemo?'<p class="demo-note">Producto de catálogo de ejemplo.</p>':'')+'<form id="addForm"><div class="stock-detail" id="stockDetail" role="status" aria-live="polite"></div><label>Color<select id="selectedColor">'+colorOptions+'</select></label><label>Talla<select id="selectedSize" required></select></label><label>Cantidad<input class="detail-quantity" id="selectedQuantity" type="number" min="1" max="99" step="1" value="1" required></label><button class="btn btn-dark" id="addProductButton" type="submit">Añadir a mi bolsa <span>+</span></button></form><p class="detail-note">Las existencias mostradas corresponden al último catálogo publicado. Tu solicitud no reserva unidades.</p></div></div>'+relatedHTML;
  function refreshSizes(scannedSize=null){
    const color=$("selectedColor").value||colors(p)[0];
    const previous=$("selectedSize").value;
    const single=sizes(p).length===1;
    $("selectedSize").innerHTML=(single?"":'<option value="">Selecciona tu talla</option>')+sizes(p).map(size=>{
      const qty=S.remaining(p,cart,size,color),recorded=S.variant(p,size,color);
      const label=size+(recorded===0?' — Agotado':qty===0?' — Agotado (en tu bolsa)':S.hasVariants(p)?' — '+qty+' disp.':'');
      return '<option value="'+e(size)+'" '+(qty===0&&size!==scannedSize?'disabled':'')+'>'+e(label)+'</option>';
    }).join("");
    $("selectedSize").value=scannedSize!==null&&sizes(p).includes(scannedSize)?scannedSize:single?sizes(p)[0]:(sizes(p).includes(previous)&&S.remaining(p,cart,previous,color)>0?previous:"");
    updateAvailability();
  }
  function updateAvailability(){
    const color=$("selectedColor").value||colors(p)[0],size=$("selectedSize").value;
    const selected=sizes(p).includes(size)&&colors(p).includes(color);
    const total=S.total(p),available=selected?S.remaining(p,cart,size,color):S.remainingTotal(p,cart);
    const recorded=selected?S.variant(p,size,color):total;
    const state=stockState(available);
    let message=state.label;
    if(recorded>0&&available===0)message="Agotado · Todas las unidades disponibles ya están en tu bolsa.";
    else if(selected&&S.hasVariants(p))message+=" en esta talla y color";
    else if(available>0&&!selected)message+=" en total. Selecciona una talla.";
    if(selected&&!S.hasVariants(p)&&window.EMILY_CATALOG.choices(p).length>1)message+=" · Stock compartido del modelo.";
    $("stockDetail").className="stock-detail "+state.kind;
    $("stockDetail").textContent=message;
    const existing=cart.find(x=>x.id===id&&x.size===size&&x.color===color);
    const max=selected?Math.min(available,99-(existing?.qty||0)):0;
    $("selectedQuantity").max=String(Math.max(1,max));
    $("selectedQuantity").disabled=max===0;
    if(max>0&&Number($("selectedQuantity").value)>max)$("selectedQuantity").value=String(max);
    if(max>0&&Number($("selectedQuantity").value)<1)$("selectedQuantity").value="1";
    $("addProductButton").disabled=max===0;
    $("addProductButton").textContent=available===0?"Agotado":max===0?(selected?"Límite de cantidad alcanzado":"Selecciona una talla"):"Añadir a mi bolsa +";
  }
  $("selectedColor").addEventListener("change",()=>refreshSizes());
  $("selectedSize").addEventListener("change",updateAvailability);
  if(initialVariant)$("selectedColor").value=initialVariant.color;
  refreshSizes(initialVariant?initialVariant.talla:null);
  $("addForm").addEventListener("submit",event=>{
    event.preventDefault();
    const size=$("selectedSize").value,color=$("selectedColor").value,qty=Number($("selectedQuantity").value);
    if(!sizes(p).includes(size)||!colors(p).includes(color)||!Number.isInteger(qty)||qty<1||qty>99){notify("Selecciona talla, color y cantidad válidos.");return;}
    const existing=cart.find(x=>x.id===id&&x.size===size&&x.color===color);
    const max=Math.min(S.remaining(p,cart,size,color),99-(existing?.qty||0));
    if(qty>max){notify(max===0?"No quedan unidades disponibles de esta selección.":"Solo puedes añadir "+max+" unidades de esta selección.");updateAvailability();return;}
    if(existing)existing.qty+=qty;
    else cart.push({id,size,color,qty});
    persist();closeDialog("productDialog");notify(p.nombre+" añadido a tu bolsa");
    if(requestedProduct===id)showDialog("cartDialog");
  });
  showDialog("productDialog");
  $("productDialog").scrollTop=0;
  if(remoteMeta&&related.length<4){
    const detail=$("productDetail"),layout=detail.querySelector(".detail-layout");
    window.EMILY_CLOUD.catalogPage({category:p.categoria}).then(page=>{
      if(String(page.version)!==String(remoteMeta.version)||!layout?.isConnected||!$("productDialog").open)return;
      remember(page.items);
      const models=page.items.filter(item=>item.id!==id).slice(0,4);
      if(models.length){detail.querySelector(".related-models")?.remove();detail.insertAdjacentHTML("beforeend",relatedMarkup(p,models));}
    }).catch(()=>{});
  }
  $("copyProductLink")?.addEventListener("click",copyProductShare);
  $("nativeProductShare")?.addEventListener("click",nativeProductShare);
  if(shareOpen&&$("productShare")){const summary=$("productShare").querySelector("summary");summary.focus({preventScroll:true});$("productShare").scrollIntoView({block:"nearest"});}
}
function renderCart(){
  $("cartCount").textContent=count();
  $("cartTotal").textContent=money(sum());$("formTotal").textContent=money(sum());updateCheckoutTotal();
  if(!cart.length){
    $("cartItems").innerHTML='<div class="cart-empty"><h3>Tu bolsa está vacía</h3><p class="muted">Agrega las prendas y accesorios que te gusten o describe lo que buscas al solicitar tu pedido.</p></div>';
    $("orderSummary").innerHTML='<p class="muted">Aún no has añadido artículos. También puedes describir lo que buscas en el formulario.</p>';
    return;
  }
  $("cartItems").innerHTML=cart.map((x,i)=>{
    const p=byId[x.id]; return '<article class="cart-item">'+photo(p)+'<div><h3>'+e(p.nombre)+'</h3><p class="muted">'+e(x.color)+' · Talla '+e(x.size)+'</p>'+(S.remaining(p,cart,x.size,x.color)===0?'<span class="stock-badge out">Sin más unidades disponibles</span>':'')+'<div class="cart-row"><div class="qty" aria-label="Cantidad"><button data-qty="-1" data-index="'+i+'" aria-label="Reducir cantidad">−</button><span>'+x.qty+'</span><button data-qty="1" data-index="'+i+'" aria-label="Aumentar cantidad" '+(x.qty>=99||S.remaining(p,cart,x.size,x.color)<=0?'disabled':'')+'>+</button></div><strong>'+money(price(p)*x.qty)+'</strong></div><button class="remove-item" data-remove="'+i+'">Eliminar</button></div></article>';
  }).join("");
  $("orderSummary").innerHTML=cart.map(x=>'<div class="summary-item"><span>'+x.qty+' × '+e(byId[x.id].nombre)+' ('+e(x.size)+', '+e(x.color)+')</span><strong>'+money(price(byId[x.id])*x.qty)+'</strong></div>').join("");
}
let cardAvailable=false,cardChecked=false;
function renderPaymentChoice(){
 const card=$("payCard"),email=$("payEmail");
 const national=($("shippingCountry")?.value||"EC")==="EC",pickup=$("delivery")?.value==="Retiro a coordinar",allowed=cardAvailable&&(national||!pickup);
 card.disabled=!allowed;if(!allowed)email.checked=true;
 $("heroCardStatus").textContent=cardAvailable?"Payphone · Ecuador e internacional":cardChecked?"Próximamente":"Consultando disponibilidad";
 $("cardAvailability").textContent=!cardAvailable?(cardChecked?"Temporalmente no disponible":"Comprobando disponibilidad"):!$("delivery").value?"Elige la entrega en el paso 1":national&&pickup?"Pago inmediato con retiro":national?"Primero cotizamos el envío":"Requiere confirmar el envío internacional";
 $("cardChoiceHelp").textContent=email.checked?"Emily te escribirá para acordar el pago y la entrega. No envíes datos de tarjeta por correo.":!$("delivery").value?"Selecciona cómo recibirás tu compra para ver cuándo puedes pagar.":pickup?"Al continuar se abrirá el formulario de Payphone. Ingresa allí los datos de tu tarjeta nacional o internacional.":national?"Enviaremos tu solicitud sin cobrar. Guarda el enlace de Mi pedido para revisar el envío y pagar con tarjeta en Payphone.":"Emily revisará la cobertura, el envío y la exportación. Guarda el enlace de Mi pedido para consultar el total en USD y pagar en Payphone cuando se apruebe. Pueden aplicarse gastos de aduana en destino.";
 if(directReady&&!sending&&!config.catalogoDemo){
  $("submitOrder").textContent=email.checked?"Enviar pedido por correo":!$("delivery").value?"Elegir entrega":pickup&&cart.length?"Pagar "+money(sum())+" con Payphone":pickup?"Continuar a Payphone":"Solicitar cotización de envío";
  $("submissionHelp").textContent=email.checked?"El pedido se registra sin cobro.":!cart.length?"Agrega un producto a la bolsa para pagar con tarjeta.":!$("delivery").value?"Completa el paso 1 para continuar.":pickup?"Sin costo de envío. Confirma el pago en Payphone.":"El formulario de tarjeta se abre desde Mi pedido una vez confirmado el total.";
 }
}
function goToOrder(method="current"){
 closeDialog("cartDialog");
 if(method==="card"&&cardAvailable)$("payCard").checked=true;
 else if(method==="email"||!cardAvailable)$("payEmail").checked=true;
 renderPaymentChoice();
 $("orderForm").scrollIntoView({behavior:"smooth",block:"start"});
}
document.addEventListener("click",event=>{
  const target=event.target.closest("button,a");if(!target)return;
  if(target.dataset.close){closeDialog(target.dataset.close);return;}
  if(target.dataset.shareProduct){showProduct(target.dataset.shareProduct,null,true);return;}
  if(target.dataset.product){showProduct(target.dataset.product);return;}
  if(target.dataset.gender){event.preventDefault();filter(target.dataset.gender,target.closest("#genderFilters")?category:"Todos",!target.closest("#genderFilters"));return;}
  if(target.dataset.modelCatalog){closeDialog("productDialog");$("search").value="";modelType="Todos";filter("Todos",target.dataset.modelCatalog);return;}
  if(target.dataset.category){event.preventDefault();$("search").value="";modelType="Todos";filter("Todos",target.dataset.category);return;}
  if(target.dataset.type){modelType=target.dataset.type;visibleLimit=12;renderProducts();return;}
  if(target.hasAttribute("data-qty")){
    const x=cart[Number(target.dataset.index)];if(!x)return;
    const delta=Number(target.dataset.qty);
    if(delta>0&&(x.qty>=99||S.remaining(byId[x.id],cart,x.size,x.color)<delta)){notify("Has alcanzado el stock disponible.");return;}
    x.qty=Math.min(99,x.qty+delta);if(x.qty<=0)cart.splice(Number(target.dataset.index),1);
    persist();return;
  }
  if(target.hasAttribute("data-remove")){cart.splice(Number(target.dataset.remove),1);persist();}
});
$("search").addEventListener("input",()=>{visibleLimit=12;clearTimeout(searchTimer);if(remoteMeta)searchTimer=setTimeout(renderProducts,220);else renderProducts();});
$("sort").addEventListener("change",()=>{visibleLimit=12;renderProducts();});
$("stockSelect").addEventListener("change",()=>{visibleLimit=12;renderProducts();});
$("categorySelect").addEventListener("change",()=>{filter(gender,$("categorySelect").value,false);});
$("clearFilters").addEventListener("click",()=>{$("search").value="";$("sort").value="featured";$("stockSelect").value="Todos";modelType="Todos";filter("Todos","Todos",false);});
$("loadMore").addEventListener("click",()=>{if(remoteMeta)navigateRemote(1);else{visibleLimit+=12;renderProducts();}});
$("catalogPrevious").addEventListener("click",()=>navigateRemote(-1));
$("searchButton").addEventListener("click",()=>{$("catalogo").scrollIntoView({behavior:"smooth"});$("search").focus({preventScroll:true});});
$("openCart").addEventListener("click",()=>showDialog("cartDialog"));
$("editCart").addEventListener("click",()=>showDialog("cartDialog"));
$("checkoutButton").addEventListener("click",()=>goToOrder());
$("heroPaymentLink").addEventListener("click",event=>{event.preventDefault();goToOrder("card");});
$("payCard").addEventListener("change",renderPaymentChoice);
$("payEmail").addEventListener("change",renderPaymentChoice);
$("submitOrder").addEventListener("click",event=>{
 if($("payCard").checked && !$("delivery").value){event.preventDefault();$("delivery").focus();$("delivery").reportValidity();}
});
const shipping=window.EMILY_SHIPPING;if(shipping)shipping.fill($("shippingCountry"));
function updateCheckoutTotal(){
 const pickup=$("delivery")?.value==="Retiro a coordinar";
 $("checkoutTotalLabel").textContent=pickup?"Total estimado":"Subtotal · envío por confirmar";
 $("checkoutTotal").textContent=money(sum());
 if(pickup && $("payCard").checked && !$("submitOrder").disabled) renderPaymentChoice();
}
function updateDelivery(){
 const national=($("shippingCountry")?.value||"EC")==="EC";
 const pickupOption=[...$("delivery").options].find(o=>o.value==="Retiro a coordinar");
 if(pickupOption)pickupOption.disabled=!national;
 if(!national&&$("delivery").value==="Retiro a coordinar")$("delivery").value="Envío a domicilio";
 $("checkoutRoute").textContent=national?"Ecuador · Compra nacional":(shipping?.name($("shippingCountry").value)||"Internacional")+" · Compra internacional";
 const delivery=$("delivery").value,home=delivery==="Envío a domicilio",pickup=delivery==="Retiro a coordinar";
 $("addressWrap").hidden=!home;$("address").required=home;
 if(!home)$("address").value="";
 for(const [wrap,field] of [["regionWrap","shippingRegion"],["postalWrap","shippingPostal"]]){
  if($(wrap)&&$(field)){$(wrap).hidden=!home;$(field).disabled=!home;if(!home)$(field).value="";}
 }
 if($("shippingEstimate"))$("shippingEstimate").textContent=pickup?"$0,00 · retiro":"Por cotizar";
 updateCheckoutTotal();
 if($("shippingHelp"))$("shippingHelp").textContent=pickup?"Coordina el lugar y horario de retiro con Emily.":home?"Cotizaremos el transporte al destino seleccionado según cobertura, peso y dimensiones. Antes de cobrar, confirmaremos el total y, cuando corresponda, los gastos de aduana.":"Selecciona el destino y la forma de entrega. Confirmaremos cobertura y costo antes de solicitar el pago.";
}
$("delivery").addEventListener("change",()=>{updateDelivery();renderPaymentChoice();});$("shippingCountry")?.addEventListener("change",()=>{updateDelivery();renderPaymentChoice();});updateDelivery();
const form=$("orderForm"),cloud=window.EMILY_CLOUD;
const contactOrderEmail=String(config.correoPedidos||"").trim();
const validOrderEmail=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactOrderEmail);
const legacyHost=/(^|\.)github\.io$/i.test(location.hostname);
let directReady=false,sending=false,lastAttempt=null;
function trustedOrderHost(){
 try{const base=new URL(config.urlTiendaPublica);return location.protocol==="https:"&&!legacyHost&&base.origin===location.origin&&base.protocol==="https:";}
 catch{return false;}
}
function status(message,success=false){
 $("formStatus").hidden=false;$("formStatus").textContent=message;$("formStatus").classList.toggle("success",success);
}
function orderNumber(id){return "PED-"+String(id).padStart(6,"0");}
function requestId(){
 if(typeof crypto.randomUUID==="function")return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
function orderText(data){
 const list=cart.length?cart.map(x=>{const p=byId[x.id];return "- "+p.id+" | "+p.nombre+" | Talla: "+x.size+" | Color: "+x.color+" | Cantidad: "+x.qty+" | Precio unitario: "+money(price(p));}).join("\n"):"- Sin artículos. Revisar observaciones.";
 return "SOLICITUD DE COMPRA - "+config.nombre+"\n\nNombre: "+data.get("nombre")+"\nTeléfono: "+data.get("telefono")+"\nCorreo: "+data.get("email")+"\nCiudad: "+data.get("ciudad")+"\nEntrega: "+data.get("entrega")+"\nDirección: "+(data.get("direccion")||"")+"\n\n"+list+"\n\nSubtotal referencial: "+money(sum())+"\nObservaciones: "+(data.get("observaciones")||"")+"\nSolicitud sin reserva de unidades ni cobro automático."+(config.catalogoDemo?"\nAVISO: Catálogo de demostración.":"");
}
const submit=$("submitOrder");
submit.disabled=true;
submit.textContent="Comprobando pedidos…";
$("submissionHelp").textContent="Comprobando disponibilidad del formulario.";
renderProducts();renderCart();
if(trustedOrderHost()&&cloud?.configured){
 const [ordersResult,cardResult]=await Promise.allSettled([cloud.ordersReady(),cloud.cardPaymentStatus()]);
 directReady=ordersResult.status==="fulfilled"&&ordersResult.value===true;
 cardAvailable=directReady&&!config.catalogoDemo&&cardResult.status==="fulfilled"&&cardResult.value?.available===true;
 cardChecked=true;
}else{cardChecked=true;}
if(directReady){
 submit.disabled=false;submit.textContent=config.catalogoDemo?"Enviar solicitud de prueba":"Enviar solicitud de compra";
 $("submissionHelp").textContent=config.catalogoDemo?"Catálogo de demostración. Utiliza únicamente datos ficticios. No se reserva stock ni se procesa un pago.":"El pedido quedará registrado directamente en la tienda. Las unidades se descontarán al confirmar la venta. No se realiza ningún cobro automático.";
}else if(legacyHost&&validOrderEmail){
 // Preserve previous contact-only workflow while the repository moves to a commercial host.
 // Do not send new personal data to the order database from GitHub Pages.
 submit.disabled=false;submit.textContent="Preparar mensaje de contacto";
 $("submissionHelp").textContent="Se abrirá tu correo con una solicitud lista para enviar. El nuevo panel de pedidos se habilitará en el alojamiento definitivo.";
}else{
 submit.textContent="Pedidos no disponibles";
 $("submissionHelp").textContent="Por el momento no se pueden registrar pedidos. Puedes contactar a la tienda o intentar recargar más tarde.";
}
renderPaymentChoice();
form.addEventListener("submit",async event=>{
 event.preventDefault();if(sending||(!directReady&&!(legacyHost&&validOrderEmail)))return;
 $("formStatus").hidden=true;
 // Refresh only the cart products before ordering; server remains the price/stock authority.
 let verifyProducts=products;
 if(remoteMeta&&cart.length){
  const beforeCart=JSON.stringify(cart),beforeTotal=sum();
  sending=true;submit.disabled=true;
  try{
    const [latestProducts,latestOffers]=await Promise.all([cloud.catalogItems(cart.map(x=>x.id)),cloud.publicPromotions()]);verifyProducts=latestProducts;activePromotions=latestOffers;
    if(JSON.stringify(cart)!==beforeCart){status("Tu bolsa cambió. Revísala y vuelve a enviar.");return;}
    remember(verifyProducts);
    if(verifyProducts.length===new Set(cart.map(x=>x.id)).size&&sum()!==beforeTotal){renderCart();renderProducts();status("El precio cambió. Revisa el total actualizado antes de enviar.");return;}
  }
  catch{status("No pudimos comprobar el stock. Tu bolsa se conserva; reintenta.");return;}
  finally{sending=false;submit.disabled=false;}
 }
 const verified=S.sanitizeCart(cart,verifyProducts);
 if(JSON.stringify(verified)!==JSON.stringify(cart)){cart=verified;persist();status("El stock registrado cambió. Revisa tu bolsa antes de enviar el pedido.");return;}
 const data=new FormData(form);
 const beforePaymentTotal=sum();
 const cardRequested=cardAvailable&&(data.get("pais")==="EC"||data.get("entrega")==="Envío a domicilio")&&data.get("payment_method")==="card";
 const immediateCard=cardRequested&&data.get("pais")==="EC"&&data.get("entrega")==="Retiro a coordinar";
 if(cardRequested&&!cart.length){status("Agrega al menos un producto antes de solicitar el pago con tarjeta.");return;}
 const originalNotes=String(data.get("observaciones")||"").trim();
 const notePrefix=cardRequested?"Preferencia de pago: tarjeta Payphone. ":"";
 if((notePrefix+originalNotes).length>1000){status("Reduce un poco las observaciones para poder registrar la forma de pago.");return;}
 try{if(shipping)shipping.normalizeOrder(data);}catch(err){status(err.message);return;}
 if(!cart.length&&!String(data.get("observaciones")||"").trim()){status("Agrega productos a tu bolsa o escribe lo que deseas consultar.");$("notes").focus();return;}
 if(!directReady){
  orderMessage=orderText(data);$("mailDestination").textContent=contactOrderEmail;$("mailPreview").value=orderMessage;
  $("mailLink").href="mailto:"+encodeURIComponent(contactOrderEmail).replace(/%40/g,"@")+"?subject="+encodeURIComponent("Solicitud de contacto - "+config.nombre)+"&body="+encodeURIComponent(orderMessage);
  $("copyStatus").textContent="";showDialog("mailDialog");return;
 }
 const customer={name:String(data.get("nombre")||"").trim(),phone:String(data.get("telefono")||"").trim(),email:String(data.get("email")||"").trim(),city:String(data.get("ciudad")||"").trim(),delivery:String(data.get("entrega")||""),address:String(data.get("direccion")||"").trim(),notes:notePrefix+originalNotes,consent:data.has("consentimiento")};
 const lines=cart.map(x=>({id:x.id,size:x.size,color:x.color,qty:x.qty,unit_price:Math.round(price(byId[x.id])*100)/100}));
 const payload={p_customer:customer,p_lines:lines,p_demo:Boolean(config.catalogoDemo)};
 const fingerprint=JSON.stringify(payload);
 if(!lastAttempt||lastAttempt.fingerprint!==fingerprint)lastAttempt={fingerprint,id:requestId()};
 const snapshot=JSON.stringify(cart),controls=[...form.querySelectorAll("input,select,textarea")].map(x=>[x,x.disabled]);
 sending=true;submit.disabled=true;submit.textContent="Registrando solicitud…";controls.forEach(([x])=>x.disabled=true);
 try{
  const receipt=await cloud.createOrder({...payload,p_request:lastAttempt.id});
  if(!receipt||!Number.isSafeInteger(Number(receipt.id))||Number(receipt.id)<1||typeof receipt.demo!=="boolean"||!Number.isFinite(Number(receipt.total)))throw Error("No se pudo verificar la recepción. Reintenta sin cambiar los datos.");
  lastAttempt=null;
  const unchanged=JSON.stringify(cart)===snapshot;
  if(unchanged){cart=[];persist();}
  form.reset();if(shipping)shipping.fill($("shippingCountry"));updateDelivery();
  if(trackingId("trackingReceipt")){
   showTrackingReceipt(receipt);
   $("receiptTrackingOpen").textContent=immediateCard?"Continuar al pago con tarjeta":cardRequested?"Consultar cotización y pago":"Consultar mi pedido";
   $("receiptTrackingOpen").classList.toggle("btn-dark",cardRequested);$("receiptTrackingOpen").classList.toggle("btn-outline",!cardRequested);
  }
  status((receipt.demo?"Solicitud de prueba registrada. ":"¡Solicitud recibida! ")+orderNumber(receipt.id)+" · Importe de productos "+money(receipt.total)+". Guarda el número. "+(immediateCard?"Continúa al pago con tarjeta en Mi pedido.":cardRequested?"Guarda tu enlace privado. Ábrelo para consultar la cotización y pagar cuando esté lista.":"La tienda te contactará para confirmar disponibilidad, entrega y pago.")+(unchanged?"":" Tu bolsa cambió durante el envío; revísala antes de ordenar de nuevo."),true);
  if(immediateCard&&!receipt.demo&&trackingCodeOk(String(receipt.tracking_code||""))){
   const code=String(receipt.tracking_code).toLowerCase();
   $("trackingNumber").value=orderNumber(receipt.id);
   $("trackingCode").value=code;
   try{history.replaceState(history.state,"",$("receiptTrackingOpen").getAttribute("href"));}catch{}
   $("seguimiento").scrollIntoView({block:"start"});
   await consultTracking({id:Number(receipt.id),code,cents:Math.round(beforePaymentTotal*100)});
  }
 }catch(err){status((err.message||"No se pudo verificar la recepción.")+" Tu bolsa permanece intacta. Si cambió un precio o promoción, recarga la página y revisa el total. Si fue un problema de conexión, reintenta con los mismos datos.");}
 finally{sending=false;submit.disabled=false;submit.textContent=config.catalogoDemo?"Enviar solicitud de prueba":"Enviar solicitud de compra";controls.forEach(([x,disabled])=>x.disabled=disabled);updateDelivery();renderPaymentChoice();}
});
$("copyOrder").addEventListener("click",async()=>{
 try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(orderMessage);else{$("mailPreview").focus();$("mailPreview").select();if(!document.execCommand("copy"))throw Error();}$("copyStatus").textContent="Mensaje copiado.";}
 catch{$("mailPreview").focus();$("mailPreview").select();$("copyStatus").textContent="Selecciona y copia el texto manualmente.";}
});
renderProducts();renderCart();if(cartAdjusted)notify("Actualizamos tu bolsa según el stock del catálogo publicado.");
if(requestedProduct!==null){
  const valid=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(requestedProduct);
  if(valid&&Object.hasOwn(byId,requestedProduct)){
    try{
      const exact=window.EMILY_CATALOG.selectionFromParams(requestedParams);
      if(exact&&!window.EMILY_CATALOG.hasVariant(byId[requestedProduct],exact))throw Error("La talla o el color de este código QR ya no está disponible. Consulta el modelo desde el catálogo.");
      if(qrNotice)qrNotice.hidden=true;
      document.title=byId[requestedProduct].nombre+" | "+config.nombre;
      showProduct(requestedProduct,exact);
    }catch(err){qrMessage(err.message);}
  }else{
    qrMessage("Este producto no está disponible en el catálogo publicado. Puedes explorar los demás modelos de Emily.");
  }
}

})();
