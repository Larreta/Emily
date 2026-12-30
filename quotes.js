"use strict";
window.STORE_QUOTES=(()=>{
 const $=id=>document.getElementById(id),S=window.STOCK, money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n), fmtDate=s=>String(s||"").slice(0,10).split("-").reverse().join("/");
 const reference=(prefix,id)=>prefix+"-"+String(id).padStart(6,"0"), number=id=>reference("COT",id), order=id=>reference("PED",id);
 const labels={open:"Vigente",expired:"Vencida",cancelled:"Cancelada",converted:"Convertida en pedido"};
 const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,fn,cls="secondary")=>{const b=node("button",text,cls);b.type="button";b.onclick=fn;return b;};
 const addDate=(s,n)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 function init(cloud,hasChanges){
  const dlg=$("quotesDialog");if(!dlg||dlg.dataset.ready)return;dlg.dataset.ready="1";
  const form=$("quoteForm");let items=[],rules=[],draft=[],requestId=null,offset=0,total=0,today="",busy=false,ready=false,rows=[],selected=null,searchGen=0,searchTimer=null,searching=false;
  const msg=(s,bad=false)=>{$("quoteStatus").textContent=s;$("quoteStatus").className="status "+(bad?"error":"");};
  const draftSum=()=>draft.reduce((n,x)=>n+Math.round(x.unit_price*100)*x.qty,0)/100;
  const effective=p=>window.EMILY_PROMO.effective(p,rules);
  const getProduct=()=>items.find(x=>x.id===$("quoteProduct").value);
  function controls(){
   for(const el of dlg.querySelectorAll("button,input,select,textarea"))el.disabled=busy;
   $("quotePrev").disabled=busy||offset===0;$("quoteNext").disabled=busy||offset+25>=total;
   $("quoteSave").disabled=busy||searching||!ready||!draft.length;$("quoteAdd").disabled=busy||searching||!ready||!getProduct();
   $("quoteConvert").disabled=busy||!selected||selected.status!=="open";
   $("quoteCancel").disabled=busy||!selected||!["open","expired"].includes(selected.status);
  }
  function show(which){$("quoteEditor").hidden=which!=="editor";$("quoteHistory").hidden=which!=="editor";$("quoteDetail").hidden=which!=="detail";}
  function variants(){
   const p=getProduct();$("quoteSize").replaceChildren();$("quoteColor").replaceChildren();
   if(p){for(const size of S.sizes(p))$("quoteSize").append(new Option(size,size));for(const color of S.colors(p))$("quoteColor").append(new Option(color,color));}
   available();controls();
  }
  function available(){
   const p=getProduct(),s=$("quoteSize").value,c=$("quoteColor").value;
   $("quoteAvailable").textContent=p?"Disponibles: "+S.remaining(p,draft,s,c)+" · "+money(effective(p).price)+(effective(p).rule?" · "+effective(p).rule.name:""):"Selecciona un producto del catálogo.";
  }
  async function search(){
   const raw=$("quoteSearchProduct").value.trim(),old=$("quoteProduct").value,g=++searchGen;
   searching=true;$("quoteMatches").textContent="Buscando productos…";controls();
   try{
    const page=await cloud.adminPage({search:raw,limit:60});
    if(g!==searchGen||!dlg.open)return;
    items=page.items;const el=$("quoteProduct");el.replaceChildren(new Option("Selecciona un producto",""));
    for(const p of items)el.append(new Option(p.nombre+" · "+p.id+" · "+money(effective(p).price),p.id));
    if(items.some(x=>x.id===old))el.value=old;else if(items.length===1)el.value=items[0].id;
    $("quoteMatches").textContent=items.length+(items.length===1?" producto":" productos")+(page.next!==null?" · escribe una referencia o nombre para reducir resultados":"");
    variants();
   }catch(err){if(g===searchGen){items=[];$("quoteProduct").replaceChildren(new Option("No disponible",""));variants();$("quoteMatches").textContent=err.message;}}
   finally{if(g===searchGen){searching=false;controls();}}
  }
  function renderDraft(){
   const list=$("quoteCart");list.replaceChildren();
   if(!draft.length)list.append(node("p","Agrega productos de la cotización.","small-help"));
   draft.forEach((x,i)=>{
    const row=node("div",null,"quote-line"),left=node("div"),right=node("div",null,"quote-line-right");
    left.append(node("strong",x.name),node("small",x.id+" · "+x.size+" / "+x.color),node("small",x.qty+" × "+money(x.unit_price)));
    right.append(node("strong",money(x.unit_price*x.qty)),button("Quitar",()=>{if(!busy){draft.splice(i,1);renderDraft();}}));
    row.append(left,right);list.append(row);
   });
   $("quoteTotal").textContent=money(draftSum());available();controls();
  }
  function delivery(){const send=$("quoteDelivery").value==="Envío a domicilio";$("quoteAddressLabel").hidden=!send;$("quoteAddress").required=send;if(!send)$("quoteAddress").value="";}
  function reset(){
   requestId=crypto.randomUUID();selected=null;draft=[];form.reset();$("quoteValidUntil").min=today;$("quoteValidUntil").max=addDate(today,30);$("quoteValidUntil").value=addDate(today,7);
   delivery();search();renderDraft();show("editor");
  }
  function customer(){return {name:$("quoteName").value.trim(),phone:$("quotePhone").value.trim(),email:$("quoteEmail").value.trim(),city:$("quoteCity").value.trim(),delivery:$("quoteDelivery").value,address:$("quoteAddress").value.trim(),notes:$("quoteNotes").value.trim(),consent:$("quoteConsent").checked};}
  function hasDraft(){return draft.length||$("quoteName").value.trim()||$("quoteEmail").value.trim()||$("quotePhone").value.trim()||$("quoteNotes").value.trim();}
  function drawRows(){
   const list=$("quoteList");list.replaceChildren();
   if(!rows.length)list.append(node("p","No hay cotizaciones con estos filtros.","small-help"));
   rows.forEach(q=>{
    const card=node("article",null,"quote-row"),head=node("div",null,"quote-row-head"),left=node("div"),right=node("div",null,"quote-line-right");
    left.append(node("strong",number(q.id)),node("p",q.customer.name+" · Hasta "+fmtDate(q.valid_until)));
    right.append(node("strong",money(q.total)),node("span",labels[q.status]||q.status,"quote-state "+q.status));
    head.append(left,right);card.append(head,button("Ver cotización",()=>openDetail(q)));list.append(card);
   });
   $("quotePage").textContent=total?(offset+1)+"–"+Math.min(total,offset+25)+" de "+total:"0 cotizaciones";
  }
  async function load(refresh=false,success="Cotizaciones actualizadas."){
   busy=true;controls();msg("Consultando cotizaciones…");if(refresh)ready=false;
   try{
    const response=await cloud.quoteList($("quoteFilter").value,$("quoteFilterSearch").value.trim(),offset);
    if(!response||!Array.isArray(response.rows)||!Number.isSafeInteger(response.total)||!/^\d{4}-\d{2}-\d{2}$/.test(response.today))throw Error("Respuesta de cotizaciones inválida.");
    today=response.today;total=response.total;rows=response.rows;drawRows();
    if(offset>=total&&offset>0){offset=0;return await load(refresh,success);}
    if(refresh){
     const [state,offers]=await Promise.all([cloud.catalogState(),cloud.publicPromotions()]);
     if(!state.initialized||!Array.isArray(offers))throw Error("Catálogo no disponible.");
     items=[];rules=offers;ready=!state.demo;
     if(!requestId)reset();else{search();renderDraft();}
     $("quoteValidUntil").min=today;$("quoteValidUntil").max=addDate(today,30);
     if(!ready){msg("Publica el catálogo real antes de crear cotizaciones.",true);return;}
    }
    msg(success);
   }catch(e){msg(e.message||"No se pudieron consultar las cotizaciones.",true);}
   finally{busy=false;controls();}
  }
  function quoteText(q){
   const c=q.customer,parts=["EMILY · COTIZACIÓN "+number(q.id),"Estado: "+(labels[q.status]||q.status),"Cliente: "+c.name,"Vigente hasta: "+fmtDate(q.valid_until),""];
   for(const x of q.lines)parts.push(x.name+" ("+x.id+" · "+x.size+" / "+x.color+") · "+x.qty+" × "+money(x.unit_price)+" = "+money(x.qty*x.unit_price));
   parts.push("","Total de productos: "+money(q.total),"Entrega: "+c.delivery+" · "+c.city);
   if(q.order_id)parts.push("Pedido relacionado: "+order(q.order_id));
   parts.push("No incluye costos de envío. Sujeta a verificación de precio y disponibilidad al aceptar. No es una factura ni reserva de stock.");
   return parts.join("\n");
  }
  function openDetail(q){
   if(busy)return;
   selected=q;show("detail");const box=$("quotePrintContent");box.replaceChildren();
   const h=node("div",null,"quote-ticket-head");h.append(node("div","Emily","quote-brand"),node("h3","Cotización "+number(q.id)),node("p",labels[q.status]||q.status,"quote-state "+q.status));box.append(h);
   const facts=node("dl",null,"quote-facts");
   for(const [k,v] of [["Cliente",q.customer.name],["Fecha de emisión",new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeZone:"America/Guayaquil"}).format(new Date(q.created_at))],["Vigencia hasta",fmtDate(q.valid_until)],["Entrega",q.customer.delivery+" · "+q.customer.city]])facts.append(node("dt",k),node("dd",v));
   if(q.order_id)facts.append(node("dt","Pedido relacionado"),node("dd",order(q.order_id)));box.append(facts);
   const list=node("div",null,"quote-ticket-lines");for(const x of q.lines){const r=node("div",null,"quote-line"),l=node("div"),right=node("div",null,"quote-line-right");l.append(node("strong",x.name),node("small",x.id+" · "+x.size+" / "+x.color),node("small",x.qty+" × "+money(x.unit_price)));if(x.promotion_name)l.append(node("small",x.promotion_name+" · Precio original "+money(x.base_price)));right.append(node("strong",money(x.qty*x.unit_price)));r.append(l,right);list.append(r);}box.append(list);
   const footer=node("div",null,"quote-ticket-total");footer.append(node("span","Total de productos"),node("strong",money(q.total)));box.append(footer,node("p","No incluye costos de envío. Sujeta a verificación de precio y disponibilidad al aceptar. No es una factura ni reserva de stock.","small-help"));
   $("quoteShareText").value=quoteText(q);$("quoteShareText").hidden=true;controls();msg("Cotización "+number(q.id)+".");
  }
  $("quotesOpen").onclick=()=>{if(dlg.open)return;dlg.showModal();show("editor");offset=0;load(true);};
  $("quotesClose").onclick=()=>{if(!busy)dlg.close();};dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  $("quoteSearchProduct").oninput=()=>{searchGen++;clearTimeout(searchTimer);searching=true;controls();searchTimer=setTimeout(search,250);};$("quoteProduct").onchange=variants;$("quoteSize").onchange=available;$("quoteColor").onchange=available;$("quoteDelivery").onchange=delivery;
  $("quoteAdd").onclick=()=>{
   if(busy||searching||!ready)return;const p=getProduct(),size=$("quoteSize").value,color=$("quoteColor").value,qty=Number($("quoteQuantity").value);
   if(!p||!Number.isSafeInteger(qty)||qty<1||qty>99||qty>S.remaining(p,draft,size,color))return msg("Revisa la variante y cantidad disponible.",true);
   const price=effective(p).price,same=draft.find(x=>x.id===p.id&&x.size===size&&x.color===color);
   if(same){if(same.qty+qty>99||same.unit_price!==price)return msg("Cantidad máxima 99 o precio cambiado. Quita la línea y agrégala nuevamente.",true);same.qty+=qty;}
   else{if(draft.length>=100)return msg("Máximo 100 líneas por cotización.",true);draft.push({id:p.id,name:p.nombre,size,color,qty,unit_price:price});}
   $("quoteQuantity").value="1";renderDraft();msg("Artículo agregado.");
  };
  $("quoteReset").onclick=()=>{if(!busy&&(!hasDraft()||confirm("¿Limpiar el borrador? Si un guardado falló, revisa primero el historial."))){reset();msg("Nuevo borrador.");}};
  $("quoteRefresh").onclick=()=>{if(!busy){offset=0;load(true);}};
  $("quoteSearchForm").onsubmit=e=>{e.preventDefault();if(!busy){offset=0;load();}};
  $("quotePrev").onclick=()=>{if(!busy&&offset>0){offset-=25;load();}};$("quoteNext").onclick=()=>{if(!busy&&offset+25<total){offset+=25;load();}};
  form.onsubmit=async e=>{
   e.preventDefault();if(busy||searching||!ready||!draft.length||!form.reportValidity())return;
   if(hasChanges())return msg("Publica o respalda primero los cambios pendientes del inventario.",true);
   const cust=customer(),until=$("quoteValidUntil").value;
   if(!cust.consent||!cust.name||!cust.city||until<today||until>addDate(today,30))return msg("Comprueba datos del cliente, autorización y vigencia.",true);
   busy=true;controls();let checked;
   try{const [fresh,offers]=await Promise.all([cloud.catalogItems(draft.map(x=>x.id)),cloud.publicPromotions()]);rules=offers;checked=fresh;}
   catch(err){return msg("No se pudieron verificar los productos: "+err.message,true);}
   finally{busy=false;controls();}
   if(draft.some(x=>{const p=checked.find(y=>y.id===x.id);return !p||p.nombre!==x.name||effective(p).price!==x.unit_price;}))return msg("El precio o producto cambió. Quita las líneas afectadas y agrégalas nuevamente.",true);
   if(!confirm("¿Guardar la cotización por "+money(draftSum())+"? No reserva ni descuenta inventario."))return;
   busy=true;controls();msg("Guardando cotización…");
   try{
    const response=await cloud.quoteSave(requestId,cust,draft,until);
    if(!response||!response.id||Number(response.total)!==draftSum())throw Error("No se pudo comprobar el guardado.");
    const id=response.id;reset();offset=0;$("quoteFilter").value="all";$("quoteFilterSearch").value="";
    await load(false,"Cotización "+number(id)+" guardada.");const q=rows.find(x=>String(x.id)===String(id));if(q)openDetail(q);
   }catch(e){msg(e.message+" Si la respuesta fue incierta, consulta el historial o reintenta con el mismo borrador.",true);}
   finally{busy=false;controls();}
  };
  $("quoteBack").onclick=()=>{if(!busy){selected=null;show("editor");msg("Cotizaciones actualizadas.");controls();}};
  $("quotePrint").onclick=()=>{if(selected&&!busy)window.print();};
  $("quoteCopy").onclick=async()=>{if(!selected||busy)return;try{await navigator.clipboard.writeText(quoteText(selected));msg("Texto copiado. Pégalo en WhatsApp o correo.");}catch{$("quoteShareText").hidden=false;$("quoteShareText").focus();$("quoteShareText").select();msg("Selecciona y copia el texto manualmente.");}};
  async function act(action){
   if(busy||!selected)return;const q=selected;if(action==="convert"&&hasChanges())return msg("Publica o respalda primero los cambios pendientes del inventario.",true);
   if(!confirm(action==="convert"?"¿Convertir "+number(q.id)+" en un pedido pendiente? Solo confirma la venta desde Pedidos y ventas una vez acordada.":"¿Cancelar "+number(q.id)+"? No se modificará el stock."))return;
   busy=true;controls();msg(action==="convert"?"Creando pedido pendiente…":"Cancelando cotización…");
   try{
    const r=await cloud.quoteAction(q.id,q.revision,action);
    if(!r||String(r.id)!==String(q.id)||r.status!==(action==="convert"?"converted":"cancelled")||(action==="convert"&&!r.order_id))throw Error("No se pudo comprobar la operación.");
    offset=0;$("quoteFilter").value="all";$("quoteFilterSearch").value="";await load();
    const updated=rows.find(x=>String(x.id)===String(q.id));if(updated)openDetail(updated);else{selected=null;show("editor");}
    msg(action==="convert"?"Pedido pendiente "+order(r.order_id)+" creado. No se descontó stock.":"Cotización cancelada. No se modificó inventario.");
   }catch(e){msg(e.message+" Actualiza el historial antes de repetir si el resultado fue incierto.",true);}
   finally{busy=false;controls();}
  }
  $("quoteConvert").onclick=()=>act("convert");$("quoteCancel").onclick=()=>act("cancel");
 }
 return {init};
})();
