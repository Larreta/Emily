"use strict";
window.STORE_MANAGEMENT=(()=>{
 const $=x=>document.getElementById(x);
 const esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
 const money=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(v)||0);
 const date=v=>new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(v));
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const metrics=items=>items.map(([label,value])=>'<div><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>').join("");
 const movementNames={entry:"Entrada / ajuste positivo",adjustment_out:"Salida / ajuste negativo",sale:"Venta confirmada",return:"Devolución completa",purchase:"Recepción de compra",purchase_void:"Anulación de recepción"};
 function init(cloud){
  const dialog=$("managementDialog"),list=$("managementRows");
  if(!dialog||!cloud||dialog.dataset.ready)return;dialog.dataset.ready="1";
  let tab="cost",offset=0,total=0,seq=0,busy=false,reportKey=null;
  const size=()=>tab==="cost"?30:50;
  const status=(msg,type="")=>{ $("managementStatus").textContent=msg;$("managementStatus").className="status "+type; };
  const filters=()=>({search:$("managementSearch").value.trim(),from:$("managementFrom").value,to:$("managementTo").value});
  function period(){const now=today(),v=$("managementPeriod").value;if(v!=="custom"){$("managementFrom").value=v==="today"?now:v==="month"?now.slice(0,7)+"-01":now.slice(0,4)+"-01";$("managementTo").value=now;}}
  function controls(){
   $("managementPrev").disabled=busy||offset===0;$("managementNext").disabled=busy||offset+size()>=total;
   $("managementExport").disabled=busy||!reportKey;
   $("managementClose").disabled=busy;
  }
  function switchTab(t){
   if(busy)return;tab=t;offset=0;total=0;reportKey=null;
   dialog.querySelectorAll("[data-management-tab]").forEach(b=>{b.className=b.dataset.managementTab===tab?"primary":"secondary";b.setAttribute("aria-pressed",String(b.dataset.managementTab===tab));});
   $("managementSearchWrap").hidden=tab==="report";$("managementDates").hidden=tab==="cost";$("managementExport").hidden=tab!=="report";
   load();
  }
  async function load(){
   if(busy)return;const g=++seq, t=tab,f=filters();
   reportKey=null;status("Cargando…");controls();list.textContent="";$("managementMetrics").textContent="";$("managementNote").textContent="";
   try{
    if(t!=="cost"&&(!f.from||!f.to||f.from>f.to))throw Error("Selecciona un período válido.");
    const data=await (t==="cost"?cloud.managementCosts(f.search,offset):t==="movements"?cloud.managementMovements(f.search,offset,f.from,f.to):cloud.managementReport(f.from,f.to,offset));
    if(g!==seq||t!==tab)return;
    total=Number(data.total)||0;
    if(t==="cost"){
     $("managementMetrics").innerHTML=metrics([["Inventario al costo conocido",money(data.inventory_value)],["Unidades sin costo",data.unknown_units]]);
     $("managementNote").textContent=data.demo?"Catálogo de demostración: edición de costos deshabilitada.":"Costo por unidad de cada SKU (todas las variantes). Vacío = desconocido. Cambiar el costo no modifica ventas anteriores.";
     list.innerHTML=data.products.map(p=>'<article class="management-row"><h3>'+esc(p.name)+'</h3><small>'+esc(p.sku)+' · '+esc(p.stock)+' unidades · Precio '+money(p.price)+'</small><p>Margen bruto unitario: <strong>'+(p.cost==null?'Sin costo':money(Number(p.price)-Number(p.cost)))+'</strong></p><form class="management-cost-edit" data-sku="'+esc(p.sku)+'"><label>Costo unitario (USD)<input class="management-cost-input" type="number" inputmode="decimal" min="0" max="999999999.99" step="0.01" value="'+esc(p.cost??"")+'" '+(data.demo?'disabled':'')+'></label><button class="secondary" '+(data.demo?'disabled':'')+' type="submit">Guardar costo</button></form></article>').join("");
    }else if(t==="movements"){
     $("managementNote").textContent="Historial desde la activación. Los ajustes manuales no se clasifican como ventas; los pedidos confirmados y devueltos sí.";
     list.innerHTML=data.movements.map(m=>{const delta=Number(m.after_stock)-Number(m.before_stock);return '<article class="management-row"><h3>'+esc(m.name)+'</h3><small>'+esc(m.sku)+(m.size?' · '+esc(m.size)+' / '+esc(m.color):' · Stock compartido')+' · '+esc(date(m.created_at))+'</small><div class="management-values"><strong>'+esc(movementNames[m.kind]||m.kind)+'</strong><strong class="management-delta-'+(delta>=0?'positive':'negative')+'">'+(delta>0?'+':'')+delta+' u.</strong><span>'+esc(m.before_stock)+' → '+esc(m.after_stock)+'</span></div>'+(m.order_id?'<small>PED-'+esc(String(m.order_id).padStart(6,"0"))+'</small>':'')+(m.purchase_id?'<small>COMP-'+esc(String(m.purchase_id).padStart(6,"0"))+'</small>':"")+'</article>';}).join("");
    }else{
     const a=data.stats;
     $("managementMetrics").innerHTML=metrics([["Ventas vigentes",money(a.sales)],["Pedidos confirmados",a.orders],["Unidades vendidas",a.units],["Costo conocido",money(a.known_cost)],["Ganancia bruta conocida",money(a.known_profit)],["Unidades sin costo",a.unknown_units]]);
     $("managementNote").textContent="Por fecha de confirmación (Ecuador). Excluye pedidos de prueba y devueltos. Ganancia bruta solo de artículos con costo registrado al confirmar; "+money(a.unknown_sales)+" de ventas sin costo conocido. No incluye gastos, impuestos ni envíos.";
     list.innerHTML=data.products.map(p=>'<article class="management-row"><h3>'+esc(p.name)+'</h3><small>'+esc(p.sku)+'</small><div class="management-values"><strong>'+esc(p.units)+' vendidas</strong><span>Ventas '+money(p.sales)+'</span><span>Margen conocido '+money(p.known_profit)+'</span></div>'+(Number(p.unknown_units)?'<small>'+esc(p.unknown_units)+' unidades sin costo registrado</small>':'')+'</article>').join("");
     reportKey={...f,total};
    }
    if(!list.innerHTML)list.innerHTML='<p class="empty">No hay registros en esta consulta.</p>';
    $("managementPage").textContent=total?(offset+1)+"–"+Math.min(offset+size(),total)+" de "+total:"0 registros";
    status("Datos actualizados.");
   }catch(e){if(g===seq){total=0;$("managementPage").textContent="";status(e.message,"error");}}
   finally{if(g===seq)controls();}
  }
  const setBusy=b=>{busy=b;dialog.querySelectorAll("button,input,select").forEach(el=>{if(b){el.dataset.wasDisabled=String(el.disabled);el.disabled=true;}else if("wasDisabled" in el.dataset){el.disabled=el.dataset.wasDisabled==="true";delete el.dataset.wasDisabled;}});controls();};
  const csvCell=v=>{let s=String(v??"");if(typeof v==="string"&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  $("managementOpen").addEventListener("click",()=>{if(!dialog.open)dialog.showModal();period();switchTab("cost");});
  $("managementClose").addEventListener("click",()=>{if(!busy){++seq;dialog.close();}});
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();else ++seq;});
  dialog.querySelectorAll("[data-management-tab]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.managementTab)));
  $("managementPeriod").addEventListener("change",()=>{period();offset=0;load();});
  for(const id of ["managementFrom","managementTo"])$(id).addEventListener("change",()=>{$("managementPeriod").value="custom";reportKey=null;controls();});
  $("managementForm").addEventListener("submit",e=>{e.preventDefault();offset=0;load();});
  $("managementPrev").addEventListener("click",()=>{if(!busy&&offset>0){offset-=size();load();}});
  $("managementNext").addEventListener("click",()=>{if(!busy&&offset+size()<total){offset+=size();load();}});
  list.addEventListener("submit",async e=>{
   const form=e.target.closest(".management-cost-edit");if(!form)return;e.preventDefault();if(busy)return;
   const inp=form.querySelector("input"),raw=inp.value,cost=raw===""?null:Number(raw);
   if(!inp.checkValidity()||cost!==null&&!Number.isFinite(cost)){status("Escribe un costo válido.","error");return;}
   setBusy(true);
   try{await cloud.managementSetCost(form.dataset.sku,cost);setBusy(false);await load();status("Costo privado guardado.","success");}
   catch(e){setBusy(false);status(e.message,"error");}
  });
  $("managementExport").addEventListener("click",async()=>{
   if(!reportKey||busy)return;
   const f=reportKey;setBusy(true);status("Preparando reporte…");
   try{
    const lines=[["SKU","Producto","Unidades","Ventas USD","Costo conocido USD","Ganancia bruta conocida USD","Unidades sin costo"]];
    let first=null;
    for(let pos=0;;pos+=50){
     const d=await cloud.managementReport(f.from,f.to,pos);
     const signature=JSON.stringify(d.stats);
     if(first===null)first=signature;else if(signature!==first)throw Error("Los datos cambiaron durante la exportación. Actualiza y vuelve a intentar.");
     for(const p of d.products)lines.push([p.sku,p.name,p.units,p.sales,p.known_cost,p.known_profit,p.unknown_units]);
     if(pos+50>=Number(d.total))break;
    }
    const data="\ufeff"+lines.map(r=>r.map(csvCell).join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Emily-reporte-"+f.from+"-"+f.to+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status("Reporte descargado.","success");
   }catch(e){status(e.message,"error");}finally{setBusy(false);}
  });
  period();controls();
 }
 return {init};
})();
