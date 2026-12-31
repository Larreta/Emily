"use strict";
(()=>{
  const $=id=>document.getElementById(id),cloud=window.EMILY_CLOUD;
  const form=$("adminLogin"),email=$("adminEmail"),password=$("adminPassword"),submit=$("adminLoginSubmit"),status=$("loginStatus");
  let controller=null,busy=false;
  const notice=(message,error=false)=>{status.textContent=message;status.classList.toggle("error",error);};
  function trustedSite(){
    if(location.protocol!=="https:"||/(^|\.)github\.io$/i.test(location.hostname))return false;
    try{
      const base=new URL(window.TIENDA.urlTiendaPublica);
      const path=base.pathname.endsWith("/")?base.pathname:base.pathname+"/";
      return base.protocol==="https:"&&base.origin===location.origin&&[path+"admin",path+"admin.html"].includes(location.pathname);
    }catch{return false;}
  }
  const canLogin=cloud.configured&&trustedSite();
  if(!cloud.configured)notice("Administración pendiente de activar. Configura la URL y clave pública de Supabase y crea tu usuario autorizado. Consulta INSTALACION-ADMIN.md.",true);
  else if(!canLogin)notice("El acceso online solo se habilita en el sitio definitivo de Emily, con HTTPS y la URL pública configurada. No uses credenciales reales en GitHub Pages.",true);
  else{notice("Solo para personal autorizado.");email.disabled=password.disabled=submit.disabled=false;}
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(!canLogin||busy)return;
    busy=true;submit.disabled=true;email.disabled=true;password.disabled=true;
    notice("Verificando cuenta y permisos…");
    try{
      const account=await cloud.signIn(email.value.trim(),password.value);
      password.value="";
      const data=await cloud.adminMeta(Number.isInteger(window.TIENDA.umbralStockBajo)?window.TIENDA.umbralStockBajo:3);
      const page=await cloud.adminPage({limit:24});
      if(String(data.version)!==String(page.version))throw Error("El catálogo cambió durante el acceso. Vuelve a iniciar sesión.");
      window.PRODUCTOS=page.items;
      window.EMILY_PAGED_CATALOG=true;
      controller=window.EMILY_INIT_INVENTORY({online:true,version:data.version,demo:data.initialized?data.demo:true,publish:cloud.publish,role:account.role,meta:data,page});
      window.STORE_ROLES.apply(account.role);
      $("adminAccount").textContent="Sesión de "+account.email+" · "+window.STORE_ROLES.label(account.role);
      const securityButton=document.createElement("button"),securityStatus=document.createElement("span");
      securityButton.type="button";securityButton.className="secondary";securityButton.textContent="Verificación en dos pasos";securityStatus.setAttribute("role","status");securityStatus.style.display="block";
      $("adminAccount").parentElement.append(document.createElement("br"),securityButton,securityStatus);
      securityButton.addEventListener("click",async()=>{
        if(!window.confirm("Para activar la verificación en dos pasos necesitarás una aplicación de autenticación en tu teléfono. No pierdas acceso a ella. ¿Continuar?"))return;
        securityButton.disabled=true;securityStatus.textContent="Preparando autenticador…";
        try{const result=await cloud.enrollMfa();securityStatus.textContent=result.already?"Tu cuenta ya tiene verificación en dos pasos.":"Verificación en dos pasos activada correctamente.";securityButton.textContent="Verificación en dos pasos activa";}
        catch(e){securityStatus.textContent=e.message||"No se pudo completar la configuración. Reintenta.";securityButton.disabled=false;}
      });
      $("loginPanel").hidden=true;$("adminMain").hidden=false;$("logoutAdmin").hidden=false;
      // No browser-stored password or access token; the session ends on reload.
      setTimeout(()=>{
        $("publishOnline").disabled=true;
        $("status").textContent="Sesión caducada. Vuelve a iniciar sesión para continuar.";
        $("status").className="status error";
      },Math.max(0,account.expires-Date.now()));
    }catch(err){password.value="";await cloud.signOut();notice(err.message,true);email.disabled=password.disabled=submit.disabled=false;}
    finally{busy=false;}
  });
  $("logoutAdmin").addEventListener("click",async()=>{
    if(controller?.hasChanges()&&!window.confirm("Hay cambios sin publicar. ¿Salir y descartarlos?"))return;
    controller?.discardChanges();
    $("logoutAdmin").disabled=true;$("adminMain").hidden=true;
    await cloud.signOut();location.replace("admin.html");
  });
})();
