"use strict";
window.STORE_ANALYTICS=(()=>{
 const $=id=>document.getElementById(id),num=v=>Number(v)||0,esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),money=v=>num(v).toLocaleString("en-US",{style:"currency",currency:"USD"}),count=v=>num(v).toLocaleString("es-EC");
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const shift=(d,days)=>{let x=new Date(d+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10);};
 const short=d=>String(d).slice(8,10)+"/"+String(d).slice(5,7),date=d=>short(d)+"/"+String(d).slice(0,4);
 const range=(a,b)=>a===b?date(a):date(a)+" – "+date(b);
 const metrics=s=>[["Ventas confirmadas",money(s.sales)],["Pedidos confirmados",count(s.orders)],["Unidades vendidas",count(s.units)],["Ticket promedio",money(s.ticket)],["Costo de ventas conocido",money(s.known_cost)],["Margen conocido",money(s.known_profit)],["Gastos operativos",money(s.expenses)],["Resultado operativo parcial",money(s.known_result)],["Inversión en mercadería",money(s.purchases)],["Ventas sin costo registrado",money(s.unknown_sales)]];
 const empty=t=>'<p class="analytics-empty">'+esc(t)+'</p>';
 const pct=(v,max)=>Math.max(0,Math.min(100,num(v)/Math.max(max,0.00001)*100));
 const safeCSV=v=>{let text=String(v??"");if(typeof v!=="number"&&/^[\s]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
 function csv(d){
  let rows=[["Emily · Estadísticas comerciales"],["Desde",d.from,"Hasta",d.to,"Agrupación",d.group],["Indicador","Valor USD o unidades"],...Object.entries(d.stats),[],["Período desde","Período hasta","Pedidos","Unidades","Ventas USD","Costo conocido USD","Margen conocido USD","Unidades sin costo","Ventas sin costo USD","Gastos USD","Resultado parcial USD","Compras USD"]];
  for(const s of d.series)rows.push([s.period_from,s.period_to,s.orders,s.units,s.sales,s.known_cost,s.known_profit,s.unknown_units,s.unknown_sales,s.expenses,s.known_result,s.purchases]);
  rows.push([],["Productos más vendidos (máx. 20 de "+d.product_count+")"],["SKU","Nombre","Categoría actual","Unidades","Ventas USD","Costo conocido USD","Margen conocido USD","Unidades sin costo"]);
  for(const p of d.top_products)rows.push([p.sku,p.name,p.category,p.units,p.sales,p.known_cost,p.known_profit,p.unknown_units]);
  rows.push([],["Categorías actuales (máx. 20 de "+d.category_count+")"],["Categoría","Unidades","Ventas USD","Costo conocido USD","Margen conocido USD","Unidades sin costo"]);
  for(const c of d.categories)rows.push([c.category,c.units,c.sales,c.known_cost,c.known_profit,c.unknown_units]);
  rows.push([],["Menor salida con stock actual (máx. 20 de "+d.slow_count+")"],["SKU","Nombre","Categoría actual","Unidades vendidas","Stock publicado"]);
  for(const p of d.slow_products)rows.push([p.sku,p.name,p.category,p.units,p.stock]);
  rows.push([],["Las compras no se restan dos veces; resultado parcial, sin impuestos ni pagos externos."],["Categorías según catálogo actual; nombres cambiados o productos retirados quedan sin categoría actual."],["No incluye pedidos pendientes, anulados ni de prueba. No mide rotación contable."],["Catálogo de demostración",d.demo?"Sí":"No"]);
  return "\uFEFF"+rows.map(r=>r.map(safeCSV).join(";")).join("\r\n");
 }
 function init(cloud,hasChanges){
  const dlg=$("analyticsDialog");if(!dlg||!cloud||dlg.dataset.ready)return;dlg.dataset.ready="1";
  const output=$("analyticsResults"),from=$("analyticsFrom"),to=$("analyticsTo"),group=$("analyticsGroup");let seq=0,loaded=null,loading=false;
  const status=(s,t="")=>{$("analyticsStatus").textContent=s;$("analyticsStatus").className="status "+t;};
  function invalidate(){seq++;loading=false;loaded=null;output.hidden=true;$("analyticsExport").disabled=true;status("Actualiza para consultar el período seleccionado.");}
  function preset(mode){
   const t=today();to.value=t;from.value=mode==="month"?t.slice(0,7)+"-01":mode==="year"?t.slice(0,4)+"-01-01":shift(t,-Number(mode)+1);
   group.value=mode==="year"?"month":mode==="30"?"week":"day";load();
  }
  function render(d){
   if(!d||!Array.isArray(d.series)||!Array.isArray(d.top_products)||!Array.isArray(d.categories)||!Array.isArray(d.slow_products)||!d.stats)throw Error("Respuesta inválida de estadísticas.");
   loaded=d;const s=d.stats;
   $("analyticsPeriod").textContent=range(d.from,d.to);
   $("analyticsMetrics").innerHTML=metrics(s).map(([label,v])=>'<div '+(label==="Resultado operativo parcial"?'class="analytics-result"':'')+'><span>'+esc(label)+'</span><strong>'+esc(v)+'</strong></div>').join("");
   $("analyticsAccounting").textContent=(d.demo?"El catálogo actual es de demostración; no se muestra stock de demostración. ":"")+(hasChanges()?"El stock indicado es el publicado; hay cambios locales sin guardar. ":"")+"Se excluyen pedidos pendientes, anulados y de prueba. "+count(s.unknown_units)+" unidades vendidas sin costo registrado: su margen no se puede calcular. El resultado parcial es margen conocido menos gastos; no es utilidad neta ni flujo de caja. La inversión en mercadería se muestra aparte; no se descuentan las compras dos veces.";
   const max=Math.max(0,...d.series.flatMap(x=>[num(x.sales),num(x.known_cost),num(x.expenses)]));
   $("analyticsChart").innerHTML=max===0?empty("No hay ventas, costos de venta ni gastos registrados para graficar en este período."):'<p class="analytics-axis">Escala hasta '+money(max)+' · '+(d.group==="day"?"Diaria":d.group==="week"?"Semanal":"Mensual")+'</p><div class="analytics-chart-shell" tabindex="0" aria-label="Gráfico desplazable de ventas, costos y gastos"><div class="analytics-chart">'+d.series.map(b=>{
    const label=b.period_from===b.period_to?short(b.period_from):short(b.period_from)+"–"+short(b.period_to),tooltip=range(b.period_from,b.period_to)+": ventas "+money(b.sales)+", costo conocido "+money(b.known_cost)+", gastos "+money(b.expenses);
    return '<div class="analytics-bucket" title="'+esc(tooltip)+'" aria-label="'+esc(tooltip)+'"><div class="analytics-bars"><i aria-hidden="true" class="analytics-sales" style="height:'+pct(b.sales,max)+'%"></i><i aria-hidden="true" class="analytics-cost" style="height:'+pct(b.known_cost,max)+'%"></i><i aria-hidden="true" class="analytics-expense" style="height:'+pct(b.expenses,max)+'%"></i></div><span>'+esc(label)+'</span></div>';
   }).join("")+'</div></div>';
   $("analyticsSeriesTable").innerHTML='<table class="analytics-table"><thead><tr><th>Período</th><th>Pedidos</th><th>Unidades</th><th>Ventas</th><th>Costo conocido</th><th>Margen conocido</th><th>Gastos</th><th>Resultado parcial</th></tr></thead><tbody>'+d.series.map(b=>'<tr><td>'+esc(range(b.period_from,b.period_to))+'</td><td>'+count(b.orders)+'</td><td>'+count(b.units)+'</td><td>'+money(b.sales)+'</td><td>'+money(b.known_cost)+'</td><td>'+money(b.known_profit)+'</td><td>'+money(b.expenses)+'</td><td>'+money(b.known_result)+'</td></tr>').join("")+'</tbody></table>';
   const topMax=Math.max(1,...d.top_products.map(p=>num(p.units)));
   $("analyticsTopHelp").textContent="Ordenados por unidades vendidas · "+d.top_products.length+" de "+d.product_count+" productos con ventas.";
   $("analyticsTop").innerHTML=d.top_products.length?d.top_products.map(p=>'<article class="analytics-rank"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.sku)+' · '+esc(p.category)+'</small></div><div class="analytics-amount"><strong>'+count(p.units)+' u.</strong><small>'+money(p.sales)+'</small></div><div class="analytics-rank-bar"><div style="width:'+pct(p.units,topMax)+'%"></div></div></article>').join(""):empty("Aún no hay ventas confirmadas en este período.");
   $("analyticsCategoryHelp").textContent="Categorías según el catálogo actual; si el producto fue retirado o cambió de nombre, queda sin categoría actual. Primero aparecen las categorías con costos completos, por margen; los márgenes incompletos no son comparables. "+d.categories.length+" de "+d.category_count+" categorías.";
   $("analyticsCategories").innerHTML=d.categories.length?d.categories.map(c=>'<article class="analytics-rank"><div><strong>'+esc(c.category)+'</strong><small>'+count(c.units)+' unidades · Ventas '+money(c.sales)+(num(c.unknown_units)?" · "+count(c.unknown_units)+" sin costo":"")+'</small></div><div class="analytics-amount"><strong>'+money(c.known_profit)+'</strong><small>'+(num(c.unknown_units)?"Margen parcial":"Margen bruto")+'</small></div></article>').join(""):empty("Sin ventas para analizar por categoría.");
   $("analyticsSlowHelp").textContent=d.demo?"No se analiza la salida del inventario de demostración.":count(d.zero_sales_count)+" productos con stock publicado y ninguna venta confirmada en el período. Se muestran "+d.slow_products.length+" de "+d.slow_count+" productos con stock, ordenados por unidades vendidas y luego por existencias. No es un índice contable de rotación.";
   $("analyticsSlow").innerHTML=d.slow_products.length?d.slow_products.map(p=>'<article class="analytics-rank"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.sku)+' · '+esc(p.category)+' · '+count(p.stock)+' en stock</small></div><div class="analytics-amount"><strong>'+count(p.units)+' u.</strong><small>Vendidas</small></div></article>').join(""):empty(d.demo?"Sin inventario real para analizar.":"No hay productos con stock disponible.");
   output.hidden=false;$("analyticsExport").disabled=false;
  }
  async function load(){
   const g=++seq;loaded=null;loading=true;output.hidden=true;$("analyticsExport").disabled=true;
   if(!from.reportValidity()||!to.reportValidity()||from.value>to.value||to.value>today()||(new Date(to.value)-new Date(from.value))/86400000>365){loading=false;status("Elige un período de hasta 366 días, sin fechas futuras.","error");return;}
   const f=from.value,t=to.value,k=group.value;status("Consultando estadísticas…");
   try{const d=await cloud.analytics(f,t,k);if(g!==seq||!dlg.open)return;if(d.from!==f||d.to!==t||d.group!==k)throw Error("El período recibido no coincide.");render(d);status("Estadísticas actualizadas.");}
   catch(e){if(g===seq){loaded=null;output.hidden=true;status(e.message||"No se pudieron consultar las estadísticas.","error");}}
   finally{if(g===seq)loading=false;}
  }
  $("analyticsOpen").onclick=()=>{if(dlg.open)return;from.max=to.max=today();from.min=to.min="2000-01-01";$("analyticsSeriesDetails").open=false;dlg.showModal();preset("month");};
  const close=()=>{seq++;loaded=null;loading=false;dlg.close();};$("analyticsClose").onclick=close;dlg.addEventListener("cancel",e=>{e.preventDefault();close();});
  dlg.querySelectorAll("[data-analytics-preset]").forEach(b=>b.onclick=()=>preset(b.dataset.analyticsPreset));
  [from,to,group].forEach(x=>x.addEventListener("change",invalidate));
  $("analyticsFilter").onsubmit=e=>{e.preventDefault();load();};
  $("analyticsExport").onclick=()=>{if(!loaded||loading)return;const a=document.createElement("a"),u=URL.createObjectURL(new Blob([csv(loaded)],{type:"text/csv;charset=utf-8"}));a.href=u;a.download="Emily-estadisticas-"+loaded.from+"-a-"+loaded.to+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 }
 return {init};
})();
