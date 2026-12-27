"use strict";
window.STORE_POS=(()=>{
 const $=id=>document.getElementById(id),S=window.STOCK,C=window.EMILY_CATALOG;
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
 const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const money=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(v)||0);
 const decimal=window.EMILY_MOBILE.amount,cents=v=>Math.round(decimal(v)*100),number=id=>"PED-"+String(id).padStart(6,"0"),date=v=>new Date(v).toLocaleString("es-EC",{timeZone:"America/Guayaquil"});
 const methods={cash:"Efectivo",transfer:"Transferencia",card:"Tarjeta",other:"Otro"};
 const legacyKey="emily_pos_pending_v8";
 function init({cloud,hasChanges,refreshInventory}){
  const dlg=$("posDialog");if(!dlg||dlg.dataset.ready)return;dlg.dataset.ready="true";
  // Pending local operations belong to the authenticated account, not another employee.
  const key=legacyKey+":"+(cloud.accountId?.()||"legacy");
  try{
   if(cloud.accessRole?.()==="admin"&&sessionStorage.getItem(legacyKey)&&!sessionStorage.getItem(key)){
    sessionStorage.setItem(key,sessionStorage.getItem(legacyKey));sessionStorage.removeItem(legacyKey);
   }
  }catch{}

  let items=[],rules=[],cart=[],demo=true,shift=null,pending=null,busy=false,loading=false,offset=0,totalRows=0,history=[],historyGen=0,stream=null,scanGen=0,scanTimer=null;
  // Modo de venta rápida: el escaneo solo prepara el carrito, nunca confirma una venta.
  let quickMode=false;
  const quickBar=document.createElement("div"),quickToggle=document.createElement("button"),quickHint=document.createElement("p");
  quickBar.className="pos-actions";quickToggle.id="posQuickToggle";quickToggle.type="button";quickToggle.className="secondary";quickToggle.setAttribute("aria-pressed","false");quickToggle.textContent="Venta rápida: desactivada";
  quickHint.className="small-help";quickHint.textContent="Activa para agregar una unidad al escanear un código exacto. El lector USB o Bluetooth debe enviar Enter al terminar.";
  quickBar.append(quickToggle);$("posSearchForm").before(quickBar,quickHint);
  function focusScan(){const input=$("posSearch");if(!input.disabled){input.focus({preventScroll:true});input.select();}}
  quickToggle.onclick=()=>{if(busy||pending||loading)return;quickMode=!quickMode;quickToggle.setAttribute("aria-pressed",String(quickMode));quickToggle.className=quickMode?"primary":"secondary";quickToggle.textContent="Venta rápida: "+(quickMode?"activada":"desactivada");if(quickMode){$("posSearch").value="";focusScan();}};
  const status=(t,k="")=>{$("posStatus").textContent=t;$("posStatus").className="status "+k;};
  const promo=p=>window.EMILY_PROMO.effective(p,rules);
  const displayPrice=p=>{const q=promo(p);return q.rule?money(q.base)+" → "+money(q.price)+" · "+q.rule.name:money(q.price);};
  const price=()=>cart.reduce((n,x)=>n+cents(x.unit_price)*x.qty,0)/100;
  const selected=()=>items.find(x=>x.id===$("posProduct").value);
  const options=(el,values,placeholder,chosen="")=>{el.innerHTML='<option value="">'+esc(placeholder)+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");el.value=values.includes(chosen)?chosen:values.length===1?values[0]:"";};
  const controls=()=>{const locked=busy||!!pending||loading;
   for(const el of $("posSale").querySelectorAll("input,select,button"))el.disabled=locked;
   $("posConfirm").disabled=busy||loading||(!pending&&(demo||!shift||!cart.length||hasChanges()));
   $("posConfirm").title=demo?"Catálogo de ejemplo":!shift?"Abre caja primero":!cart.length?"Agrega un producto":hasChanges()?"Publica los cambios pendientes":"";$("posConfirm").textContent=pending?"Reintentar la misma venta":"Confirmar venta";
   $("posClose").disabled=busy;
   $("posPhoto").disabled=$("posCapture").disabled=locked;$("posGoCash").disabled=busy||!!pending;
  };
  function avail(){
   const p=selected(),s=$("posSize").value,c=$("posColor").value;
   $("posAvailable").textContent=p&&s&&c?"Disponible: "+S.remaining(p,cart,s,c)+" · "+displayPrice(p):"Selecciona talla y color.";
  }
  function variants(s="",c=""){
   const p=selected();options($("posSize"),p?S.sizes(p):[],"Elegir talla",s);options($("posColor"),p?S.colors(p):[],"Elegir color",c);avail();
  }
  function results(rows,id="",variant=null){
   const el=$("posProduct");el.innerHTML='<option value="">Seleccionar producto</option>'+rows.slice(0,80).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nombre)+' · '+esc(p.id)+' · '+displayPrice(p)+' · '+S.total(p)+' u.</option>').join("");
   el.value=rows.some(p=>p.id===id)?id:rows.length===1?rows[0].id:"";
   variants(variant?.talla||variant?.size,variant?.color);
  }
  function search(raw,source="manual"){
   if(pending||busy||loading)return;
   raw=String(raw).trim();
   if(raw&&C.isRetired(items,raw)){results([]);status("Esta etiqueta fue retirada. Busca el producto actualizado.","error");return;}
   let variant=null,exact=null;
   try{variant=C.variantFromCode(raw);exact=C.knownReference(items,raw);
    if(raw&&quickMode&&source!=="manual"){const matches=items.filter(p=>C.knownReference([p],raw));if(matches.length>1)throw Error("Código ambiguo. Selecciona por SKU.");if(matches.length===1)exact=matches[0];}
    if(!exact&&raw){const L=window.EMILY_LOOKUP;if(L?.externalEligible(raw)){const matches=items.filter(x=>L.externalEligible(x.codigoQR||"")&&L.same(x.codigoQR,raw));if(matches.length>1)throw Error("Código ambiguo. Selecciona por SKU.");exact=matches[0];}}
   }catch(err){results([]);status(err.message,"error");return;}
   if(variant&&(!exact||!S.sizes(exact).includes(variant.talla||variant.size)||!S.colors(exact).includes(variant.color))){results([]);status("La variante del QR ya no existe.","error");return;}
   if(exact){
    results([exact],exact.id,variant);
    if(quickMode&&source!=="manual"){
     const s=$("posSize").value,c=$("posColor").value;
     if(!s||!c){status("Producto localizado. Selecciona talla y color y pulsa Agregar a la venta.");return;}
     if(!demo&&addProduct(exact,s,c,1,true)){$("posSearch").value="";if(source==="reader")focusScan();}
     else if(demo)status("Catálogo de demostración: no se permiten ventas reales.","error");
     return;
    }
    status("Producto localizado. Verifica la variante y agrega la cantidad.","success");return;
   }
   const term=norm(raw),rows=items.filter(p=>norm([p.id,p.nombre,p.categoria,p.codigoQR].join(" ")).includes(term));
   results(rows);status(rows.length?rows.length+" productos encontrados"+(rows.length>80?" · escribe más para reducir los resultados.":"."):"No hay coincidencias en el catálogo publicado.",rows.length?"":"error");
  }
  function render(){
   $("posCart").innerHTML=cart.map((x,i)=>'<div class="pos-line"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.id)+' · '+esc(x.size)+' / '+esc(x.color)+'</small><small>'+x.qty+' × '+money(x.unit_price)+'</small></div><div><strong>'+money(x.qty*x.unit_price)+'</strong><button type="button" class="secondary" data-pos-remove="'+i+'">Quitar</button></div></div>').join("")||'<p class="small-help">No hay artículos agregados.</p>';
   $("posTotal").textContent=money(price());cash();avail();controls();
  }
  function cash(){const isCash=$("posPayment").value==="cash";$("posCashWrap").hidden=!isCash;$("posChangeWrap").hidden=!isCash;$("posChange").textContent=money(Math.max(0,((cents($("posCash").value)||0)-cents(price()))/100));}
  async function refresh(){
   if(busy||pending||loading)return;loading=true;controls();status("Consultando el catálogo publicado…");
   try{const [state,drawer,offers]=await Promise.all([cloud.publicCatalog(),cloud.cashDashboard(0),cloud.publicPromotions()]);if(!Array.isArray(offers))throw Error("Promociones no disponibles.");rules=offers;shift=drawer?.active?.status==="open"?drawer.active.id:null;$("posShiftStatus").textContent=shift?"Caja abierta · Turno "+shift:"Caja cerrada. Abre caja para confirmar ventas.";if(!state.initialized||!Array.isArray(state.items))throw Error("Catálogo no publicado.");
    items=state.items;demo=state.demo;loading=false;search($("posSearch").value);
    if(demo)status("Catálogo de demostración: no se permiten ventas reales.","error");
    else if(hasChanges())status("Primero publica o respalda los cambios de inventario pendientes.","error");
    else if(cart.length)status("Catálogo actualizado. Verifica los artículos y precios del carrito antes de confirmar.");
   }catch(err){items=[];demo=true;shift=null;$("posShiftStatus").textContent="No se pudo comprobar la caja.";results([]);status(err.message,"error");}
   finally{loading=false;render();}
  }
  function stop(){scanGen++;clearTimeout(scanTimer);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$("posVideo").srcObject=null;$("posCameraArea").hidden=true;}
  async function camera(){
   if(busy||loading||pending)return;stop();const g=scanGen;
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error("Cámara no disponible. Usa una foto o un lector externo.");
    const media=await window.EMILY_MOBILE.camera();
    if(g!==scanGen||!dlg.open){media.getTracks().forEach(t=>t.stop());return;}
    stream=media;$("posCameraArea").hidden=false;const video=$("posVideo");await window.EMILY_MOBILE.play(video,stream);if(g!==scanGen||!dlg.open)return;const decoder=await window.STORE_CODE_READER.create();status("Acerca la etiqueta hasta que se vea nítida; mantén el teléfono quieto.");
    const read=async()=>{if(g!==scanGen)return;try{if(video.readyState>=2){const r=await decoder.detect(video);if(g!==scanGen)return;if(r.length){const raw=r[0].rawValue;stop();$("posSearch").value=raw;search(raw,"camera");return;}}}catch{stop();status("No se pudo leer con la cámara. Prueba una foto.","error");return;}scanTimer=setTimeout(read,180);};read();
   }catch(err){if(g===scanGen){stop();status(window.EMILY_MOBILE.cameraError(err),"error");}}
  }
  async function photo(file){stop();const g=scanGen;if(!file||pending||busy||loading)return;
   status("Leyendo fotografía…");
   try{const raw=await window.EMILY_MOBILE.photo(file);if(g!==scanGen||!dlg.open)return;$("posSearch").value=raw;search(raw,"photo");}
   catch(err){if(g===scanGen)status(err.message,"error");}
  }
  function showReceipt(r){
   stop();
   $("posSale").hidden=true;$("posReceipt").hidden=false;dlg.scrollTop=0;
   $("posCorrect").hidden=r.status==="returned";$("posCorrect").onclick=()=>{if(busy||pending)return;dlg.close();$("ordersSearch").value=number(r.id);$("ordersFilter").value="all";$("ordersOpen").click();};
   $("posReceiptContent").innerHTML='<div class="pos-ticket"><h2>Emily</h2><p>Comprobante interno de venta</p><strong>'+esc(number(r.id))+'</strong><p>'+esc(date(r.created_at))+' · '+(r.status==="returned"?"DEVUELTO":"Venta en local")+'</p>'+r.lines.map(x=>'<div class="pos-ticket-line"><span>'+esc(x.name)+'<small>'+esc(x.size)+' / '+esc(x.color)+' · '+x.qty+' × '+money(x.unit_price)+'</small></span><strong>'+money(x.qty*x.unit_price)+'</strong></div>').join("")+'<div class="pos-total"><span>Total</span><strong>'+money(r.total)+'</strong></div><p>Pago: '+esc(methods[r.payment]||r.payment)+'</p>'+(r.payment==="cash"?'<p>Recibido: '+money(r.tendered)+' · Cambio: '+money(r.change)+'</p>':"")+'<p class="small-help">No es factura ni comprobante tributario. No acredita un cobro electrónico.</p></div>';
  }
  function savePending(body){sessionStorage.setItem(key,JSON.stringify(body));pending=body;}
  function forget(){pending=null;try{sessionStorage.removeItem(key);}catch{}}
  function restore(){try{const r=JSON.parse(sessionStorage.getItem(key)||"null");if(r&&r.p_request&&Array.isArray(r.p_lines)&&methods[r.p_payment]){pending=r;cart=r.p_lines;$("posPayment").value=r.p_payment;$("posCash").value=r.p_tendered??"";status("Hay una venta sin respuesta definitiva. Reintenta la misma operación para evitar duplicados.","error");}}catch{status("No se pudo leer la recuperación local.","error");}}
  async function confirm(){
   if(busy||loading)return;if(hasChanges()){status("Publica o respalda los cambios pendientes primero.","error");return;}
   let body=pending;
   if(!body){
    if(demo||!shift||!cart.length)return;
    if(cart.some(x=>{const p=items.find(p=>p.id===x.id);return !p||promo(p).price!==x.unit_price;})){status("El precio o promoción cambió. Retira las líneas afectadas y agrégalas nuevamente.","error");return;}
    const method=$("posPayment").value,raw=$("posCash").value,received=method==="cash"?decimal(raw):null;
    if(method==="cash"&&(!raw||!Number.isFinite(received)||received<price()||Math.abs(received*100-cents(received))>0.00001)){status("Ingresa el efectivo recibido, suficiente para cubrir el total.","error");return;}
    busy=true;controls();const accepted=await window.EMILY_MOBILE.confirm("¿Registrar venta real por "+money(price())+"? Se descontarán las unidades del catálogo publicado. Confirma solo si el cobro y la entrega ya están acordados.");busy=false;controls();if(!accepted)return;
    body={p_request:crypto.randomUUID(),p_lines:cart.map(x=>({...x})),p_payment:method,p_tendered:received,p_shift:shift};
    try{savePending(body);}catch{status("No se pudo guardar la referencia de recuperación. Habilita el almacenamiento de sesión e intenta de nuevo.","error");return;}
   }
   stop();busy=true;controls();status("Registrando la venta…");
   try{
    const r=await cloud.posRegister(body);
    if(!r||!r.id||!Array.isArray(r.lines)||!["delivered","returned"].includes(r.status))throw Error("Respuesta no confirmada.");
    forget();cart=[];$("posCash").value="";showReceipt(r);
    try{await refreshInventory();status(r.status==="returned"?"Esta venta ya fue devuelta. No se duplicó.":"Venta registrada. Stock actualizado.","success");}
    catch{status("Venta registrada. Recarga la administración antes de modificar el inventario; no repitas la venta.","error");}
    loadHistory();
   }catch(err){if(err.posRejected){forget();if(/caja/i.test(err.message)){shift=null;$("posShiftStatus").textContent="Actualiza el catálogo y verifica la caja.";}status(err.message+" No se registró una nueva venta. Actualiza el catálogo antes de corregirla.","error");}else status(err.message+" Reintenta la misma venta; no crees otra hasta comprobarla.","error");}
   finally{busy=false;render();}
  }
  async function loadHistory(){
   const g=++historyGen;try{const r=await cloud.posHistory(offset);if(g!==historyGen)return;if(!Array.isArray(r.rows)||!r.stats)throw Error("Historial no disponible.");history=r.rows;totalRows=Number(r.total)||0;
    $("posStats").innerHTML=[["Ventas hoy",r.stats.count],["Importe hoy",money(r.stats.total)],["Efectivo",money(r.stats.cash)],["Transferencias",money(r.stats.transfer)],["Tarjeta",money(r.stats.card)],["Otros",money(r.stats.other)]].map(([a,b])=>'<div><small>'+esc(a)+'</small><strong>'+esc(b)+'</strong></div>').join("");
    $("posHistory").innerHTML=history.map((r,i)=>'<div class="pos-line"><div><strong>'+number(r.id)+' · '+money(r.total)+'</strong><small>'+esc(date(r.created_at))+' · '+esc(methods[r.payment])+(r.status==="returned"?" · Devuelta":"")+'</small></div><button type="button" class="secondary" data-pos-receipt="'+i+'">Ver</button></div>').join("")||'<p class="small-help">Aún no hay ventas en local.</p>';
    $("posPage").textContent=totalRows?(offset+1)+"–"+Math.min(offset+20,totalRows)+" de "+totalRows:"0 ventas";$("posPrev").disabled=offset===0;$("posNext").disabled=offset+20>=totalRows;
   }catch(e){if(g===historyGen){$("posHistory").textContent=e.message;$("posStats").textContent="";}}
  }
  $("posOpen").onclick=()=>{if(dlg.open)return;dlg.showModal();$("posSale").hidden=false;$("posReceipt").hidden=true;restore();render();if(!pending)refresh();offset=0;loadHistory();};
  $("posGoCash").onclick=()=>{if(!busy&&!pending){dlg.close();$("cashOpen").click();}};
  $("posClose").onclick=()=>{if(!busy)dlg.close();};dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});dlg.addEventListener("close",stop);
  $("posSearchForm").onsubmit=e=>{e.preventDefault();search($("posSearch").value,"reader");};window.EMILY_MOBILE.connectPaste($("posSearch"),raw=>search(raw,"reader"));$("posRefresh").onclick=refresh;
  $("posProduct").onchange=()=>variants();$("posSize").onchange=avail;$("posColor").onchange=avail;$("posCamera").onclick=camera;$("posStop").onclick=stop;for(const [button,input] of [["posPhotoButton","posPhoto"],["posCaptureButton","posCapture"]]){$(button).onclick=()=>$(input).click();$(input).onchange=e=>{photo(e.target.files[0]);e.target.value="";};}document.addEventListener("visibilitychange",()=>{if(document.hidden&&stream)stop();});
  function addProduct(p,s,c,q,rapid=false){
   if(pending||busy||loading)return false;
   if(!p||!s||!c||!Number.isInteger(q)||q<1||q>S.remaining(p,cart,s,c)){status("Selecciona una combinación y cantidad disponible.","error");return false;}
   const existing=cart.find(x=>x.id===p.id&&x.size===s&&x.color===c);
   if(existing&&(existing.name!==p.nombre||existing.unit_price!==promo(p).price)){status("El artículo cambió. Quita la línea y agrégala otra vez.","error");return false;}
   if(existing&&existing.qty+q>99||!existing&&cart.length>=100){status("Máximo 99 unidades por línea y 100 líneas.","error");return false;}
   if(existing)existing.qty+=q;else cart.push({id:p.id,name:p.nombre,size:s,color:c,qty:q,unit_price:promo(p).price});
   $("posQty").value=1;render();status(rapid?p.nombre+" · +1 unidad · Total "+money(price())+". Escanea otro artículo.":"Artículo agregado. No se descontaron existencias aún.","success");return true;
  }
  $("posAdd").onsubmit=e=>{e.preventDefault();if(addProduct(selected(),$("posSize").value,$("posColor").value,Number($("posQty").value))&&quickMode){$("posSearch").value="";focusScan();}};
  $("posCart").onclick=e=>{const b=e.target.closest("[data-pos-remove]");if(!b||pending||busy)return;cart.splice(Number(b.dataset.posRemove),1);render();};
  $("posClear").onclick=()=>{if(pending||busy)return;cart=[];$("posCash").value="";render();status("Venta vacía. No se modificaron existencias.");};
  $("posPayment").onchange=cash;$("posCash").oninput=cash;$("posConfirm").onclick=confirm;
  $("posHistoryReload").onclick=()=>{offset=0;loadHistory();};$("posPrev").onclick=()=>{offset=Math.max(0,offset-20);loadHistory();};$("posNext").onclick=()=>{if(offset+20<totalRows){offset+=20;loadHistory();}};
  $("posHistory").onclick=e=>{const b=e.target.closest("[data-pos-receipt]");if(!b||busy||pending)return;const r=history[Number(b.dataset.posReceipt)];if(r)showReceipt(r);};
  $("posPrint").onclick=()=>window.print();$("posNew").onclick=()=>{$("posReceipt").hidden=true;$("posSale").hidden=false;refresh();};
 }
 return {init};
})();
