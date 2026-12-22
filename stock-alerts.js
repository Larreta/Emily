"use strict";
window.STORE_STOCK_ALERTS=(()=>{
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
 const labels={out:"Agotado",low:"Reponer",ok:"Sin alerta"};
 function init(cloud,hasDraft=()=>false){
  const modal=$("stockAlertsDialog"),main=$("alertRows"),summary=$("stockAlertSummary");
  if(!modal||!main||!summary||!cloud||modal.dataset.ready)return null;
  modal.dataset.ready="1";
  let seq=0,summarySeq=0,total=0,offset=0,busy=false,loading=false,pageSize=30,currentRows=new Map();
  function status(s,kind=""){$("alertStatus").textContent=s;$("alertStatus").className="status "+kind;}
  function summaryState(data){
   const s=data.stats;
   if(!s)throw Error("No se pudo leer el estado del inventario.");
   const out=Number(s.out),low=Number(s.low);
   if(!Number.isSafeInteger(out)||!Number.isSafeInteger(low))throw Error("Estado de existencias inválido.");
   summary.textContent=(data.demo?"Catálogo de demostración · ":"")+(out||low?out+" agotados · "+low+" con stock bajo o variantes agotadas":"No hay modelos que necesiten reposición")+". Inventario publicado.";
   summary.parentElement.parentElement.dataset.state=(out||low)?"attention":"ok";
   $("alertOut").textContent=out;$("alertLow").textContent=low;$("alertOk").textContent=Number(s.ok);
  }
  async function refresh(){
   const g=++summarySeq;
   try{const d=await cloud.stockAlerts("","summary","",0);if(g===summarySeq)summaryState(d);}
   catch{if(g===summarySeq){summary.textContent="No se pudieron actualizar las alertas. Abre el panel y vuelve a intentar.";summary.parentElement.parentElement.dataset.state="error";}}
  }
  function controls(){
   $("alertPrev").disabled=busy||loading||offset===0;
   $("alertNext").disabled=busy||loading||offset+pageSize>=total;
   $("stockAlertsClose").disabled=busy;
  }
  function setBusy(value){
   busy=value;
   modal.querySelectorAll("button,input,select").forEach(el=>{
    if(value){el.dataset.wasDisabled=String(el.disabled);el.disabled=true;}
    else if("wasDisabled" in el.dataset){el.disabled=el.dataset.wasDisabled==="true";delete el.dataset.wasDisabled;}
   });
   controls();
  }
  function render(data){
   const cats=$("alertCategory"),previous=cats.value;
   cats.innerHTML='<option value="">Todas</option>'+data.categories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join("");
   if(data.categories.includes(previous))cats.value=previous;
   $("alertDraft").hidden=!hasDraft();
   $("alertHelp").textContent=data.demo?"Catálogo de demostración. No se pueden guardar mínimos hasta publicar un catálogo real.":"Mínimo predeterminado: 3 unidades. El mínimo se aplica a cada talla/color con stock independiente, o al total si es compartido. Cero siempre indica agotado. Los cambios de mínimo son privados y se guardan de inmediato.";
   currentRows=new Map(data.products.map(p=>[p.sku,p]));
   main.innerHTML=data.products.map(p=>{
    const variantInfo=p.variants?'<p>'+esc(p.zero_pools)+' variantes agotadas · '+esc(p.low_pools)+' con stock bajo</p>':'';
    const pairs=p.variants&&p.critical.length?'<ul class="stock-alert-pairs">'+p.critical.map(v=>'<li><span>'+esc(v.size)+' / '+esc(v.color)+'</span><strong>'+esc(v.units)+' u.</strong></li>').join("")+'</ul>':"";
    const remaining=p.variants?Math.max(0,Number(p.zero_pools)+Number(p.low_pools)-p.critical.length):0;
    return '<article class="stock-alert-record"><header><div><h3>'+esc(p.name)+'</h3><small>'+esc(p.sku)+' · '+esc(p.category)+'</small></div><span class="stock-alert-tag '+esc(p.status)+'">'+esc(labels[p.status])+'</span></header><p><strong>'+esc(p.stock)+' unidades totales</strong> · '+(p.customized?'Mínimo personalizado':'Mínimo predeterminado')+': '+esc(p.minimum)+'</p>'+variantInfo+pairs+(remaining?'<small>Y '+remaining+' variantes adicionales que necesitan atención.</small>':'')+'<form class="stock-alert-edit" data-sku="'+esc(p.sku)+'"><label>Mínimo '+(p.variants?"por combinación":"del producto")+'<input type="number" class="alert-minimum" min="0" max="999999" step="1" inputmode="numeric" required value="'+esc(p.minimum)+'" '+(data.demo?"disabled":"")+'></label><button type="submit" class="primary" '+(data.demo?"disabled":"")+'>Guardar</button><button type="button" class="secondary" data-alert-default '+(data.demo||!p.customized?"disabled":"")+'>Usar 3</button></form></article>';
   }).join("")||'<p class="empty">No hay productos que coincidan con este filtro.</p>';
  }
  async function load({saved=false}={}){
   if(busy)return false;
   const g=++seq;loading=true;status("Cargando existencias publicadas…");controls();
   try{
    const data=await cloud.stockAlerts($("alertSearch").value.trim(),$("alertFilter").value,$("alertCategory").value,offset);
    if(g!==seq||!modal.open)return false;
    if(!Array.isArray(data.products)||!Array.isArray(data.categories))throw Error("Respuesta de alertas inválida.");
    total=Number(data.total)||0;
    if(offset>0&&offset>=total){offset=Math.floor(Math.max(0,total-1)/pageSize)*pageSize;return load({saved});}
    ++summarySeq;summaryState(data);render(data);
    $("alertPage").textContent=total?(offset+1)+"–"+Math.min(offset+pageSize,total)+" de "+total:"0 productos";
    status(saved?"Mínimo guardado. Alertas actualizadas.":"Alertas actualizadas.",saved?"success":"");return true;
   }catch(e){if(g===seq){main.textContent="";currentRows.clear();total=0;$("alertPage").textContent="";status((saved?"El mínimo se guardó. ":"")+e.message,"error");}return false;}
   finally{if(g===seq){loading=false;controls();}}
  }
  $("stockAlertsOpen").addEventListener("click",()=>{if(!modal.open)modal.showModal();offset=0;$("alertFilter").value="attention";$("alertSearch").value="";$("alertCategory").value="";load();});
  $("stockAlertsClose").addEventListener("click",()=>{if(!busy){++seq;loading=false;modal.close();}});
  modal.addEventListener("cancel",e=>{if(busy)e.preventDefault();else{++seq;loading=false;}});
  $("stockAlertsForm").addEventListener("submit",e=>{e.preventDefault();offset=0;load();});
  for(const id of ["alertFilter","alertCategory"])$(id).addEventListener("change",()=>{offset=0;load();});
  $("alertPrev").addEventListener("click",()=>{if(offset>=pageSize&&!loading&&!busy){offset-=pageSize;load();}});
  $("alertNext").addEventListener("click",()=>{if(offset+pageSize<total&&!loading&&!busy){offset+=pageSize;load();}});
  async function save(form,reset){
   if(busy||loading)return;
   const p=currentRows.get(form.dataset.sku);if(!p)return;
   const input=form.querySelector("input");let v=null;
   if(!reset){v=Number(input.value);if(!input.value.trim()||!Number.isSafeInteger(v)||!input.checkValidity()){status("Introduce un mínimo entero entre 0 y 999999.","error");return;}}
   setBusy(true);status("Guardando mínimo privado…");
   try{
    const ok=await cloud.setStockMinimum(p.sku,v,p.name);if(ok!==true)throw Error("No se pudo confirmar el guardado.");
    setBusy(false);await load({saved:true});
   }catch(e){setBusy(false);status(e.message,"error");}
  }
  main.addEventListener("submit",e=>{const f=e.target.closest(".stock-alert-edit");if(f){e.preventDefault();save(f,false);}});
  main.addEventListener("click",e=>{const b=e.target.closest("[data-alert-default]");if(b)save(b.closest("form"),true);});
  // Summary checks published stock without touching unsaved inventory edits.
  refresh();
  const tick=setInterval(()=>{if(document.visibilityState==="visible"&&!$("adminMain").hidden&&!busy)refresh();},60000);
  window.addEventListener("pagehide",()=>clearInterval(tick),{once:true});
  return {refresh};
 }
 return {init};
})();
