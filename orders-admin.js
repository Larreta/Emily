"use strict";
window.STORE_ORDERS_ADMIN=(()=>{
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
 const money=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(v)||0);
 const number=id=>"PED-"+String(id).padStart(6,"0");
 const date=v=>{try{return new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(v));}catch{return "";}};
 const labels={pending:"Pendiente",confirmed:"Confirmado",shipped:"Enviado",delivered:"Entregado",cancelled:"Cancelado",returned:"Devuelto"};
 function init({cloud,hasChanges,refreshInventory}){
  const dialog=$("ordersDialog"), list=$("ordersList");
  if(!dialog||!cloud||dialog.dataset.ready)return;
  dialog.dataset.ready="true";
  let offset=0,total=0,generation=0,busy=false,rows=[];
  const status=(s,kind="")=>{$("ordersStatus").textContent=s;$("ordersStatus").className="status "+kind;};
  function orderTags(o){
   const c=o.customer||{},q=c.shipping_quote,paid=Boolean(c.payphone?.paid_at);
   if(c.channel==="pos")return '<div class="order-context"><span>Mostrador</span></div>';
   const dest=window.EMILY_SHIPPING?.destination(c.city||"");
   const international=dest&&dest.country!=="EC";
   const card=/^Preferencia de pago: tarjeta Payphone\./i.test(c.notes||"");
   const fresh=q?.currency==="USD"&&Number.isFinite(new Date(q.expires_at).getTime())&&new Date(q.expires_at)>new Date();
   const delivery=c.delivery==="Retiro a coordinar"?"Retiro":c.delivery==="Envío a domicilio"?(fresh?(international&&q.export_approved?"Exportación aprobada":"Envío cotizado"):q?"Cotización vencida":"Envío por cotizar"):"Entrega por confirmar";
   return '<div class="order-context"><span>'+esc(international?"Internacional":"Nacional")+'</span><span class="'+(paid?"order-tag-paid":"")+'">'+esc(paid?"Tarjeta pagada":card?"Tarjeta solicitada":"Por correo")+'</span><span>'+esc(delivery)+'</span></div>';
  }
  const buttons=(o)=>{
   const paid=Boolean(o.customer?.payphone?.paid_at);
   const button=(a,t,kind="secondary")=>'<button type="button" class="'+kind+'" data-order-action="'+a+'" data-order-id="'+esc(o.id)+'">'+t+'</button>';
   if(o.status==="pending")return (!o.demo&&o.lines.length&&o.customer?.delivery==="Envío a domicilio"&&cloud.accessRole?.()==="admin"&&window.EMILY_SHIPPING_ADMIN?button("shipping",o.customer?.shipping_quote?"Ver / actualizar envío":"Cotizar envío"):"")+(o.demo||!o.lines.length?"":button("confirm","Confirmar venta","primary"))+button("cancel",o.lines.length?"Cancelar solicitud":"Cerrar consulta");
   if(o.status==="confirmed")return (paid?"":button("return","Devolución o cambio"))+ (o.customer.delivery==="Envío a domicilio"?button("ship","Marcar enviado"):"")+button("deliver","Marcar entregado");
   if(o.status==="shipped")return button("deliver","Marcar entregado")+(paid?"":button("return","Devolución o cambio"));
   if(o.status==="delivered")return paid?"":button("return","Devolución o cambio");
   return "";
  };
  function render(orders){
   const expanded=new Set([...list.querySelectorAll("details[open]")].map(x=>x.dataset.id));
   rows=orders;
   list.innerHTML=orders.map(o=>{
    const c=o.customer||{};
    const articles=o.lines.map(x=>'<li><div><strong>'+esc(x.name)+'</strong><span>'+esc(x.id)+' · '+esc(x.size)+' / '+esc(x.color)+'</span>'+(x.promotion_name?'<small>'+esc(x.promotion_name)+' · Antes '+money(x.base_price)+'</small>':'')+'</div><div>'+esc(x.qty)+' × '+money(x.unit_price)+'<strong>'+money(Number(x.unit_price)*Number(x.qty))+'</strong></div></li>').join("");
    const description=o.demo?"Prueba de demostración · no permite confirmar ventas.":!o.lines.length?"Consulta sin artículos: responde al cliente y cierra la consulta.":o.status==="pending"?"Aún no reserva unidades. Confirma solo después de acordar la venta con el cliente.":o.status==="cancelled"?"Solicitud cancelada sin descontar existencias." :o.status==="returned"?"Devolución completa registrada.":"Existencias descontadas al confirmar.";
    const payment=c.payphone?.paid_at?'<div class="return-summary"><strong>Pago Payphone aprobado · '+money(c.payphone.amount)+'</strong><p>Productos: '+money(o.total)+' · Envío: '+money(c.payphone.shipping)+'</p><p>Consulta Payphone para gestionar un reembolso; no registres una devolución sin verificarlo.</p></div>':"";
    const rec=o.return_record?.details;
    const returnInfo=rec?'<div class="return-summary"><strong>'+ (rec.kind==="exchange"?"Cambio":"Devolución")+'</strong><p>Motivo: '+esc(rec.reason)+'</p><p>Unidades repuestas: '+esc(rec.restocked)+' de '+esc(rec.units)+' · No repuestas: '+esc(Number(rec.units)-Number(rec.restocked))+'</p><p>'+esc(date(o.return_record.created_at))+'</p></div>':o.status==="returned"?'<p class="small-help">Devolución anterior, sin detalle de reposición.</p>':"";
    return '<details class="order-card" data-id="'+esc(o.id)+'" '+(expanded.has(String(o.id))?"open":"")+'><summary><div><strong>'+number(o.id)+'</strong><span>'+esc(c.name)+' · '+esc(date(o.created_at))+'</span>'+orderTags(o)+'</div><div class="order-card-right"><strong>'+money(o.total)+'</strong><span class="order-pill order-'+esc(o.status)+'">'+esc(labels[o.status])+(o.demo?' · Prueba':'')+'</span></div></summary><div class="order-detail"><dl class="order-contact"><div><dt>Teléfono</dt><dd>'+esc(c.phone)+'</dd></div><div><dt>Correo</dt><dd><a href="mailto:'+esc(encodeURIComponent(c.email||"").replace(/%40/g,"@"))+'">'+esc(c.email)+'</a></dd></div><div><dt>Ciudad</dt><dd>'+esc(c.city)+'</dd></div><div><dt>Entrega</dt><dd>'+esc(c.delivery)+'</dd></div>'+(c.address?'<div class="order-wide"><dt>Dirección</dt><dd>'+esc(c.address)+'</dd></div>':"")+(c.quote_ref?'<div class="order-wide"><dt>Origen</dt><dd>Cotización '+esc(c.quote_ref)+'</dd></div>':"")+(c.notes?'<div class="order-wide"><dt>Observaciones</dt><dd>'+esc(c.notes)+'</dd></div>':"")+'</dl><ul class="order-lines">'+articles+'</ul><p class="small-help">'+esc(description)+'</p>'+payment+returnInfo+'<div class="order-buttons">'+buttons(o)+'</div></div></details>';
   }).join("")||'<p class="empty">No hay pedidos en este filtro.</p>';
  }
  async function load({keepStatus=false}={}){
   const g=++generation;
   if(!keepStatus)status("Cargando pedidos…");
   $("ordersReload").disabled=true;
   try{
    const data=await cloud.listOrders($("ordersFilter").value,offset,$("ordersSearch").value.trim());
    if(g!==generation)return;
    if(!data||!Array.isArray(data.orders)||!data.stats)throw Error("No se pudo leer el panel de pedidos.");
    total=Number(data.total)||0;render(data.orders);
    $("ordersPending").textContent=data.stats.pending;
    $("ordersTodayCount").textContent=data.stats.today_count;
    $("ordersTodaySales").textContent=money(data.stats.today_sales);
    $("ordersDemo").textContent=data.stats.demo_pending;
    $("ordersPage").textContent=total?(offset+1)+"–"+Math.min(offset+30,total)+" de "+total+" pedidos":"0 pedidos";
    $("ordersPrev").disabled=offset===0;$("ordersNext").disabled=offset+30>=total;
    if(!keepStatus)status("Pedidos actualizados.");
    if(cloud.accessRole?.()==="admin"){const el=$("orderEmailSummary");el.hidden=false;el.textContent="Consultando avisos de correo…";cloud.orderEmailSummary().then(r=>{if(g!==generation)return;el.textContent=r&&Number.isFinite(r.pending)?"Avisos por correo: "+r.sent+" aceptados por el servidor · "+r.pending+" pendientes · "+r.failed+" con error. Los pedidos quedan registrados aunque un aviso falle.":"El estado de avisos por correo aún no está disponible.";}).catch(()=>{if(g===generation)el.textContent="El estado de avisos por correo aún no está disponible. Los pedidos están registrados en Emily.";});}
   }catch(err){if(g===generation){list.textContent="";status(err.message,"error");}}
   finally{if(g===generation)$("ordersReload").disabled=false;}
  }
  $("ordersOpen").addEventListener("click",()=>{$("ordersHub").hidden=cloud.accessRole?.()!=="admin";if(!dialog.open)dialog.showModal();offset=0;load();});
  for(const [shortcut,button] of [["ordersShippingShortcut","shippingOpen"],["ordersPaymentShortcut","paymentTestOpen"]]){
   $(shortcut).addEventListener("click",()=>{if(busy||cloud.accessRole?.()!=="admin")return;dialog.close();$(button).click();});
  }
  $("ordersClose").addEventListener("click",()=>{if(!busy)dialog.close();});
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  $("ordersReload").addEventListener("click",()=>load());
  document.addEventListener("emily:shipping-quoted",e=>{const row=rows.find(x=>String(x.id)===String(e.detail?.id));if(row&&e.detail?.quote){row.customer={...row.customer,shipping_quote:e.detail.quote};render(rows);}});
  $("ordersFilter").addEventListener("change",()=>{offset=0;load();});
  $("ordersSearchForm").addEventListener("submit",e=>{e.preventDefault();offset=0;load();});
  $("ordersPrev").addEventListener("click",()=>{if(offset>0){offset=Math.max(0,offset-30);load();}});
  $("ordersNext").addEventListener("click",()=>{if(offset+30<total){offset+=30;load();}});
  const ret=$("returnDialog");
  let returnTarget=null,returnBusy=false;
  const retStatus=(s,bad=false)=>{$("returnStatus").textContent=s;$("returnStatus").className="status "+(bad?"error":"");};
  function returnTotals(){
   const inputs=[...$("returnLines").querySelectorAll("input")];
   if(inputs.some(el=>el.value===""||!el.validity.valid)){$("returnUnits").textContent="Completa la cantidad de cada artículo.";return;}
   const n=inputs.reduce((a,x)=>a+Number(x.value),0),all=returnTarget.lines.reduce((a,x)=>a+Number(x.qty),0);
   $("returnUnits").textContent=n+(n===1?" unidad vuelve":" unidades vuelven")+" al stock · "+(all-n)+" no se reponen.";
  }
  function openReturn(o){
   returnTarget=o;$("returnForm").reset();$("returnSubmit").textContent="Registrar devolución completa";retStatus("");
   $("returnReference").textContent=number(o.id)+" · Importe completo: "+money(o.total);
   const methods={cash:"efectivo",card:"tarjeta",transfer:"transferencia",other:"otro método"};
   $("returnPayment").textContent=o.customer?.channel==="pos"?"Caja: registra "+money(o.total)+" en "+(methods[o.customer.payment]||"el método original")+". Requiere caja abierta y, si es efectivo, saldo suficiente.":"La venta quedará devuelta por el importe completo de "+money(o.total)+". Acuerda el reembolso con el cliente.";
   $("returnLines").innerHTML=o.lines.map((x,i)=>'<label class="return-line"><span><strong>'+esc(x.name)+'</strong><small>'+esc(x.id)+' · '+esc(x.size)+' / '+esc(x.color)+' · Vendidas: '+esc(x.qty)+'</small></span><input type="number" min="0" max="'+esc(x.qty)+'" step="1" required inputmode="numeric" aria-label="Unidades a reponer de '+esc(x.name)+'" data-index="'+i+'" placeholder="0–'+esc(x.qty)+'"></label>').join("");
   $("returnAckText").textContent=o.customer?.channel==="pos"?"Confirmo que devolví el importe completo por el método original y que las cantidades a reponer son correctas.":"Confirmo que la devolución del importe completo se acordó con el cliente y que las cantidades a reponer son correctas.";
   $("returnExchangeHelp").hidden=true;returnTotals();ret.showModal();
  }
  $("returnLines").addEventListener("input",returnTotals);
  $("returnKind").onchange=()=>{$("returnExchangeHelp").hidden=$("returnKind").value!=="exchange";$("returnSubmit").textContent=$("returnKind").value==="exchange"?"Registrar devolución por cambio":"Registrar devolución completa";};
  function closeReturn(){if(!returnBusy)ret.close();}
  $("returnClose").onclick=closeReturn;$("returnCancel").onclick=closeReturn;ret.addEventListener("cancel",e=>{if(returnBusy)e.preventDefault();});
  $("returnForm").onsubmit=async e=>{
   e.preventDefault();if(returnBusy||busy||!returnTarget)return;
   if(hasChanges()){retStatus("Primero publica o respalda tus cambios de inventario.",true);return;}
   const o=returnTarget,kind=$("returnKind").value,reason=$("returnReason").value.trim(),quantities=[...$("returnLines").querySelectorAll("input")].map(x=>Number(x.value));
   if(reason.length<3||!$("returnForm").reportValidity())return retStatus("Revisa el motivo y las cantidades.",true);
   returnBusy=busy=true;const controls=[...ret.querySelectorAll("input,select,textarea,button")];controls.forEach(x=>x.disabled=true);retStatus("Registrando devolución…");
   try{
    const r=await cloud.returnOrder(o.id,kind,reason,quantities);if(r?.status!=="returned"||!r.details)throw Error("Respuesta no verificada. Actualiza antes de repetir.");
    ret.close();
    try{await refreshInventory();status("Devolución registrada: "+number(o.id)+". "+r.details.restocked+" unidades repuestas."+ (kind==="exchange"?" Registra ahora la nueva venta del reemplazo.":""),"success");}
    catch{status("Devolución registrada. Recarga el inventario antes de editarlo.","error");}
    await load({keepStatus:true});
   }catch(err){retStatus(err.message+" Si ya se guardó, actualiza la lista.",true);}
   finally{returnBusy=busy=false;controls.forEach(x=>x.disabled=false);}
  };
  list.addEventListener("click",async e=>{
   const btn=e.target.closest("[data-order-action]");
   if(!btn||busy)return;
   const o=rows.find(x=>String(x.id)===btn.dataset.orderId),action=btn.dataset.orderAction;
   if(!o)return;
   if(["confirm","return"].includes(action)&&hasChanges()){status("Primero publica o respalda los cambios pendientes del inventario. No se modificó el pedido.","error");return;}
   if(action==="return"){openReturn(o);return;}
   if(action==="shipping"){window.EMILY_SHIPPING_ADMIN?.open(o);return;}
   const prompt={confirm:"¿Confirmar la venta "+number(o.id)+" por "+money(o.total)+"? Se descontarán las unidades del inventario publicado. Confirma solo una venta acordada y NO vuelvas a usar Venta − para este pedido.",cancel:"¿Cancelar esta solicitud sin descontar existencias?",ship:"¿Marcar el pedido como enviado?",deliver:"¿Marcar el pedido como entregado?"}[action];
   if(!prompt)return;busy=true;const accepted=await window.EMILY_MOBILE.confirm(prompt);if(!accepted){busy=false;return;}
   const controls=[...dialog.querySelectorAll("button,input,select")].map(el=>[el,el.disabled]);controls.forEach(([el])=>el.disabled=true);
   status("Guardando operación…");
   try{
    const result=await cloud.changeOrder(o.id,action);
    if(!result||result.status!==({confirm:"confirmed",return:"returned",cancel:"cancelled",ship:"shipped",deliver:"delivered"})[action])throw Error("No se pudo verificar la operación. Actualiza la lista antes de repetirla.");
    if(["confirm","return"].includes(action)){
     try{await refreshInventory();status((action==="return"?"Devolución registrada y stock repuesto. ":"Venta confirmada y stock actualizado. ")+number(o.id),"success");}
     catch{status("Operación registrada. Recarga el panel antes de editar existencias; no la repitas.","error");}
    }else status("Pedido actualizado: "+labels[result.status]+".","success");
   }catch(err){status(err.message+" Actualiza la lista antes de repetir una operación.","error");}
   finally{
    busy=false;controls.forEach(([el,wasDisabled])=>el.disabled=wasDisabled);
    await load({keepStatus:true});
   }
  });
 }
 return {init};
})();