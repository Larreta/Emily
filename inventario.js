"use strict";
window.EMILY_INIT_INVENTORY=({online=false,version=0,demo=true,publish=undefined,role="admin",meta=null,page=null}={})=>{
const isAdmin=role==="admin",canInventory=isAdmin||role==="inventory",canOrders=isAdmin||role==="seller"||role==="cashier",canCash=isAdmin||role==="cashier";
const S=window.STOCK,C=window.EMILY_CATALOG,config=window.TIENDA;
const $=id=>document.getElementById(id);
const escape=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const norm=v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const low=Number.isInteger(config.umbralStockBajo)?config.umbralStockBajo:3;
let items=JSON.parse(JSON.stringify(window.PRODUCTOS)),dirty=false;
const opened=new Set();
const pendingText=online?"Cambios pendientes de publicar.":"Cambios pendientes de exportar.";
let editor=null,adminLimit=50,stockAlerts=null;
const paged=online&&!!meta,cloud=window.EMILY_CLOUD,baseline=new Map(),replacements=new Map();
let nextCursor=page?.next??null,cursors=page?.next!=null?[null,page.next]:[null],pageIndex=0,requestSeq=0,searchTimer=null,loading=false,importing=false;
const clone=p=>JSON.parse(JSON.stringify(p));
function remember(){baseline.clear();replacements.clear();items.forEach(p=>baseline.set(p.id,clone(p)));}
remember();
const visibleFilters=()=>({search:$("query").value.trim(),category:$("category").value,availability:$("availability").value,low,limit:24});
function patchChanges(){
 return items.flatMap(p=>{
  const oldId=replacements.get(p.id)||p.id,old=baseline.get(oldId);
  return old&&JSON.stringify(old)===JSON.stringify(p)?[]:[{old_id:old?oldId:null,data:p}];
 });
}
async function pageLoad(index=0,{refreshMeta=false}={}){
 if(!paged||dirty||importing)return false;
 const generation=++requestSeq;loading=true;
 $("adminMore").disabled=$("adminPrevious").disabled=true;
 const filters=visibleFilters();
 try{
  const after=cursors[index]??null;
  const result=await cloud.adminPage({...filters,after});
  let fresh=meta;
  if(refreshMeta||String(result.version)!==String(version))fresh=await cloud.adminMeta(low);
  if(generation!==requestSeq||dirty||importing)return false;
  if(String(fresh.version)!==String(result.version))throw Error("El catálogo cambió. Pulsa Actualizar inventario.");
  meta=fresh;version=result.version;items=result.items;remember();nextCursor=result.next;pageIndex=index;
  if(nextCursor!==null)cursors[index+1]=nextCursor;cursors.length=index+(nextCursor!==null?2:1);
  $("catalogDemoOnline").checked=meta.demo;opened.clear();refreshCategories();render();return true;
 }catch(err){if(generation===requestSeq)message("No se pudo cargar la página: "+err.message,"error");return false;}
 finally{if(generation===requestSeq){loading=false;buttons();}}
}
function buttons(){
 if(!paged)return;
 $("adminPrevious").disabled=loading||dirty||importing||pageIndex===0;
 $("adminMore").disabled=loading||dirty||importing||nextCursor===null;
 $("inventoryReload").disabled=loading||importing;
}
function resetPage(){cursors=[null];pageIndex=0;return pageLoad(0,{refreshMeta:true});}
async function remoteLookup(raw){
 if(!paged)return;
 const result=await cloud.adminLookup(raw,C.scanCode(raw));
 if(result.retired)throw Error("Este código pertenece a un producto reemplazado. Utiliza la etiqueta del producto nuevo.");
 if(String(result.version)!==String(version)){
  if(dirty)throw Error("El catálogo cambió en otra sesión. Publica o descarga tus cambios y actualiza el inventario.");
  const fresh=await cloud.adminMeta(low);
  if(String(fresh.version)!==String(result.version))throw Error("El catálogo cambió. Escanea nuevamente.");
  requestSeq++;loading=false;meta=fresh;version=result.version;items=[];remember();nextCursor=null;cursors=[null];pageIndex=0;
 }
 const p=result.item;
 if(p&&!items.some(x=>x.id===p.id)&&!replacements.has(p.id)){
  if(baseline.has(p.id))throw Error("El artículo tiene un reemplazo pendiente. Publica primero.");
  if(items.length>=50)throw Error("Publica los cambios o actualiza la página antes de escanear más artículos.");
  items.push(p);baseline.set(p.id,clone(p));refreshCategories();
 }
}
function state(n){return n===0?"out":n<=low?"low":"in";}
function label(n){return n===0?"Agotado":n<=low?(n===1?"Última unidad":"Últimas "+n):"Stock: "+n;}
function message(text,kind=""){ $("status").textContent=text;$("status").className="status "+kind; }
function refreshCategories(){
 const prev=$("category").value;
 const cats=[...new Set([...(paged?meta.categories||[]:[]),...items.map(p=>p.categoria)])].filter(Boolean).sort((a,b)=>a.localeCompare(b,"es"));
 $("category").innerHTML='<option value="">Todas</option>'+cats.map(c=>'<option value="'+escape(c)+'">'+escape(c)+'</option>').join("");
 $("category").value=cats.includes(prev)?prev:"";
}
function metrics(){
 if(paged){
  const result={models:meta.models,units:meta.units,low:meta.low,out:meta.out};
  for(const ch of patchChanges()){
   const old=ch.old_id?baseline.get(ch.old_id):null,n=S.total(ch.data),previous=old?S.total(old):0;
   result.models+=old?0:1;result.units+=n-previous;
   result.low+=Number(state(n)==="low")-(old?Number(state(previous)==="low"):0);
   result.out+=Number(n===0)-(old?Number(previous===0):0);
  }
  for(const k of ["models","units","low","out"])$("m-"+k).textContent=Number(result[k]).toLocaleString("es-EC");
  buttons();return;
 }
 $("m-models").textContent=items.length;$("m-units").textContent=items.reduce((s,p)=>s+S.total(p),0);
 $("m-low").textContent=items.filter(p=>state(S.total(p))==="low").length;
 $("m-out").textContent=items.filter(p=>S.total(p)===0).length;
}
function inventoryRows(p){
 if(!S.hasVariants(p))return [{talla:"Todas",color:"Todos",stock:S.total(p)}];
 return S.sizes(p).flatMap(size=>S.colors(p).map(color=>({talla:size,color,stock:S.variant(p,size,color)})));
}
function render(){
 metrics();const query=norm($("query").value||""),cat=$("category").value,filter=$("availability").value;
 const filtered=items.filter(p=>norm([p.id,p.nombre,p.categoria,p.tipo,p.publico,p.detalle,p.color,p.colores,p.codigoQR||"",p.codigoBarras||""].join(" ")).includes(query)&&(!cat||p.categoria===cat)&&(!filter||state(S.total(p))===filter));
 $("adminPagination").hidden=paged?false:filtered.length<=adminLimit;
 if($("adminPrevious"))$("adminPrevious").hidden=!paged;
 $("adminMore").textContent=paged?"Siguiente":"Mostrar más productos";
 $("adminCount").textContent=paged?("Página "+(pageIndex+1)+" · "+filtered.length+" fichas"+(dirty?" · Cambios pendientes":"")):("Mostrando "+Math.min(filtered.length,adminLimit)+" de "+filtered.length+" productos");buttons();
 // Build inventory rows with DOM nodes: product data remains text, never executable HTML.
 const el=(tag,attrs={},children=[])=>{
  const node=document.createElement(tag);
  for(const [name,value] of Object.entries(attrs)){
   if(name==="class")node.className=value;
   else if(name==="open")node.open=Boolean(value);
   else node.setAttribute(name,String(value));
  }
  node.append(...children);return node;
 };
 const makeButton=(cls,text,attrs={})=>el("button",{class:cls,type:"button",...attrs},[text]);
 const rows=filtered.slice(0,adminLimit).map(p=>{
  const n=S.total(p),choices=C.choices(p),split=S.hasVariants(p),hasLabels=split||choices.length>1;
  const qrButton=(v,i,full=false)=>makeButton("variant-qr-button",full?String(v.talla)+" / "+String(v.color)+" · QR":"Generar QR",{"data-variant-qr":p.id,"data-variant-index":i,"aria-label":"Generar QR: "+p.nombre+" · "+v.talla+" / "+v.color});
  const tools=el("div",{class:"product-tools"},[
   makeButton("secondary","Editar producto",{"data-admin-edit":p.id}),
   makeButton("secondary",hasLabels?"QR general":"Generar QR",{"data-admin-qr":p.id}),
   makeButton("secondary replace-button","Reemplazar por QR / barras",{"data-admin-replace":p.id})
  ]);
  const variantRows=inventoryRows(p).map((v,i)=>{
   const actions=el("div",{class:"variant-actions"},[
    el("input",{type:"number",class:"op-qty",min:1,max:999999,step:1,value:1,"aria-label":"Cantidad de operación"}),
    el("button",{type:"button","data-action":"sale"},["Ajuste −"]),el("button",{type:"button","data-action":"restock"},["Entrada +"])
   ]);
   if(split)actions.append(qrButton(v,i));
   return el("div",{class:"variant-row","data-row":i,"data-product-id":p.id},[
    el("div",{},[el("span",{class:"label"},["Talla"]),el("br"),String(v.talla)]),
    el("div",{},[el("span",{class:"label"},["Color"]),el("br"),String(v.color)]),
    el("label",{},["Unidades",el("input",{class:"stock-input "+(v.stock===0?"zero":""),type:"number",min:0,step:1,max:999999,value:v.stock,"aria-label":"Unidades de "+p.nombre+" "+v.talla+" "+v.color})]),actions
   ]);
  });
  const variants=el("div",{class:"variants"},[tools,el("p",{class:"variants-head"},[split?"Stock por talla y color":"Stock compartido para el modelo"]),...variantRows]);
  if(!split&&choices.length>1)variants.append(el("details",{class:"shared-qr-list"},[el("summary",{},["QR individuales por talla y color ("+choices.length+")"]),el("p",{class:"small-help"},["El stock es compartido. Para controlar cada combinación por separado, edita el producto y selecciona stock por talla y color."]),el("div",{class:"shared-qr-buttons"},choices.map((v,i)=>qrButton(v,i,true)))]));
  const summary=el("summary",{},[el("span",{class:"summary-main"},[el("strong",{},[String(p.nombre)]),el("small",{},[String(p.id)+" · "+String(p.categoria)+" · $"+Number(p.precio).toFixed(2)])]),el("span",{class:"total-badge "+state(n),"data-total":p.id},[String(label(n))])]);
  return el("details",{class:"product-row","data-id":p.id,open:opened.has(p.id)},[summary,variants]);
 });
 $("catalog-list").replaceChildren(...(rows.length?rows:[el("p",{class:"empty"},["No se encontraron modelos con esos filtros."])]));
 document.querySelectorAll(".product-row").forEach(d=>d.addEventListener("toggle",()=>{if(d.open)opened.add(d.dataset.id);else opened.delete(d.dataset.id);}));
}
function update(p,index,next){
 if(!canInventory)return false;
 if(!Number.isSafeInteger(next)||next<0||next>999999){message("Introduce una cantidad entera entre 0 y 999999.","error");return false;}
 const rows=inventoryRows(p),r=rows[index];if(!r)return false;
 if(S.hasVariants(p)){
  const variant=S.row(p,r.talla,r.color);
  if(variant)variant.stock=next;
  else p.inventario.push({talla:r.talla,color:r.color,stock:next});
  p.stock=S.total(p);
 }else p.stock=next;
 dirty=true;metrics();
 const badge=[...document.querySelectorAll("[data-total]")].find(x=>x.dataset.total===p.id);
 if(badge){badge.textContent=label(S.total(p));badge.className="total-badge "+state(S.total(p));}
 message(p.nombre+(S.hasVariants(p)?" · "+r.talla+" / "+r.color:"")+": "+next+" unidades. "+(next===0?"¡Agotado! ":next<=low?"Stock bajo. ":"")+pendingText,"changed");
 return true;
}
function targetData(target){
 const row=target.closest("[data-product-id]");if(!row)return null;
 const p=items.find(x=>x.id===row.dataset.productId);
 return p?{row,p,index:Number(row.dataset.row)}:null;
}
$("catalog-list").addEventListener("change",event=>{
 if(!event.target.classList.contains("stock-input"))return;
 const info=targetData(event.target);if(!info)return;
 const value=event.target.value.trim();
 if(!value||!update(info.p,info.index,Number(value)))event.target.value=String(inventoryRows(info.p)[info.index].stock);
 event.target.classList.toggle("zero",Number(event.target.value)===0);
});
$("catalog-list").addEventListener("click",event=>{
 const edit=event.target.closest("[data-admin-edit]");
 if(edit&&edit.dataset.adminEdit){if(!isAdmin)return;const p=items.find(x=>x.id===edit.dataset.adminEdit);if(p)editor.open(p);return;}
 const replace=event.target.closest("[data-admin-replace]");
 if(replace&&replace.dataset.adminReplace){if(!isAdmin)return;const p=items.find(x=>x.id===replace.dataset.adminReplace);if(p)editor.openReplacement(p);return;}
 const qr=event.target.closest("[data-admin-qr]");
 if(qr&&qr.dataset.adminQr){const p=items.find(x=>x.id===qr.dataset.adminQr);if(p)editor.qrLabel(p);return;}
 const vqr=event.target.closest("[data-variant-qr]");
 if(vqr){const p=items.find(x=>x.id===vqr.dataset.variantQr),v=p&&C.choices(p)[Number(vqr.dataset.variantIndex)];if(v)editor.qrLabel(p,false,v);return;}
 const btn=event.target.closest("[data-action]");if(!btn)return;
 const info=targetData(btn);if(!info)return;
 const input=info.row.querySelector(".stock-input"),opQty=Number(info.row.querySelector(".op-qty").value);
 if(!Number.isSafeInteger(opQty)||opQty<1){message("Indica una cantidad entera positiva.","error");return;}
 const current=inventoryRows(info.p)[info.index].stock;
 if(btn.dataset.action==="sale"&&opQty>current){message("No hay suficientes unidades para registrar esa venta.","error");return;}
 const next=current+(btn.dataset.action==="sale"?-opQty:opQty);
 if(update(info.p,info.index,next)){input.value=String(next);input.classList.toggle("zero",next===0);}
});
for(const id of ["query","category","availability"])$(id).addEventListener(id==="query"?"input":"change",()=>{
 adminLimit=50;
 if(!paged||dirty){render();if(paged&&dirty)message("Publica los cambios para buscar en todo el catálogo. Ahora se filtran las fichas cargadas.","changed");return;}
 clearTimeout(searchTimer);requestSeq++;loading=true;buttons();
 searchTimer=setTimeout(()=>{cursors=[null];pageIndex=0;pageLoad(0);},id==="query"?280:0);
});
$("adminMore").addEventListener("click",()=>{if(paged){if(!dirty&&nextCursor!==null&&!loading)pageLoad(pageIndex+1);return;}adminLimit+=50;render();});
$("adminPrevious")?.addEventListener("click",()=>{if(paged&&!dirty&&!loading&&pageIndex>0)pageLoad(pageIndex-1);});
if($("inventoryReload"))$("inventoryReload").hidden=!paged||!canInventory;
$("inventoryReload")?.addEventListener("click",async()=>{
 if(dirty&&!await window.EMILY_MOBILE.confirm("¿Descartar los cambios que aún no has publicado? Los productos guardados no se alterarán."))return;
 items=[...baseline.values()].map(clone);dirty=false;remember();clearTimeout(searchTimer);render();await resetPage();
});
function validate(data){
 if(!Array.isArray(data)||!data.length)throw new Error("El catálogo debe contener modelos.");
 const ids=new Set(),qrCodes=new Set();
 for(const p of data){
  if(!p||typeof p.id!=="string"||!p.id||ids.has(p.id)||typeof p.nombre!=="string"||typeof p.categoria!=="string"||!Number.isFinite(p.precio)||p.precio<0)throw new Error("Hay un modelo sin datos válidos o un código duplicado.");
  if(ids.has(p.id.toUpperCase()))throw new Error("Código de referencia duplicado: "+p.id);
  ids.add(p.id.toUpperCase());
  if(p.retiredReferences!==undefined&&(!Array.isArray(p.retiredReferences)||p.retiredReferences.some(r=>typeof r!=="string"||!r.trim()||r.length>512)))throw new Error("Referencias retiradas inválidas en "+p.id);
  if(p.codigoQR){if(typeof p.codigoQR!=="string"||p.codigoQR.length>512||qrCodes.has(p.codigoQR.trim()))throw new Error("Código QR inválido o duplicado: "+p.id);qrCodes.add(p.codigoQR.trim());}
  if(S.hasVariants(p)){
   const pairs=new Set();
   for(const v of p.inventario){
    const key=JSON.stringify([v.talla,v.color]);
    if(!S.sizes(p).includes(v.talla)||!S.colors(p).includes(v.color)||pairs.has(key)||!Number.isSafeInteger(v.stock)||v.stock<0||v.stock>999999)throw new Error("Inventario inválido en "+p.id);
    pairs.add(key);
   }
   p.stock=S.total(p);
  }else if(!Number.isSafeInteger(p.stock)||p.stock<0||p.stock>999999)throw new Error("Stock inválido en "+p.id);
 }
 for(const p of data)if(C.isRetired(data,p.id)||p.codigoQR&&C.isRetired(data,p.codigoQR))throw Error("El catálogo contiene una referencia retirada: "+p.id);
 return data;
}
$("importFile").addEventListener("change",async event=>{
 if(!isAdmin)return;
 const file=event.target.files[0];if(!file)return;
 if(paged){
  event.target.value="";
  if(dirty||loading||importing){message("Publica o descarta los cambios y espera la carga antes de importar.","error");return;}
  const dialog=$("bulkDialog"),report=$("bulkStatus"),stop=$("bulkStop"),close=$("bulkClose");
  $("bulkFilename").textContent=file.name;
  report.textContent="Se agregarán solamente referencias nuevas. Los productos existentes no se modificarán.";
  stop.hidden=true;close.hidden=false;$("bulkStart").hidden=false;
  dialog.showModal();
  $("bulkStart").onclick=async()=>{
   $("bulkStart").hidden=true;close.hidden=true;stop.hidden=false;
   importing=true;buttons();let cancelled=false;stop.onclick=()=>{cancelled=true;stop.disabled=true;report.textContent+=" · Deteniendo después del lote actual…";};
   dialog.oncancel=e=>{if(importing)e.preventDefault();};
   try{
    const fresh=await cloud.adminMeta(low);version=fresh.version;meta=fresh;
    const result=await window.EMILY_BULK.run(file,{cloud,version,demo:meta.demo,cancelled:()=>cancelled,progress:t=>{report.textContent=t;}});
    version=result.version;message(result.summary,"success");report.textContent=result.summary;
   }catch(err){report.textContent=err.message;message("Importación detenida. Revisa el resultado en la ventana.","error");}
   finally{importing=false;stop.hidden=true;stop.disabled=false;close.hidden=false;dialog.oncancel=null;await resetPage();}
  };
  close.onclick=()=>dialog.close();return;
 }
 try{
  const txt=await file.text();
  const match=txt.match(/window\.PRODUCTOS\s*=\s*(\[[\s\S]*\])\s*;?\s*$/);
  const parsed=validate(JSON.parse(match?match[1]:txt));
  if(dirty&&!window.confirm("¿Reemplazar los cambios pendientes?"))return;
  items=parsed;dirty=online;opened.clear();adminLimit=50;refreshCategories();render();message("Catálogo importado. Ya puedes ajustar sus existencias.");
 }catch(err){message("No se pudo importar: "+err.message+". Usa el catálogo exportado por este editor.","error");}
 finally{event.target.value="";}
});
$("export").addEventListener("click",()=>{
 try{
  validate(items);
  const source="// Catálogo Emily con existencias actualizadas.\nwindow.PRODUCTOS = [\n"+items.map(p=>JSON.stringify(p)).join(",\n")+"\n];\n";
  const url=URL.createObjectURL(new Blob([source],{type:"text/javascript;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=paged?"Emily-fichas-cargadas.js":"catalogo.js";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(!online)dirty=false;message(paged?"Fichas cargadas descargadas. Para un respaldo integral usa el módulo Respaldo integral.":online?"Copia de respaldo preparada. Los cambios en la tienda requieren Publicar en tienda.":"Archivo catalogo.js preparado para descarga. Reemplázalo en el proyecto y publica los cambios.");
 }catch(err){message("No se pudo exportar: "+err.message,"error");}
});
window.addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}});
function locate(id,variant=null){
 $("query").value=id;$("category").value="";$("availability").value="";adminLimit=50;if(paged){clearTimeout(searchTimer);requestSeq++;loading=false;cursors=[null];pageIndex=0;nextCursor=null;}
 opened.add(id);render();
 const entry=[...document.querySelectorAll(".product-row")].find(d=>d.dataset.id===id);
 if(entry){
  const p=items.find(x=>x.id===id),index=variant&&p&&S.hasVariants(p)?C.choices(p).findIndex(v=>v.talla===variant.talla&&v.color===variant.color):-1;
  const row=index>=0?entry.querySelector('[data-row="'+index+'"]'):null;
  if(row)row.classList.add("qr-target-row");
  (row||entry).scrollIntoView({behavior:"smooth",block:"center"});
 }
}
function adjustStock(id,mode,qty,index=0){
 const p=items.find(x=>x.id===id);
 if(!p)throw Error("Producto no encontrado.");
 if(!["entry","sale"].includes(mode)||!Number.isSafeInteger(qty)||qty<1||qty>999999)throw Error("Indica una cantidad entera entre 1 y 999999.");
 const row=inventoryRows(p)[index];
 if(!row)throw Error("Selecciona una talla y un color válidos.");
 const next=row.stock+(mode==="entry"?qty:-qty);
 if(next<0)throw Error("No hay suficientes unidades. Stock disponible: "+row.stock+".");
 if(next>999999)throw Error("La cantidad excede el máximo de 999999 unidades.");
 if(!update(p,index,next))throw Error("No se pudo actualizar el stock.");
 render();
 return {stock:next,total:S.total(p),row};
}
editor=window.EMILY_EDITOR.init({items:()=>items,categories:()=>paged?meta.categories:[],lookup:paged?remoteLookup:null,message,locate,adjustStock,online,externalLookup:isAdmin,replace(p,oldId){
 if(!isAdmin)throw Error("Solo el administrador puede reemplazar productos.");
 const old=items.find(x=>x.id===oldId);
 if(!old)throw Error("El artículo anterior ya no está disponible.");
 const next=C.replaceProduct(items,oldId,p);
 validate(next);if(paged){const orig=replacements.get(oldId)||oldId;replacements.delete(oldId);replacements.set(p.id,orig);}items=next;dirty=true;opened.delete(oldId);refreshCategories();locate(p.id);
 message("Reemplazo preparado: "+old.nombre+" → "+p.nombre+". "+(online?"Pulsa Publicar en tienda para guardar los cambios.":"Descarga el catálogo actualizado.") ,"changed");
},save(p,editingId){
 if(!canInventory||(!isAdmin&&editingId))throw Error("No tienes permisos para editar esta ficha.");
 const next=items.slice();
 if(editingId){const i=next.findIndex(x=>x.id===editingId);if(i<0)throw Error("No se encontró el producto que estás editando.");next[i]=p;}
 else {if(paged&&next.length>=50)throw Error("Publica el lote actual antes de agregar más fichas.");next.push(p);}
 validate(next);items=next;dirty=true;refreshCategories();locate(p.id);
 message(p.nombre+(editingId?" actualizado.":" agregado al catálogo.")+" "+(online?"Pulsa Publicar en tienda antes de salir.":"Descarga el catálogo actualizado antes de salir."),"changed");
}});
$("admin-brand").textContent=config.nombre;
 if(paged){$("export").textContent="Descargar fichas cargadas";$("importLabel").textContent="Carga masiva de productos";$("importFile").accept=".csv,.jsonl,.ndjson,.json,.js";$("bulkTemplate").hidden=!isAdmin;$("bulkTemplate").onclick=()=>window.EMILY_BULK.template();}
 refreshCategories();render();
if(online){
  const publishButton=$("publishOnline"), demoBox=$("catalogDemoOnline");
  demoBox.checked=demo;demoBox.disabled=!isAdmin;demoBox.addEventListener("change",()=>{dirty=true;message(pendingText,"changed");});
  let publishing=false;
  publishButton.addEventListener("click",async()=>{
    if(publishing||!canInventory||loading||importing)return;
    if(!await window.EMILY_MOBILE.confirm(paged?"¿Publicar solamente las fichas modificadas y sus existencias? El resto del catálogo se mantiene intacto.":"¿Publicar este catálogo y sus existencias para todos los clientes?"))return;
    publishing=true;publishButton.disabled=true;$("adminMain").inert=true;$("logoutAdmin").disabled=true;
    message("Publicando catálogo…");
    try{
      if(items.length)validate(items);
      if(paged){
       const changes=patchChanges();
       if(!changes.length&&demoBox.checked===meta.demo){dirty=false;message("No hay cambios pendientes.");buttons();return;}
       const result=await cloud.publishPatch({changes,version,demo:demoBox.checked});
       version=result.version;dirty=false;remember();
       if(!await resetPage()){message("Cambios publicados. No se pudo refrescar la vista; pulsa Actualizar inventario.","success");return;}
      }else{version=await publish({items,version,demo:demoBox.checked});dirty=false;}
      stockAlerts?.refresh();message("Los cambios del catálogo se guardaron y publicaron correctamente.","success");
    }catch(err){message("No se publicó: "+err.message,"error");}
    finally{publishing=false;publishButton.disabled=false;$("adminMain").inert=false;$("logoutAdmin").disabled=false;}
  });
}
const refreshPublishedInventory=async()=>{
 if(dirty)throw Error("Hay cambios pendientes.");
 if(paged){if(!await resetPage())throw Error("No se pudo actualizar la página del inventario. Pulsa Actualizar inventario.");stockAlerts?.refresh();return;}
 const state=await window.EMILY_CLOUD.publicCatalog();
 if(!state.initialized||!Array.isArray(state.items))throw Error("No se pudo recargar el inventario.");
 items=validate(state.items);version=state.version;dirty=false;
 $("catalogDemoOnline").checked=state.demo;refreshCategories();render();
 stockAlerts?.refresh();message("Inventario publicado actualizado.","success");
};
if(online&&canOrders&&document.getElementById("ordersOpen")&&window.STORE_ORDERS_ADMIN){
 window.STORE_ORDERS_ADMIN.init({cloud:window.EMILY_CLOUD,hasChanges:()=>dirty,refreshInventory:refreshPublishedInventory});
}
if(online&&isAdmin&&window.STORE_ROLES)window.STORE_ROLES.init(window.EMILY_CLOUD);
if(online&&isAdmin&&window.STORE_QUOTES)window.STORE_QUOTES.init(window.EMILY_CLOUD,()=>dirty);
if(online&&isAdmin&&window.STORE_PROMOTIONS)window.STORE_PROMOTIONS.init(window.EMILY_CLOUD,()=>dirty);
if(online&&isAdmin&&window.STORE_ACTIVITY)window.STORE_ACTIVITY.init(window.EMILY_CLOUD);
if(online&&isAdmin&&window.STORE_OPERATIONS_RESET)window.STORE_OPERATIONS_RESET.init(window.EMILY_CLOUD,()=>dirty);
if(online&&isAdmin&&window.STORE_BACKUP)window.STORE_BACKUP.init(window.EMILY_CLOUD,()=>dirty);
if(online&&canCash&&window.STORE_CASH)window.STORE_CASH.init(window.EMILY_CLOUD,()=>dirty,refreshPublishedInventory);
if(online&&canCash&&window.STORE_POS)window.STORE_POS.init({cloud:window.EMILY_CLOUD,hasChanges:()=>dirty,refreshInventory:refreshPublishedInventory});
if(online&&isAdmin&&window.STORE_CRM)window.STORE_CRM.init(window.EMILY_CLOUD);
if(online&&isAdmin&&window.STORE_ANALYTICS)window.STORE_ANALYTICS.init(window.EMILY_CLOUD,()=>dirty);
if(online&&isAdmin&&window.STORE_FINANCE)window.STORE_FINANCE.init(window.EMILY_CLOUD,()=>dirty,refreshPublishedInventory);
if(online&&canInventory&&window.STORE_STOCK_ALERTS)stockAlerts=window.STORE_STOCK_ALERTS.init(window.EMILY_CLOUD,()=>dirty);
if(online&&isAdmin&&window.STORE_SUPPLIERS)window.STORE_SUPPLIERS.init(window.EMILY_CLOUD);
if(online&&isAdmin&&window.STORE_MANAGEMENT)window.STORE_MANAGEMENT.init(window.EMILY_CLOUD);
return {hasChanges:()=>dirty,discardChanges:()=>{dirty=false;}};
};
if(document.body.dataset.mode!=="online")window.EMILY_INIT_INVENTORY();
