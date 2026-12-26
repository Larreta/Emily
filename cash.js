"use strict";
window.STORE_CASH=(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
 const money=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(v)||0),decimal=window.EMILY_MOBILE.amount,cents=v=>Math.round(decimal(v)*100);
 const date=v=>v?new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(v)):"";
 const number=id=>"CAJ-"+String(id).padStart(6,"0"),ped=id=>"PED-"+String(id).padStart(6,"0");
 const legacyKey="emily_cash_pending_v9",methods={cash:"Efectivo",transfer:"Transferencia",card:"Tarjeta",other:"Otro"},kinds={sale:"Venta",refund:"Devolución",deposit:"Ingreso manual",withdraw:"Retiro manual"};
 const config={
  open:["Abrir caja","Efectivo inicial (USD)","Cuenta únicamente el dinero físico con el que comienza este turno."],
  deposit:["Registrar ingreso","Efectivo ingresado (USD)","Registra únicamente dinero físico que entra a la caja. No contabilices otra vez una venta del punto de venta."],
  withdraw:["Registrar retiro","Efectivo retirado (USD)","Registra únicamente dinero físico que sale de la caja. Si es un gasto, su registro contable se hace por separado."],
  close:["Arqueo y cierre","Efectivo contado (USD)","Cuenta todo el efectivo físico presente, incluido el fondo inicial. Los otros métodos de pago se muestran por separado."]
 };
 function init(cloud,hasChanges=()=>false,refreshInventory=async()=>{}){
  const dlg=$("cashDialog");if(!dlg||dlg.dataset.ready)return;dlg.dataset.ready="true";
  // Pending local operations belong to the authenticated account, not another employee.
  const key=legacyKey+":"+(cloud.accountId?.()||"legacy");
  try{
   if(cloud.accessRole?.()==="admin"&&sessionStorage.getItem(legacyKey)&&!sessionStorage.getItem(key)){
    sessionStorage.setItem(key,sessionStorage.getItem(legacyKey));sessionStorage.removeItem(legacyKey);
   }
  }catch{}

  const sessionKey=key+":"+(cloud.accountId?.()||"legacy");try{if(cloud.accessRole?.()==="admin"&&!sessionStorage.getItem(sessionKey)&&sessionStorage.getItem(key)){sessionStorage.setItem(sessionKey,sessionStorage.getItem(key));sessionStorage.removeItem(key);}}catch{}
  let detailShift=null;const admin=()=>cloud.accessRole?.()==="admin";
  let active=null,history=[],historyOffset=0,historyTotal=0,detailId=null,entryOffset=0,entryTotal=0,mode=null,formShift=null,formRevision=null,formExpected=0,pending=null,busy=false,loading=false,loaded=false,gen=0;
  const status=(v,kind="")=>{$("cashStatus").textContent=v;$("cashStatus").className="status "+kind;};
  const card=(label,value)=>'<div class="cash-metric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
  const diffText=v=>v===0?"Sin diferencia":v>0?"Sobrante: "+money(v):"Faltante: "+money(-v);
  function breakdown(s){
   const rows=Object.keys(methods).map(k=>'<tr><th scope="row">'+methods[k]+'</th><td>'+money(s[k+"_sales"])+'</td><td>'+money(s[k+"_refunds"])+'</td><td>'+money((cents(s[k+"_sales"])-cents(s[k+"_refunds"]))/100)+'</td></tr>').join("");
   return '<div class="cash-table-scroll"><table class="cash-table"><thead><tr><th>Método</th><th>Ventas</th><th>Dev.</th><th>Neto</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }
  function details(s,report=false){
   const closed=s.status==="closed";
   return '<section class="cash-panel"><div class="cash-head"><div><h3>'+esc(number(s.id))+'</h3><p class="small-help">Apertura: '+esc(date(s.opened_at))+'</p>'+(closed?'<p class="small-help">Cierre: '+esc(date(s.closed_at))+'</p>':"")+'</div><span class="cash-tag '+(closed?"closed":"open")+'">'+(closed?"Cerrada":"Abierta")+'</span></div><div class="cash-expected"><span>Efectivo esperado</span><strong>'+money(s.expected)+'</strong></div><div class="cash-grid">'+card("Fondo inicial",money(s.opening))+card("Ventas en efectivo",money(s.cash_sales))+card("Dev. en efectivo",money(s.cash_refunds))+card("Ingresos manuales",money(s.deposits))+card("Retiros manuales",money(s.withdrawals))+card("Ventas registradas",String(s.sales_count))+'</div>'+
   (closed?'<div class="cash-grid cash-closing">'+card("Efectivo contado",money(s.counted))+card("Diferencia",diffText(Number(s.difference)))+'</div>':"")+
   (s.opening_note?'<p class="small-help">Observación de apertura: '+esc(s.opening_note)+'</p>':"")+(closed&&s.close_note?'<p class="small-help">Observación de cierre: '+esc(s.close_note)+'</p>':"")+
   '<h4>Ventas y devoluciones del turno</h4>'+breakdown(s)+'<p class="small-help">Solo las operaciones en efectivo afectan el saldo físico. Los métodos restantes son importes registrados, no conciliación bancaria.'+(report?" Comprobante interno de control de caja.":"")+'</p></section>';
  }
  function lock(){
   const disabled=busy||loading||!!pending||!loaded;
   $("cashStart").hidden=!!active;$("cashDeposit").hidden=$("cashWithdraw").hidden=$("cashCount").hidden=$("cashCurrentDetails").hidden=!active;
   for(const b of $("cashControls").querySelectorAll("button"))b.disabled=disabled;
   for(const e of $("cashForm").querySelectorAll("input,textarea,button"))e.disabled=disabled;
   $("cashClose").disabled=busy;$("cashArchiveSubmit").disabled=disabled;$("cashArchiveToggle").disabled=disabled;$("cashTestHistory").disabled=busy||loading||!!pending;$("cashTestHistory").hidden=!admin();$("cashGoPos").disabled=busy||!!pending;$("cashReload").disabled=busy||loading;
   $("cashRecovery").hidden=!pending;$("cashRetry").disabled=busy||loading;
  }
  function render(){
   $("cashActive").innerHTML=active?details(active):'<div class="cash-panel"><strong>Caja cerrada</strong><p class="small-help">Abre un turno antes de registrar ventas o devoluciones en el punto de venta.</p></div>';
   $("cashHistory").innerHTML=history.map((s,i)=>'<div class="cash-line"><div><strong>'+esc(number(s.id))+' · '+money(s.expected)+'</strong><small>'+esc(date(s.closed_at))+' · '+esc(diffText(Number(s.difference)))+'</small></div><button class="secondary" type="button" data-cash-history="'+i+'">Ver cierre</button></div>').join("")||'<p class="small-help">No hay cierres registrados.</p>';
   $("cashPage").textContent=historyTotal?(historyOffset+1)+"–"+Math.min(historyOffset+15,historyTotal)+" de "+historyTotal:"0 cierres";
   $("cashPrev").disabled=!historyOffset;$("cashNext").disabled=historyOffset+15>=historyTotal;lock();
  }
  async function load(keep=false){
   const g=++gen;loading=true;loaded=false;lock();if(!keep)status("Consultando caja…");
   try{const r=await cloud.cashDashboard(historyOffset);if(g!==gen)return;if(!r||!Array.isArray(r.history))throw Error("Respuesta de caja inválida.");
    active=r.active?.status==="open"?r.active:null;history=r.history;historyTotal=Number(r.total)||0;loaded=true;
    if(!keep)status(pending?"Reintenta la operación pendiente.":"Caja actualizada.",pending?"error":"success");
   }catch(e){if(g===gen){active=null;history=[];historyTotal=0;status(e.message,"error");}}
   finally{if(g===gen){loading=false;render();}}
  }
  function closeForm(){mode=null;formShift=formRevision=null;$("cashForm").hidden=true;}
  function diff(){
   if(mode!=="close")return;
   const raw=$("cashAmount").value,delta=(cents(raw)-cents(formExpected))/100;
   $("cashDifference").textContent=raw&&Number.isFinite(delta)?diffText(delta):"Ingresa el efectivo contado (ej. 12,50).";
   $("cashReason").required=!!raw&&Number.isFinite(delta)&&delta!==0;
  }
  function edit(k){
   if(busy||loading||pending||!loaded||!config[k]||(k==="open"?!!active:!active))return;
   mode=k;formShift=active?.id??null;formRevision=active?.revision??null;formExpected=Number(active?.expected||0);
   const [title,label,help]=config[k];$("cashFormTitle").textContent=title;$("cashAmountLabel").textContent=label;$("cashFormHelp").textContent=help;
   $("cashAmount").value="";$("cashAmount").min=["deposit","withdraw"].includes(k)?".01":"0";$("cashReason").value="";$("cashReason").required=["deposit","withdraw"].includes(k);$("cashDifference").hidden=k!=="close";$("cashForm").hidden=false;diff();$("cashAmount").focus();$("cashForm").scrollIntoView({block:"start",behavior:"auto"});
  }
  function forget(){pending=null;try{sessionStorage.removeItem(sessionKey);}catch{}}
  function restore(){try{const x=JSON.parse(sessionStorage.getItem(sessionKey)||"null");if(x?.p_request&&config[x.p_action]&&x.p_data)pending=x;}catch{}}
  function showDetail(id,reset=true){
   if(busy||pending)return;detailId=id;if(reset)entryOffset=0;closeForm();$("cashDetail").hidden=false;$("cashCurrent").hidden=true;$("cashHistorySection").hidden=true;dlg.scrollTop=0;loadDetail();
  }
  async function loadDetail(){
   const g=++gen;loading=true;lock();status("Consultando movimientos…");
   try{const r=await cloud.cashDetail(detailId,entryOffset);if(g!==gen)return;if(!r?.shift||!Array.isArray(r.entries))throw Error("No se pudo leer el turno.");
    const s=r.shift;detailShift=s;$("cashCorrection").hidden=!admin();$("cashArchiveForm").hidden=true;entryTotal=Number(r.total)||0;
    $("cashReport").innerHTML='<h2 class="cash-brand">Emily · '+(s.status==="closed"?"Cierre de caja":"Turno de caja")+'</h2>'+details(s,true);
    $("cashPrint").hidden=s.status!=="closed";
    $("cashEntries").innerHTML=r.entries.map(e=>'<div class="cash-line"><div><strong>'+esc(kinds[e.kind]||e.kind)+' · '+esc(methods[e.payment]||e.payment)+'</strong><small>'+esc(date(e.recorded_at))+(e.order_id?" · "+esc(ped(e.order_id)):"")+'</small><small>'+esc(e.reason)+'</small></div><strong>'+(["refund","withdraw"].includes(e.kind)?"−":"+")+money(e.amount)+'</strong></div>').join("")||'<p class="small-help">No hay movimientos en este turno.</p>';
    $("cashEntryPage").textContent=entryTotal?(entryOffset+1)+"–"+Math.min(entryOffset+50,entryTotal)+" de "+entryTotal:"0 movimientos";$("cashEntryPrev").disabled=!entryOffset;$("cashEntryNext").disabled=entryOffset+50>=entryTotal;status("Movimientos actualizados.","success");
   }catch(e){if(g===gen){$("cashReport").textContent="";$("cashEntries").textContent="";$("cashPrint").hidden=true;status(e.message,"error");}}
   finally{if(g===gen){loading=false;lock();}}
  }
  function back(keep=false){detailId=null;detailShift=null;$("cashCorrection").hidden=true;$("cashArchiveForm").hidden=true;$("cashArchiveHistoryPanel").hidden=true;closeForm();$("cashDetail").hidden=true;$("cashCurrent").hidden=false;$("cashHistorySection").hidden=false;return load(keep===true);}
  async function run(){
   if(!pending||busy||loading)return;busy=true;lock();status("Guardando operación…");
   try{const r=await cloud.cashAction(pending);if(!r?.id||r.action!==pending.p_action)throw Error("Respuesta no confirmada.");
    forget();closeForm();busy=false;status("Operación registrada correctamente.","success");
    if(r.action==="close"){showDetail(r.id);return;}
    await load(true);
   }catch(e){if(e.cashRejected){forget();closeForm();busy=false;status(e.message+" No se guardó una nueva operación. Revisa el turno actualizado.","error");await load(true);}else status(e.message+" No crees una operación nueva; reintenta la misma referencia.","error");}
   finally{busy=false;lock();}
  }
  $("cashForm").onsubmit=async e=>{
   e.preventDefault();if(!mode||busy||loading||pending||!loaded)return;
   const raw=$("cashAmount").value,amount=decimal(raw),reason=$("cashReason").value.trim();
   if(!raw||!Number.isFinite(amount)||amount<0||amount>999999999.99||Math.abs(amount*100-cents(amount))>.00001||(["deposit","withdraw"].includes(mode)&&(!reason||amount<=0))){status("Completa el importe y el motivo requeridos.","error");return;}
   if(mode==="close"&&cents(amount)!==cents(formExpected)&&!reason){status("Indica un motivo para la diferencia.","error");return;}
   busy=true;lock();const accepted=await window.EMILY_MOBILE.confirm(config[mode][0]+" por "+money(amount)+(mode==="close"?" ("+diffText((cents(amount)-cents(formExpected))/100)+"). El cierre no podrá modificarse.":"")+" ¿Confirmar?");busy=false;lock();if(!accepted)return;
   const body={p_request:crypto.randomUUID(),p_action:mode,p_data:{amount,reason,...(mode==="open"?{}:{shift:formShift,revision:formRevision})}};
   try{sessionStorage.setItem(sessionKey,JSON.stringify(body));pending=body;}catch{status("No se pudo guardar la referencia de recuperación. Habilita el almacenamiento de sesión.","error");return;}
   run();
  };
  $("cashAmount").oninput=diff;$("cashRetry").onclick=run;$("cashCancel").onclick=closeForm;
  $("cashStart").onclick=()=>edit("open");$("cashDeposit").onclick=()=>edit("deposit");$("cashWithdraw").onclick=()=>edit("withdraw");$("cashCount").onclick=()=>edit("close");
  $("cashOpen").onclick=()=>{if(dlg.open)return;restore();dlg.showModal();historyOffset=0;back();};
  $("cashClose").onclick=()=>{if(!busy)dlg.close();};dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});dlg.addEventListener("close",()=>{gen++;loading=false;closeForm();});
  $("cashReload").onclick=()=>{if(detailId)loadDetail();else{closeForm();load();}};
  $("cashGoPos").onclick=()=>{if(!busy&&!pending){dlg.close();$("posOpen").click();}};
  $("cashCurrentDetails").onclick=()=>{if(active)showDetail(active.id);};
  $("cashHistory").onclick=e=>{const b=e.target.closest("[data-cash-history]");if(b)showDetail(history[Number(b.dataset.cashHistory)]?.id);};
  $("cashArchiveToggle").onclick=()=>{if(!admin()||busy||loading||pending||!detailShift)return;$("cashArchiveReason").value="";$("cashArchiveConfirm").value="";$("cashArchiveForm").hidden=false;$("cashArchiveForm").scrollIntoView({block:"start"});};
  $("cashArchiveCancel").onclick=()=>{$("cashArchiveForm").hidden=true;};
  $("cashArchiveForm").onsubmit=async e=>{e.preventDefault();if(!admin()||busy||loading||pending||!detailShift)return;
   const reason=$("cashArchiveReason").value.trim(),confirmation=$("cashArchiveConfirm").value.trim().toUpperCase();if(reason.length<3||confirmation!=="PRUEBA"){status("Indica el motivo y escribe PRUEBA.","error");return;}
   if(hasChanges()){status("Publica o respalda primero los cambios pendientes del catálogo.","error");return;}const ref=detailShift;busy=true;lock();
   try{const r=await cloud.cashArchiveTest({p_id:ref.id,p_revision:ref.revision,p_confirmation:confirmation,p_reason:reason});if(!r?.archived)throw Error("No se confirmó el archivo.");busy=false;await back(true);try{await refreshInventory();status("Turno archivado. "+r.units+" unidad(es) repuesta(s).","success");}catch(err){status("Turno archivado; "+r.units+" unidad(es) repuesta(s). Recarga el inventario antes de trabajar: "+err.message,"error");}}
   catch(err){status(err.message+" Si la conexión falló, actualiza antes de reintentar.","error");}finally{busy=false;lock();}
  };
  $("cashTestHistory").onclick=async()=>{if(!admin()||busy||pending)return;busy=true;lock();try{const r=await cloud.cashTestHistory();$("cashArchiveHistoryRows").innerHTML=r.map(x=>'<div class="cash-line"><div><strong>'+esc(number(x.shift_id))+'</strong><small>'+esc(date(x.archived_at))+' · '+esc(x.reason)+'</small></div><small>'+esc(x.sales)+' ventas · '+esc(x.units)+' unidades</small></div>').join("")||'<p>No hay pruebas archivadas.</p>';$("cashArchiveHistoryPanel").hidden=false;$("cashArchiveHistoryPanel").scrollIntoView({block:"start"});}catch(err){status(err.message,"error");}finally{busy=false;lock();}};
  $("cashArchiveHistoryClose").onclick=()=>{$("cashArchiveHistoryPanel").hidden=true;};
  $("cashBack").onclick=back;$("cashPrint").onclick=()=>window.print();
  $("cashPrev").onclick=()=>{historyOffset=Math.max(0,historyOffset-15);load();};$("cashNext").onclick=()=>{if(historyOffset+15<historyTotal){historyOffset+=15;load();}};
  $("cashEntryPrev").onclick=()=>{entryOffset=Math.max(0,entryOffset-50);loadDetail();};$("cashEntryNext").onclick=()=>{if(entryOffset+50<entryTotal){entryOffset+=50;loadDetail();}};
 }
 return {init};
})();
