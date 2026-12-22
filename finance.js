"use strict";
window.STORE_FINANCE=(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),money=v=>Number(v||0).toLocaleString("en-US",{style:"currency",currency:"USD"}),today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const cats={alquiler:"Alquiler",servicios:"Servicios",transporte:"Transporte",publicidad:"Publicidad",personal:"Personal",empaques:"Empaques",otros:"Otros"};
 const code=id=>"COMP-"+String(id).padStart(6,"0"),poolLabel=(s,c)=>[s,c].filter(Boolean).join(" / ")||"Stock compartido";
 const metric=items=>items.map(([label,v])=>'<div><span>'+esc(label)+'</span><strong>'+esc(v)+'</strong></div>').join("");
 function init(cloud,hasChanges,refreshInventory){
  const modal=$("financeDialog");if(!modal||!cloud||modal.dataset.ready)return;modal.dataset.ready="1";
  const list=$("financeRows"),forms={purchase:$("financePurchaseForm"),expense:$("financeExpenseForm"),void:$("financeVoidForm")};
  let tab="purchases",offset=0,total=0,seq=0,receiptSeq=0,busy=false,loading=false,catalogLoading=false,demo=true,form=null,rows=new Map(),lines=[],products=[],catalogOffset=0,catalogTotal=0,term="",requestId=null,attempted=false,voidTarget=null;
  const status=(s,t="")=>{$("financeStatus").textContent=s;$("financeStatus").className="status "+t;};
  function controls(){
   $("financePrev").disabled=busy||loading||offset===0;$("financeNext").disabled=busy||loading||offset+30>=total;
   $("receiptPrev").disabled=busy||catalogLoading||catalogOffset===0;$("receiptNext").disabled=busy||catalogLoading||catalogOffset+30>=catalogTotal;
   $("receiptConfirm").disabled=busy||catalogLoading||!lines.length||demo;
   $("financeNewPurchase").disabled=busy||loading||demo;$("financeNewExpense").disabled=busy||loading||demo;
  }
  function setBusy(v){busy=v;modal.querySelectorAll("button,input,select,textarea").forEach(el=>{
   if(v){el.dataset.financeDisabled=String(el.disabled);el.disabled=true;}
   else if("financeDisabled" in el.dataset){el.disabled=el.dataset.financeDisabled==="true";delete el.dataset.financeDisabled;}
  });controls();}
  function clearForm(force=false){
   if(form&&!force&&!confirm(attempted?"Si la solicitud anterior no fue confirmada, verifica el historial antes de repetirla. ¿Cerrar este formulario?":"¿Descartar este formulario sin guardar?"))return false;
   form=null;attempted=false;requestId=null;voidTarget=null;lines=[];receiptSeq++;catalogLoading=false;Object.values(forms).forEach(el=>el.hidden=true);controls();return true;
  }
  function selectTab(t){
   if(busy||!clearForm())return;
   tab=t;offset=0;modal.querySelectorAll("[data-finance-tab]").forEach(b=>{b.className=b.dataset.financeTab===t?"primary":"secondary";b.setAttribute("aria-pressed",String(b.dataset.financeTab===t));});
   $("financeNewPurchase").hidden=t!=="purchases";$("financeNewExpense").hidden=t!=="expenses";$("financePagination").hidden=t==="summary";
   load();
  }
  function render(d){
   demo=Boolean(d.demo);const s=d.stats||{};
   const base=tab==="purchases"?[["Recepciones activas",s.purchase_count],["Mercadería recibida",money(s.purchases)]]:tab==="expenses"?[["Gastos activos",s.expense_count],["Gastos operativos",money(s.expenses)]]:[["Ventas del módulo",money(s.sales)],["Margen con costo conocido",money(s.known_profit)],["Gastos operativos",money(s.expenses)],["Resultado operativo parcial",money(s.known_result)],["Inversión en mercadería",money(s.purchases)],["Ventas sin costo registrado",money(s.unknown_sales)]];
   $("financeMetrics").innerHTML=metric(base);
   $("financeHelp").textContent=(demo?"Catálogo de demostración; los registros están deshabilitados. ":"")+(tab==="summary"?"El resultado parcial resta los gastos registrados del margen de ventas con costo conocido. No es utilidad neta ni flujo de caja. La compra de mercadería se muestra aparte; no se resta dos veces. "+Number(s.unknown_units||0)+" unidades vendidas sin costo conocido. No incluye impuestos ni ventas externas.":tab==="purchases"?"Las recepciones confirmadas suman stock al catálogo publicado.":"Los gastos operativos no modifican stock.");
   rows=new Map((d.rows||[]).map(r=>[String(r.id),r]));
   list.innerHTML=(d.rows||[]).map(r=>{
    const purchase=tab==="purchases",active=r.status!=="void",title=purchase?code(r.id):r.description;
    let details=purchase?'<details><summary>Ver artículos y costos</summary><ul>'+r.lines.map(l=>'<li>'+esc(l.name)+' · '+esc(poolLabel(l.size,l.color))+' · '+esc(l.qty)+' × '+money(l.unit_cost)+'<small>Stock: '+esc(l.before_stock)+' → '+esc(l.after_stock)+'</small></li>').join("")+'</ul><ul>'+r.cost_changes.map(c=>'<li>'+esc(c.sku)+': '+(c.changed?(c.old==null?"Sin costo":money(c.old))+' → '+money(c.new):c.reason==="unknown_existing_stock"?"Costo anterior desconocido; no actualizado":"Costo no actualizado")+'</li>').join("")+'</ul></details>':'';
    return '<article class="finance-record"><header><div><h3>'+esc(title)+'</h3><small>'+esc(purchase?r.received_date:r.expense_date)+' · '+esc(purchase?r.supplier_name||"Sin proveedor":cats[r.category]||r.category)+'</small></div><div><strong>'+money(purchase?r.total:r.amount)+'</strong> <span class="finance-tag '+(active?"":"void")+'">'+(active?(purchase?"Recibido":"Registrado"):"Anulado")+'</span></div></header>'+(r.reference?'<p>Referencia: '+esc(r.reference)+'</p>':'')+(r.notes?'<p>'+esc(r.notes)+'</p>':'')+details+(r.void_reason?'<small>Motivo: '+esc(r.void_reason)+'</small>':'')+(active&&!demo?(purchase&&!r.latest?'<small>Recepción histórica: no se puede revertir automáticamente porque hubo cambios posteriores.</small>':'<button type="button" class="secondary" data-finance-void="'+esc(r.id)+'">Anular '+(purchase?"recepción":"gasto")+'</button>'):'')+'</article>';
   }).join("");
   if(!list.innerHTML&&tab!=="summary")list.textContent="No hay registros para este período.";
   $("financePage").textContent=total?((offset+1)+"–"+Math.min(offset+30,total)+" de "+total):"0 registros";
  }
  async function load(message=""){
   if(busy)return;const g=++seq,t=tab;loading=true;status("Cargando…");controls();
   try{let from=$("financeFrom").value,to=$("financeTo").value;if(!from||!to||from>to)throw Error("Revisa las fechas del período.");
    const d=await cloud.financeList(t,from,to,offset);if(g!==seq||!modal.open)return;
    total=Number(d.total)||0;if(offset&&offset>=total){offset=Math.floor(Math.max(0,total-1)/30)*30;return load(message);}
    render(d);status(message||"Registros actualizados.",message?"ok":"");
   }catch(e){if(g===seq){list.textContent="";$("financeMetrics").textContent="";status(e.message||"No se pudo consultar.","error");}}
   finally{if(g===seq){loading=false;controls();}}
  }
  function showForm(t){
   if(busy||!clearForm())return;form=t;requestId=crypto.randomUUID();forms[t].hidden=false;status("");
   if(t==="purchase"){$("receiptDate").value=today();$("receiptSupplier").innerHTML='<option value="">Sin proveedor registrado</option>';$("receiptReference").value=$("receiptNotes").value=$("receiptSearch").value=$("receiptCost").value="";$("receiptQty").value="1";$("receiptUpdateCost").checked=true;catalogOffset=0;term="";renderLines();loadCatalog();}
   else if(t==="expense"){forms.expense.reset();$("expenseDate").value=today();}
   return true;
  }
  function productChanged(){
   const p=products[Number($("receiptProduct").value)];const chosen=$("receiptProduct").value!==""&&p;
   $("receiptPool").innerHTML='<option value="">Seleccionar combinación</option>'+(chosen?p.pools.map((v,i)=>'<option value="'+i+'">'+esc(poolLabel(v.size,v.color))+' · '+esc(v.units)+' disponibles</option>').join(""):"");
   if(chosen&&p.pools.length===1)$("receiptPool").value="0";
  }
  async function loadCatalog(){
   if(busy||form!=="purchase")return;const g=++receiptSeq;catalogLoading=true;controls();
   $("receiptProduct").innerHTML='<option value="">Cargando…</option>';productChanged();
   try{const d=await cloud.receiptCatalog(term,catalogOffset);if(g!==receiptSeq||form!=="purchase")return;
    products=d.products||[];catalogTotal=Number(d.total)||0;demo=Boolean(d.demo);
    const prev=$("receiptSupplier").value;$("receiptSupplier").innerHTML='<option value="">Sin proveedor registrado</option>'+d.suppliers.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("");if(d.suppliers.some(s=>String(s.id)===prev))$("receiptSupplier").value=prev;
    $("receiptProduct").innerHTML='<option value="">Seleccionar producto</option>'+products.map((p,i)=>'<option value="'+i+'">'+esc(p.sku)+' · '+esc(p.name)+'</option>').join("");productChanged();$("receiptResults").textContent=catalogTotal?((catalogOffset+1)+"–"+Math.min(catalogOffset+30,catalogTotal)+" de "+catalogTotal+" productos"):"No hay productos.";
   }catch(e){if(g===receiptSeq){products=[];status(e.message||"No se pudo cargar catálogo.","error");$("receiptProduct").innerHTML='<option value="">No disponible</option>';}}
   finally{if(g===receiptSeq){catalogLoading=false;controls();}}
  }
  function renderLines(){
   $("receiptLines").innerHTML=lines.map((l,i)=>'<div class="finance-line"><div><strong>'+esc(l.name)+'</strong><small>'+esc(l.sku)+' · '+esc(poolLabel(l.size,l.color))+' · '+esc(l.qty)+' × '+money(l.unit_cost)+'</small></div><strong>'+money(l.qty*l.unit_cost)+'</strong><button type="button" class="secondary" data-remove-line="'+i+'" aria-label="Quitar artículo">×</button></div>').join("");
   $("receiptTotal").textContent=money(lines.reduce((t,l)=>t+l.qty*l.unit_cost,0));controls();
  }
  async function mutate(fn,stock,success){
   if(busy)return;if(stock&&hasChanges()){status("Primero publica o descarta los cambios pendientes del catálogo.","error");return;}
   attempted=true;setBusy(true);status("Guardando…");
   let msg="";
   try{const result=await fn();msg=success(result);clearForm(true);
    if(stock)try{await refreshInventory();}catch(e){msg+=" No se pudo recargar el inventario: actualiza la página antes de editar.";}
   }catch(e){status((e.message||"No se pudo confirmar el registro.")+" Si no hubo respuesta, reintenta este formulario sin cambiar los datos o revisa el historial.","error");}
   finally{setBusy(false);}
   if(msg){offset=0;await load(msg);}
  }
  $("financeOpen").onclick=()=>{if(modal.open)return;for(const id of ["receiptDate","expenseDate"]){$(id).min="2000-01-01";$(id).max=today();}$("financeTo").value=today();$("financeFrom").value=today().slice(0,7)+"-01";modal.showModal();selectTab("purchases");};
  const close=()=>{if(!busy&&clearForm()){seq++;modal.close();}};$("financeClose").onclick=close;modal.addEventListener("cancel",e=>{e.preventDefault();close();});
  modal.querySelectorAll("[data-finance-tab]").forEach(b=>b.onclick=()=>selectTab(b.dataset.financeTab));
  $("financeFilter").onsubmit=e=>{e.preventDefault();if(!busy){offset=0;load();}};
  $("financePrev").onclick=()=>{offset=Math.max(0,offset-30);load();};$("financeNext").onclick=()=>{offset+=30;load();};
  $("financeNewPurchase").onclick=()=>showForm("purchase");$("financeNewExpense").onclick=()=>showForm("expense");
  for(const id of ["receiptCancel","expenseCancel","financeVoidCancel"])$(id).onclick=()=>{if(!busy)clearForm();};
  $("receiptSearchForm").onsubmit=e=>{e.preventDefault();term=$("receiptSearch").value.trim();catalogOffset=0;loadCatalog();};
  $("receiptPrev").onclick=()=>{catalogOffset=Math.max(0,catalogOffset-30);loadCatalog();};$("receiptNext").onclick=()=>{catalogOffset+=30;loadCatalog();};$("receiptProduct").onchange=productChanged;
  $("receiptAddForm").onsubmit=e=>{e.preventDefault();const p=products[Number($("receiptProduct").value)],pool=p?.pools[Number($("receiptPool").value)],qty=Number($("receiptQty").value),cost=Number($("receiptCost").value);
   if($("receiptProduct").value===""||$("receiptPool").value===""||!p||!pool||!Number.isInteger(qty)||qty<1||$("receiptCost").value===""||!Number.isFinite(cost)||cost<0)return;
   if(lines.length>=100||lines.some(l=>l.sku===p.sku&&l.size===pool.size&&l.color===pool.color)){status("Combina las cantidades de la misma talla/color en una línea (máximo 100 líneas).","error");return;}
   lines.push({sku:p.sku,name:p.name,size:pool.size,color:pool.color,qty,unit_cost:cost});renderLines();$("receiptQty").value="1";$("receiptCost").value="";status("Artículo añadido.");
  };
  $("receiptLines").onclick=e=>{const b=e.target.closest("[data-remove-line]");if(b&&!busy){lines.splice(Number(b.dataset.removeLine),1);renderLines();}};
  $("receiptConfirm").onclick=()=>{if(!lines.length||!$("receiptDate").reportValidity())return;
   const body={p_request:requestId,p_date:$("receiptDate").value,p_supplier:$("receiptSupplier").value?Number($("receiptSupplier").value):null,p_reference:$("receiptReference").value,p_notes:$("receiptNotes").value,p_lines:lines.map(l=>({...l})),p_update_cost:$("receiptUpdateCost").checked};
   if(confirm("¿Confirmar la recepción por "+$("receiptTotal").textContent+" y sumar las unidades al inventario?"))mutate(()=>cloud.receivePurchase(body),true,r=>r.status==="void"?"Esta solicitud ya fue anulada.":code(r.id)+" registrada. Existencias actualizadas.");
  };
  forms.expense.onsubmit=e=>{e.preventDefault();const body={p_request:requestId,p_date:$("expenseDate").value,p_category:$("expenseCategory").value,p_description:$("expenseDescription").value,p_reference:$("expenseReference").value,p_amount:Number($("expenseAmount").value)};mutate(()=>cloud.expenseSave(body),false,r=>r.status==="void"?"Esta solicitud ya fue anulada.":"Gasto registrado.");};
  list.onclick=e=>{const b=e.target.closest("[data-finance-void]");if(!b||busy)return;const r=rows.get(b.dataset.financeVoid);if(!r||!showForm("void"))return;
   voidTarget={id:r.id,purchase:tab==="purchases"};$("financeVoidTitle").textContent=voidTarget.purchase?"Anular "+code(r.id):"Anular gasto";$("financeVoidReason").value="";$("financeVoidHelp").textContent=voidTarget.purchase?"Solo si no hubo cambios posteriores: se revertirán las unidades y los costos actualizados por esta recepción.":"Se conservará el historial y se excluirá el gasto del resumen.";forms.void.scrollIntoView({block:"nearest"});
  };
  forms.void.onsubmit=e=>{e.preventDefault();if(!voidTarget)return;const v={...voidTarget},reason=$("financeVoidReason").value.trim();if(reason)mutate(()=>v.purchase?cloud.voidPurchase(v.id,reason):cloud.expenseVoid(v.id,reason),v.purchase,()=>v.purchase?"Recepción anulada. Inventario actualizado.":"Gasto anulado.");};
 }
 return {init};
})();
