"use strict";
window.STORE_OPERATIONS_RESET=(()=>{
 const $=id=>document.getElementById(id);
 const labels={orders:"Pedidos y ventas (total)",pos:"Ventas de mostrador (incluidas arriba)",pending:"Pedidos pendientes",confirmed:"Ventas confirmadas / enviadas / entregadas",quotes:"Cotizaciones",cash_shifts:"Turnos de caja",cash_entries:"Movimientos de caja",purchases:"Compras",expenses:"Gastos",movements:"Movimientos de inventario"};
 function init(cloud,hasChanges){
  const dlg=$("operationsResetDialog"),open=$("operationsResetOpen");
  if(!dlg||dlg.dataset.ready||cloud.accessRole()!=="admin")return;
  dlg.dataset.ready="true";open.hidden=false;
  let data=null,busy=false,archive=null,request=null,done=false;
  const phrase=$("operationsResetPhrase"),reason=$("operationsResetReason"),consent=$("operationsResetConsent"),submit=$("operationsResetSubmit");
  const status=(msg,kind="")=>{$("operationsResetStatus").textContent=msg;$("operationsResetStatus").className="status "+kind;};
  function controls(){
   submit.disabled=busy||done||!data||!data.counts.total||hasChanges()||phrase.value!=="REINICIAR EMILY"||reason.value.trim().length<3||!consent.checked;
   $("operationsResetRefresh").disabled=busy||done;
   $("operationsResetClose").disabled=busy;
   for(const el of [phrase,reason,consent])el.disabled=busy||done;
   $("operationsResetDownload").disabled=busy;
  }
  function metrics(counts){
   const root=$("operationsResetSummary");root.replaceChildren();
   for(const [key,label] of Object.entries(labels)){
    const item=document.createElement("div"),n=document.createElement("strong"),caption=document.createElement("small");item.className="cash-metric";
    caption.textContent=label;n.textContent=String(counts[key]??0);item.append(caption,n);root.append(item);
   }
   $("operationsResetWarning").textContent=(counts.cash_open?"Hay una caja abierta. Se archivará junto con los turnos anteriores. ":"")+(counts.pending?"Hay pedidos pendientes: revisa que no necesites atenderlos antes de reiniciar. ":"")+"Se conservarán "+counts.products+" productos y sus existencias actuales.";
  }
  function hideDownload(){archive=null;$("operationsResetDownloadForm").hidden=true;$("operationsResetPassword").value=$("operationsResetPassword2").value="";}
  async function history(){
   const records=await cloud.resetHistory();if(!Array.isArray(records))throw Error("No se pudo consultar el archivo.");
   const root=$("operationsResetHistory");root.replaceChildren();
   if(!records.length){root.textContent="No hay reinicios anteriores.";return;}
   for(const r of records){
    const row=document.createElement("div"),text=document.createElement("p"),button=document.createElement("button");row.className="cash-form";
    text.textContent=new Date(r.archived_at).toLocaleString("es-EC",{timeZone:"America/Guayaquil"})+" · "+r.reason+" · "+r.counts.orders+" pedidos/ventas, "+r.counts.quotes+" cotizaciones, "+r.counts.cash_shifts+" turnos.";
    button.type="button";button.className="secondary";button.textContent="Preparar respaldo anterior";
    button.onclick=()=>{if(busy)return;hideDownload();archive=r;$("operationsResetDownloadForm").hidden=false;$("operationsResetPassword").focus();};row.append(text,button);root.append(row);
   }
  }
  async function load(msg=""){
   if(busy)return;busy=true;data=null;request=null;controls();status("Consultando registros…");
   try{const info=await cloud.resetPreview();if(!info||typeof info.token!=="string"||!Number.isSafeInteger(info.counts?.total))throw Error("No se pudo verificar el resumen.");
    data=info;metrics(info.counts);await history();status(msg||(hasChanges()?"Publica los cambios pendientes antes de reiniciar.":info.counts.total?"Revisa los registros. No se ha reiniciado nada.":"No hay operaciones que reiniciar."),hasChanges()?"error":"");
   }catch(e){data=null;status(e.message,"error");}finally{busy=false;controls();}
  }
  open.onclick=()=>{if(dlg.open)return;done=false;data=null;phrase.value=reason.value="";consent.checked=false;$("operationsResetReload").hidden=true;hideDownload();dlg.showModal();load();};
  $("operationsResetClose").onclick=()=>{if(!busy&&!done)dlg.close();else if(done)location.reload();};
  dlg.addEventListener("cancel",e=>{if(busy||done)e.preventDefault();});
  dlg.addEventListener("close",hideDownload);
  for(const e of [phrase,reason,consent])e.addEventListener("input",controls);
  $("operationsResetRefresh").onclick=()=>{phrase.value="";consent.checked=false;load();};
  $("operationsResetForm").onsubmit=async e=>{
   e.preventDefault();controls();if(submit.disabled)return;
   busy=true;controls();status("Guardando respaldo privado y reiniciando en una sola operación…");
   try{
    // Keep the same UUID if a response is lost. The server refuses duplicate replays.
    request=request||crypto.randomUUID();
    const result=await cloud.resetApply({p_id:request,p_token:data.token,p_confirmation:phrase.value,p_reason:reason.value.trim()});
    if(result?.id!==request)throw Error("No se pudo confirmar el reinicio. Consulta el historial antes de intentar otra vez.");
    done=true;data=null;phrase.value=reason.value="";consent.checked=false;
    // Only remove this account's recoverable cash/POS drafts after the server confirms.
    try{const uid=cloud.accountId();for(const k of ["emily_pos_pending_v8","emily_cash_pending_v9"]){sessionStorage.removeItem(k+":"+uid);sessionStorage.removeItem(k+":"+uid+":"+uid);sessionStorage.removeItem(k);}}catch{}
    $("operationsResetReload").hidden=false;
    status("Operaciones archivadas correctamente. Conservas tus productos y existencias actuales. Vuelve a iniciar sesión para comenzar con los historiales limpios.","success");
    await history().catch(()=>{});
   }catch(err){status(err.message+" Revisa el historial o reintenta con la misma referencia; no se crea un segundo reinicio.","error");}
   finally{busy=false;controls();}
  };
  $("operationsResetReload").onclick=()=>location.reload();
  $("operationsResetDownloadCancel").onclick=hideDownload;
  $("operationsResetDownload").onclick=async()=>{
   if(busy||!archive)return;
   const B=window.EMILY_BACKUP,p=$("operationsResetPassword").value;
   if(!B.passwordOk(p)||p!==$("operationsResetPassword2").value){status("Escribe y repite una frase de al menos 16 caracteres.","error");return;}
   busy=true;controls();status("Cifrando la copia privada…");
   try{const raw=await cloud.resetDownload(archive.id),summary=B.validate(raw),blob=await B.encrypt(raw,p);B.download(blob,"Emily-antes-del-reinicio-"+B.filename(summary.created_at)+".emilybackup");hideDownload();status("Respaldo cifrado preparado. Guarda el archivo y conserva tu frase.","success");}catch(e){status(e.message,"error");}
   finally{busy=false;controls();}
  };
  controls();
 }
 return {init};
})();
