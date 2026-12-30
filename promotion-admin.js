"use strict";
window.STORE_PROMOTIONS=(()=>{
 const $=id=>document.getElementById(id), money=x=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(x), states={active:"Activa",paused:"Pausada",expired:"Vencida",scheduled:"Programada"};
 function node(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;}
 const day=v=>typeof v==="string"?v.split("-").reverse().join("/"):"";
 function init(cloud,hasChanges){
  const dlg=$("promotionsDialog");if(!dlg||dlg.dataset.ready)return;dlg.dataset.ready="1";
  const form=$("promotionForm");let catalog=[],categories=[],searchGen=0,searchTimer=null,rows=[],offset=0,total=0,today="",editing=null,draftId=null,busy=false,demo=false;
  const status=(t,bad=false)=>{$("promotionStatus").textContent=t;$("promotionStatus").className="status "+(bad?"error":"");};
  function controls(){for(const el of dlg.querySelectorAll("input,select,button"))el.disabled=busy; $("promotionPrev").disabled=busy||offset===0;$("promotionNext").disabled=busy||offset+30>=total;$("promotionSave").disabled=busy||demo||!categories.length;}
  function targets(selected=""){
   const el=$("promotionTarget"),scope=$("promotionScope").value;
   el.replaceChildren(new Option("Selecciona…",""));
   const data=scope==="category"?categories.slice().sort().map(c=>[c,c]):catalog.map(p=>[p.id,p.nombre+" · "+p.id]).sort((a,b)=>a[1].localeCompare(b[1],"es"));
   for(const [v,t] of data)el.append(new Option(t,v));
   if(selected&&data.some(x=>x[0]===selected))el.value=selected;
   $("promotionProductSearchWrap").hidden=scope!=="product";preview();
  }
  function values(){
   const sc=$("promotionScope").value,tg=$("promotionTarget").value;
   return {name:$("promotionName").value.trim(),scope:sc,target:tg,product_name:sc==="product"?catalog.find(x=>x.id===tg)?.nombre:null,kind:$("promotionKind").value,value:Number($("promotionValue").value),starts:$("promotionStart").value,ends:$("promotionEnd").value,enabled:$("promotionEnabled").checked};
  }
  function preview(){
   const d=values();$("promotionValue").max=d.kind==="percent"?"99.99":"99999999.99";
   const list=catalog.filter(p=>d.scope==="product"?p.id===d.target:p.categoria===d.target);
   if(!d.target||!Number.isFinite(d.value)||d.value<=0){$("promotionPreview").textContent="Selecciona el alcance y el descuento para ver una vista previa.";return;}
   const prices=list.map(p=>({p,...window.EMILY_PROMO.effective(p,[{...d,id:"draft"}])})),valid=prices.filter(x=>x.rule);
   const el=$("promotionPreview");el.replaceChildren(node("strong",d.scope==="category"?"Muestra de "+list.length+" productos: "+valid.length+" con descuento válido.":valid.length+" de "+list.length+" productos reciben un descuento válido."));
   for(const x of valid.slice(0,3))el.append(node("p",x.p.nombre+": "+money(x.base)+" → "+money(x.price)));
   if(valid.length>3)el.append(node("small","Y "+(valid.length-3)+" más en esta muestra."));
   if(valid.length<list.length)el.append(node("p","Los productos sin descuento válido conservan su precio original."));
   el.append(node("small","Vista previa de esta regla; otras ofertas pueden dar un precio menor."));
  }
  function reset(){
   editing=null;draftId=crypto.randomUUID();form.reset();$("promotionHeading").textContent="Nueva promoción";$("promotionSave").textContent="Guardar promoción";
   $("promotionStart").value=today;$("promotionEnd").value=today;targets();
  }
  function display(){
   const list=$("promotionList");list.replaceChildren();$("promotionPage").textContent=total?(offset+1)+"–"+Math.min(offset+30,total)+" de "+total:"0 promociones";
   if(!rows.length)list.append(node("p","Aún no hay promociones registradas.","small-help"));
   for(const r of rows){
    const card=node("article",null,"promotion-row"),head=node("div",null,"promotion-row-head");
    head.append(node("h4",r.name),node("span",states[r.status]||r.status,"promotion-state "+r.status));
    card.append(head,node("p",(r.scope==="product"?(r.product_name||r.target)+" · "+r.target:r.target)+" · "+(r.kind==="percent"?r.value+"%":money(r.value)+" por unidad")),node("small",day(r.starts)+" – "+day(r.ends)));
    const buttons=node("div",null,"promotion-actions"),edit=node("button","Editar","secondary");edit.type="button";edit.onclick=async()=>{
     if(busy)return;
     if(r.scope==="product"&&!catalog.some(p=>p.id===r.target)){
      busy=true;controls();try{const exact=await cloud.catalogItems([r.target]);if(exact.length)catalog=[...exact,...catalog];else{status("El producto ya no está publicado.",true);return;}}catch(e){status(e.message,true);return;}finally{busy=false;controls();}
     }
     editing=r;draftId=r.id;$("promotionHeading").textContent="Editar promoción";$("promotionSave").textContent="Guardar cambios";$("promotionName").value=r.name;$("promotionScope").value=r.scope;targets(r.target);$("promotionKind").value=r.kind;$("promotionValue").value=r.value;$("promotionStart").value=r.starts;$("promotionEnd").value=r.ends;$("promotionEnabled").checked=r.enabled;preview();if(r.scope==="category")searchTargets(r.target);form.scrollIntoView({behavior:"smooth",block:"start"});
    };buttons.append(edit);
    if(r.enabled){const pause=node("button","Pausar","secondary");pause.type="button";pause.onclick=async()=>{if(busy||!confirm("¿Pausar la promoción "+r.name+"? Los precios volverán a calcularse sin esta oferta."))return;busy=true;controls();try{await cloud.promotionPause(r.id,r.revision);if(editing?.id===r.id)reset();await load(false,"Promoción pausada.");}catch(e){status(e.message,true);}finally{busy=false;controls();}};buttons.append(pause);}
    card.append(buttons);list.append(card);
   }
  }
  async function load(refreshCatalog=false,success="Promociones actualizadas."){
   busy=true;controls();status("Consultando promociones…");
   try{
    const result=await cloud.promotionList(offset);
    if(!result||!Array.isArray(result.rows)||!Number.isSafeInteger(result.total)||typeof result.today!=="string")throw Error("Respuesta de promociones inválida.");
    today=result.today;total=result.total;rows=result.rows;
    if(offset>=total&&offset>0){offset=0;return await load(refreshCatalog,success);}
    if(refreshCatalog){const [state,page]=await Promise.all([cloud.adminMeta(),cloud.adminPage({limit:60})]);if(!state.initialized)throw Error("Publica primero el catálogo.");catalog=page.items;categories=state.categories;demo=state.demo;reset();}
    display();status(demo?"Catálogo de ejemplo: publica el catálogo real antes de crear promociones.":success);
   }catch(e){status(e.message||"No se pudieron consultar promociones.",true);}
   finally{busy=false;controls();}
  }
  $("promotionsOpen").onclick=()=>{if(dlg.open)return;offset=0;dlg.showModal();load(true);};
  $("promotionsClose").onclick=()=>{if(!busy)dlg.close();};dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  async function searchTargets(category="",wanted=""){
   const g=++searchGen;try{
    const page=await cloud.adminPage({search:category?"":$("promotionProductSearch").value.trim(),category,limit:60});
    if(g!==searchGen||!dlg.open)return;
    if(category){catalog=page.items;preview();}
    else{const keep=catalog.find(p=>p.id===wanted);catalog=[...(keep?[keep]:[]),...page.items.filter(p=>p.id!==keep?.id)];targets(wanted);}
   }catch(e){if(g===searchGen)status(e.message,true);}
  }
  $("promotionProductSearch").oninput=()=>{clearTimeout(searchTimer);searchGen++;searchTimer=setTimeout(()=>searchTargets("",$("promotionTarget").value),250);};
  $("promotionScope").onchange=()=>{targets();if($("promotionScope").value==="product")searchTargets();};
  $("promotionTarget").onchange=()=>{if($("promotionScope").value==="category"&&$("promotionTarget").value)searchTargets($("promotionTarget").value);else preview();};form.addEventListener("input",preview);form.addEventListener("change",preview);
  $("promotionReset").onclick=()=>{if(!busy)reset();};$("promotionReload").onclick=()=>{if(!busy){offset=0;load(true);}};
  $("promotionPrev").onclick=()=>{if(!busy&&offset>0){offset-=30;load();}};$("promotionNext").onclick=()=>{if(!busy&&offset+30<total){offset+=30;load();}};
  form.onsubmit=async e=>{
   e.preventDefault();if(busy||demo||!form.reportValidity())return;
   if(hasChanges()){status("Publica o respalda los cambios pendientes del catálogo antes de crear una promoción.",true);return;}
   const d=values();
   if(d.name.length<3||!d.target||!d.starts||d.starts>d.ends||d.value<=0||d.kind==="percent"&&d.value>=100){status("Revisa los datos y las fechas.",true);return;}
   if(d.enabled&&!confirm("¿Guardar la promoción habilitada «"+d.name+"»? Se aplicará en las fechas indicadas a los precios de tienda y caja."))return;
   busy=true;controls();status("Guardando promoción…");
   try{const r=await cloud.promotionSave(draftId,editing?.revision||0,d);if(!r||r.id!==draftId)throw Error("No se pudo verificar el guardado. Actualiza antes de reintentar.");offset=0;reset();await load(false,"Promoción guardada. Los precios originales no cambiaron.");}
   catch(e){status(e.message+" Actualiza el listado antes de repetir si la respuesta fue incierta.",true);}finally{busy=false;controls();}
  };
 }
 return {init};
})();
