"use strict";
window.STORE_SUPPLIERS=(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
 const metric=items=>items.map(([label,v])=>'<div><span>'+esc(label)+'</span><strong>'+esc(v)+'</strong></div>').join("");
 const fieldNames=["name","contact","phone","email","address","notes"];
 function init(cloud){
  const modal=$("suppliersDialog"),list=$("supplierRows"),editor=$("supplierEdit");
  if(!modal||!cloud||modal.dataset.ready)return;modal.dataset.ready="1";
  let tab="directory",offset=0,total=0,seq=0,busy=false,loading=false,draft=false,editing=null,rows=new Map(),exportFilter=null;
  const getField=name=>editor.elements.namedItem(name);
  const status=(message,type="")=>{$("supplierStatus").textContent=message;$("supplierStatus").className="status "+type;};
  function controls(){
   $("supplierPrev").disabled=busy||loading||offset===0;
   $("supplierNext").disabled=busy||loading||offset+30>=total;
   $("supplierCsv").disabled=busy||loading||!exportFilter;
   $("suppliersClose").disabled=busy;
  }
  function setBusy(value){
   busy=value;
   modal.querySelectorAll("button,input,select,textarea").forEach(el=>{
    if(value){el.dataset.supplierDisabled=String(el.disabled);el.disabled=true;}
    else if("supplierDisabled" in el.dataset){el.disabled=el.dataset.supplierDisabled==="true";delete el.dataset.supplierDisabled;}
   });
   controls();
  }
  function discardEditor(){
   if(draft&&!window.confirm("¿Descartar los datos del proveedor que no has guardado?"))return false;
   editor.hidden=true;draft=false;editing=null;return true;
  }
  function showEditor(s=null){
   if(!discardEditor())return;
   editing=s;for(const name of fieldNames)getField(name).value=s?.[name]??"";
   getField("active").checked=s?.active??true;
   $("supplierEditTitle").textContent=s?"Editar proveedor":"Nuevo proveedor";editor.hidden=false;draft=false;
   getField("name").focus();
  }
  function changeTab(t){
   if(busy||!discardEditor())return;
   tab=t;offset=0;total=0;exportFilter=null;$("supplierSearch").value="";
   $("supplierDirectoryFilterWrap").hidden=t!=="directory";$("supplierNew").hidden=t!=="directory";
   $("supplierProductFilterWrap").hidden=t!=="products";$("supplierByWrap").hidden=t==="directory";
   $("supplierCsv").hidden=t!=="restock";$("supplierBy").value="";$("supplierProductFilter").value="all";
   modal.querySelectorAll("[data-supplier-tab]").forEach(b=>{b.className=b.dataset.supplierTab===t?"primary":"secondary";b.setAttribute("aria-pressed",String(b.dataset.supplierTab===t));});
   load();
  }
  const filters=()=>({search:$("supplierSearch").value.trim(),mode:tab==="restock"?"restock":$("supplierProductFilter").value,supplier:$("supplierBy").value===""?null:Number($("supplierBy").value)});
  const rowContact=(label,value)=>value?'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>':"";
  function renderDirectory(d){
   if(!Array.isArray(d.suppliers))throw Error("Respuesta de proveedores inválida.");
   $("supplierMetrics").innerHTML=metric([["Proveedores activos",d.active],["Archivados",d.archived]]);
   $("supplierHelp").textContent="Crea una ficha de proveedor y luego relaciónala con tus productos. Las fichas no aparecen en la tienda pública.";
   rows=new Map(d.suppliers.map(s=>[String(s.id),s]));
   list.innerHTML=d.suppliers.map(s=>'<article class="supplier-record"><header><div><h3>'+esc(s.name)+'</h3><small>'+esc(s.models)+' productos relacionados</small></div><span class="supplier-state '+(s.active?'':'archived')+'">'+(s.active?'Activo':'Archivado')+'</span></header><dl class="supplier-contact">'+rowContact("Contacto:",s.contact)+rowContact("Teléfono:",s.phone)+rowContact("Correo:",s.email)+rowContact("Dirección:",s.address)+rowContact("Observaciones:",s.notes)+'</dl><button type="button" class="secondary" data-edit-supplier="'+esc(s.id)+'">Editar proveedor</button></article>').join("");
  }
  function renderProducts(d){
   if(!Array.isArray(d.products)||!Array.isArray(d.options)||!d.stats)throw Error("Respuesta de productos inválida.");
   const stats=d.stats,by=$("supplierBy"),prev=by.value;
   by.innerHTML='<option value="">Todos</option>'+d.options.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("");
   if(d.options.some(s=>String(s.id)===prev))by.value=prev;
   $("supplierMetrics").innerHTML=metric([["Productos con proveedor activo",stats.assigned],["Productos que necesitan reposición",stats.restock],["Por reponer sin proveedor activo",stats.restock_unassigned]]);
   $("supplierHelp").textContent=(d.demo?"Catálogo de demostración: no puedes guardar asociaciones. ":"")+(tab==="restock"?"Sugerencia para superar el mínimo por combinación o por stock compartido (máximo 999999 por combinación). Es una lista de planificación: no genera compras ni envía pedidos.":"Asigna un proveedor preferido y su código de referencia a cada SKU publicado. Las asignaciones son privadas.");
   rows=new Map(d.products.map(p=>[p.sku,p]));
   list.innerHTML=d.products.map(p=>{
    const supplier=p.supplier_id?esc(p.supplier_name||"Proveedor")+(p.supplier_active?"":" (archivado)"):"Sin proveedor";
    const currentArchived=p.supplier_id&&!p.supplier_active?'<option value="'+esc(p.supplier_id)+'" selected disabled>'+supplier+'</option>':"";
    const opts='<option value="" '+(!p.supplier_id?'selected':'')+'>Sin proveedor</option>'+currentArchived+d.options.map(s=>'<option value="'+esc(s.id)+'" '+(String(p.supplier_id)===String(s.id)?'selected':'')+'>'+esc(s.name)+'</option>').join("");
    const need=Number(p.critical_count)>0;
    const plan=tab==="restock"?'<p class="supplier-need"><strong>Reposición sugerida: '+esc(p.suggested)+' unidades</strong> · Mínimo '+esc(p.minimum)+'</p>'+(p.variants&&p.critical.length?'<ul class="supplier-restock-list">'+p.critical.map(v=>'<li><span>'+esc(v.size)+' / '+esc(v.color)+' · '+esc(v.units)+' disponibles</span><strong>+'+esc(v.suggested)+'</strong></li>').join("")+'</ul>':'')+(p.variants&&Number(p.critical_count)>p.critical.length?'<small>'+esc(Number(p.critical_count)-p.critical.length)+' variantes adicionales necesitan atención.</small>':''):"";
    return '<article class="supplier-record"><header><div><h3>'+esc(p.name)+'</h3><small>'+esc(p.sku)+' · '+esc(p.category)+'</small></div><span class="supplier-state '+(p.supplier_active?'':'archived')+'">'+(p.supplier_active?'Asignado':'Sin proveedor activo')+'</span></header><p><strong>'+esc(p.stock)+' unidades totales</strong> · '+supplier+(need?' · Necesita atención':'')+'</p>'+plan+'<form class="supplier-assign" data-sku="'+esc(p.sku)+'"><label>Proveedor<select class="supplier-select" '+(d.demo?'disabled':'')+'>'+opts+'</select></label><label>Referencia del proveedor<input type="text" class="supplier-reference" maxlength="160" value="'+esc(p.supplier_reference||"")+'" '+(d.demo||!p.supplier_id?'disabled':'')+' placeholder="Código opcional"></label><button type="submit" class="primary" '+(d.demo?'disabled':'')+'>Guardar</button></form></article>';
   }).join("");
  }
  async function load(savedMessage=""){
   if(busy)return;
   const g=++seq,t=tab,f=filters();loading=true;exportFilter=null;status("Cargando…");controls();
   try{
    const d=await (t==="directory"?cloud.suppliersList(f.search,$("supplierDirectoryFilter").value,offset):cloud.supplierProducts(f.search,f.mode,f.supplier,offset));
    if(g!==seq||t!==tab||!modal.open)return;
    total=Number(d.total)||0;
    if(offset>0&&offset>=total){offset=Math.floor(Math.max(0,total-1)/30)*30;return load(savedMessage);}
    if(t==="directory")renderDirectory(d);else renderProducts(d);
    if(!list.innerHTML)list.innerHTML='<p class="empty">'+(t==="directory"?"No hay proveedores en este filtro. Registra uno nuevo para empezar.":"No hay productos en este filtro.")+'</p>';
    $("supplierPage").textContent=total?(offset+1)+"–"+Math.min(offset+30,total)+" de "+total:"0 registros";
    if(t==="restock")exportFilter={...f,total};
    status(savedMessage||"Datos actualizados.",savedMessage?"success":"");
   }catch(e){if(g===seq){total=0;rows.clear();list.textContent="";$("supplierPage").textContent="";status((savedMessage?savedMessage+" ":"")+e.message,"error");}}
   finally{if(g===seq){loading=false;controls();}}
  }
  $("suppliersOpen").addEventListener("click",()=>{if(!modal.open)modal.showModal();changeTab("directory");});
  $("suppliersClose").addEventListener("click",()=>{if(!busy&&discardEditor()){++seq;loading=false;modal.close();}});
  modal.addEventListener("cancel",e=>{if(busy||!discardEditor())e.preventDefault();else{++seq;loading=false;}});
  modal.querySelectorAll("[data-supplier-tab]").forEach(b=>b.addEventListener("click",()=>changeTab(b.dataset.supplierTab)));
  $("supplierNew").addEventListener("click",()=>{if(!busy&&!loading)showEditor();});
  $("supplierCancel").addEventListener("click",()=>{if(!busy)discardEditor();});
  editor.addEventListener("input",()=>{draft=true;});
  editor.addEventListener("change",()=>{draft=true;});
  $("supplierFilterForm").addEventListener("submit",e=>{e.preventDefault();if(!busy){offset=0;load();}});
  for(const id of ["supplierDirectoryFilter","supplierProductFilter","supplierBy"])$(id).addEventListener("change",()=>{if(!busy){offset=0;load();}});
  $("supplierPrev").addEventListener("click",()=>{if(!busy&&!loading&&offset>0){offset-=30;load();}});
  $("supplierNext").addEventListener("click",()=>{if(!busy&&!loading&&offset+30<total){offset+=30;load();}});
  list.addEventListener("click",e=>{const b=e.target.closest("[data-edit-supplier]");if(b&&!busy&&!loading){const s=rows.get(b.dataset.editSupplier);if(s)showEditor(s);}});
  editor.addEventListener("submit",async e=>{
   e.preventDefault();if(busy||loading||!editor.reportValidity())return;
   const data=Object.fromEntries(fieldNames.map(n=>[n,getField(n).value.trim()]));data.active=getField("active").checked;
   if(!data.name){status("Escribe el nombre del proveedor.","error");return;}
   setBusy(true);status("Guardando proveedor…");
   try{
    const id=await cloud.supplierSave(editing?.id??null,editing?.revision??null,data);
    if(!Number.isSafeInteger(Number(id))||Number(id)<=0)throw Error("No se pudo confirmar el guardado.");
    draft=false;editing=null;editor.hidden=true;offset=0;$("supplierDirectoryFilter").value=data.active?"active":"archived";$("supplierSearch").value="";
    setBusy(false);await load("Proveedor guardado.");
   }catch(e){setBusy(false);status(e.message,"error");}
  });
  list.addEventListener("change",e=>{
   if(!e.target.matches(".supplier-select"))return;
   const ref=e.target.closest("form").querySelector(".supplier-reference");ref.disabled=e.target.value==="";if(ref.disabled)ref.value="";
  });
  list.addEventListener("submit",async e=>{
   const form=e.target.closest(".supplier-assign");if(!form)return;e.preventDefault();if(busy||loading)return;
   const p=rows.get(form.dataset.sku);if(!p)return;const opt=form.querySelector(".supplier-select"),id=opt.value===""?null:Number(opt.value),reference=id===null?"":form.querySelector(".supplier-reference").value.trim();
   if(id!==null&&opt.selectedOptions[0]?.disabled){status("Selecciona un proveedor activo o deja el producto sin proveedor.","error");return;}
   setBusy(true);status("Guardando asociación…");
   try{const ok=await cloud.supplierAssign(p.sku,p.name,id,reference,p.revision);if(ok!==true)throw Error("No se pudo confirmar la asociación.");setBusy(false);await load("Asociación guardada.");}
   catch(e){setBusy(false);status(e.message,"error");}
  });
  const csv=v=>{let s=String(v??"");if(typeof v==="string"&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  $("supplierCsv").addEventListener("click",async()=>{
   if(busy||!exportFilter)return;const f=exportFilter;setBusy(true);status("Preparando lista…");
   try{
    const out=[["SKU","Producto","Proveedor","Referencia","Stock total","Mínimo","Reposición sugerida","Combinaciones críticas"]],seen=new Set();let sig=null;
    for(let pos=0;;pos+=30){
     const d=await cloud.supplierProducts(f.search,"restock",f.supplier,pos);
     const key=JSON.stringify([d.total,d.stats]);if(sig===null)sig=key;else if(sig!==key)throw Error("Los datos cambiaron. Actualiza la lista antes de descargar.");
     for(const p of d.products){if(seen.has(p.sku))throw Error("Los datos cambiaron. Actualiza la lista.");seen.add(p.sku);out.push([p.sku,p.name,p.supplier_active?p.supplier_name:"Sin proveedor activo",p.supplier_reference,p.stock,p.minimum,p.suggested,p.critical_count]);}
     if(pos+30>=Number(d.total))break;
    }
    const url=URL.createObjectURL(new Blob(["\ufeff"+out.map(r=>r.map(csv).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Emily-lista-reposicion.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status("Lista descargada. No se ha realizado ninguna compra.","success");
   }catch(e){status(e.message,"error");}finally{setBusy(false);}
  });
  controls();
 }
 return {init};
})();
