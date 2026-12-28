"use strict";
window.STORE_BACKUP=(()=>{
 function init(cloud,hasChanges){
  const $=id=>document.getElementById(id),B=window.EMILY_BACKUP,M=window.EMILY_MEDIA_BACKUP,dlg=$("backupDialog");
  if(!dlg||dlg.dataset.ready||!M)return;dlg.dataset.ready="true";
  let busy=false;
  const status=(msg,kind="")=>{$("backupStatus").textContent=msg;$("backupStatus").className="status "+kind;};
  const clear=()=>{$("backupPassword").value="";$("backupConfirmPassword").value="";$("backupConsent").checked=false;};
  const controls=locked=>{busy=locked;for(const e of $("backupForm").querySelectorAll("input,button"))e.disabled=locked;$("backupClose").disabled=locked;};
  $("backupOpen").onclick=()=>{
   if(dlg.open)return;clear();$("backupResult").hidden=true;
   status(hasChanges()?"Hay cambios sin publicar. Publícalos antes de generar una copia completa.":"Listo para crear una copia protegida.",hasChanges()?"error":"");
   dlg.showModal();
  };
  $("backupClose").onclick=()=>{if(!busy)dlg.close();};
  dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});dlg.addEventListener("close",clear);
  $("backupToolDownload").onclick=async()=>{
   const button=$("backupToolDownload");button.disabled=true;
   try{
    const res=await fetch("recuperacion-respaldo.html?v=respaldo26",{cache:"no-store",credentials:"same-origin",redirect:"error"});
    if(!res.ok)throw Error("No se pudo obtener la herramienta.");
    const html=await res.text();
    if(!html.includes("Emily · Verificar respaldo y recuperar")||!html.includes("EMILYB01"))throw Error("Archivo de herramienta inválido.");
    B.download(new Blob([html],{type:"text/html;charset=utf-8"}),"Emily-recuperacion.html");
    status("Herramienta independiente preparada para guardar.","success");
   }catch(err){status(err.message,"error");}
   finally{button.disabled=false;}
  };
  $("backupForm").onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   if(hasChanges()){status("Publica los cambios pendientes antes de hacer el respaldo integral. Si deseas conservarlos sin publicar, descarga el catálogo por separado.","error");return;}
   const password=$("backupPassword").value;
   if(!B.passwordOk(password)||password!==$("backupConfirmPassword").value){status("Escribe una frase de 16 a 256 caracteres y repítela exactamente.","error");return;}
   if(!$("backupConsent").checked)return;
   $("backupResult").hidden=true;controls(true);status("Consultando todos los registros publicados…");
   try{
    const raw=await cloud.backupSnapshot();
    status("Protegiendo registros y preparando archivos multimedia…");
    const load=async f=>{
     const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),120000);
     try{
      const addr=f.kind==="gallery"?cloud.galleryURL(f.path):new URL(f.path,location.origin+"/").href;
      const res=await fetch(addr,{cache:"no-store",credentials:"omit",redirect:"error",signal:ctl.signal});
      if(!res.ok)throw Error("No se pudo descargar "+f.path+". Comprueba la conexión.");
      if(Number(res.headers.get("Content-Length"))>10485760)throw Error("El archivo "+f.path+" supera el límite de 10 MiB.");
      return await res.blob();
     }finally{clearTimeout(timer);}
    };
    const {blob,summary}=await M.create(raw,password,load,(i,n)=>status("Descargando y cifrando archivo "+i+" de "+n+"… Mantén esta pantalla abierta."));
    B.download(blob,"Emily-respaldo-"+B.filename(summary.created_at)+".emilybackup");
    B.renderSummary($("backupResult"),summary);M.details($("backupResult"),summary);
    clear();status("Copia cifrada preparada para descargar. Comprueba que el archivo quedó guardado y verifica la copia con la herramienta de recuperación.","success");
   }catch(err){status("No se creó la copia: "+err.message,"error");}
   finally{controls(false);}
  };
 }
 return {init};
})();