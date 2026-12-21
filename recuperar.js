"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const cloud=window.EMILY_CLOUD;
  const forms=[$("emailForm"),$("codeForm"),$("passwordForm")];
  const status=$("recoveryStatus"),intro=$("recoveryIntro"),restart=$("restartRecovery");
  const local=location.protocol==="file:";
  function trustedSite(){
    if(location.protocol!=="https:"||/(^|\.)github\.io$/i.test(location.hostname))return false;
    try{
      const base=new URL(window.TIENDA.urlTiendaPublica),path=base.pathname.endsWith("/")?base.pathname:base.pathname+"/";
      return base.protocol==="https:"&&base.origin===location.origin&&[path+"recuperar",path+"recuperar.html"].includes(location.pathname);
    }catch{return false;}
  }
  const trustedLocation=local||trustedSite();
  let stage=0,email="",busy=false;
  const setStatus=(msg,error=false)=>{status.textContent=msg;status.style.color=error?"#9b3025":"";};
  function showStage(n){
    stage=n;
    forms.forEach((f,i)=>{f.hidden=i!==n;for(const el of f.elements)el.disabled=i!==n||busy;});
    restart.hidden=n===0||n===3;
    restart.disabled=busy;
  }
  async function perform(operation){
    if(busy)return;
    busy=true;showStage(stage);
    try{await operation();}catch(e){setStatus(e.message||"No se pudo conectar. Inténtalo nuevamente.",true);}
    finally{busy=false;showStage(stage);}
  }
  forms.forEach(f=>f.addEventListener("submit",e=>e.preventDefault()));
  if(!trustedLocation){
    setStatus("Usa el archivo local de recuperación o el alojamiento definitivo de Emily. No introduzcas credenciales aquí.",true);
    return;
  }
  if(!cloud?.configured){setStatus("La conexión con Supabase no está configurada.",true);return;}
  $("recoveryBack").hidden=local;
  $("emailForm").addEventListener("submit",()=>{
    const entered=$("recoveryEmail").value.trim();
    perform(async()=>{
      setStatus("Solicitando correo…");
      await cloud.sendRecovery(entered);email=entered;
      intro.textContent="Revisa tu correo y la carpeta de spam. En el mensaje, haz clic derecho en Reset password y elige Copiar dirección del enlace (no lo abras). Pégala aquí. Si recibes un código numérico, también puedes usarlo.";
      setStatus("Si tu correo está registrado, recibirás el mensaje de recuperación.");
      showStage(1);
    });
  });
  $("codeForm").addEventListener("submit",()=>{
    const token=$("recoveryCode").value.trim();
    if(!token){setStatus("Pega el enlace de recuperación completo o el código.",true);return;}
    perform(async()=>{
      setStatus("Verificando recuperación…");
      await cloud.verifyRecovery(email,token);
      $("recoveryCode").value="";
      intro.textContent="Identidad verificada. Elige una contraseña nueva y guárdala en tu gestor de contraseñas.";
      setStatus("");showStage(2);
    });
  });
  $("passwordForm").addEventListener("submit",()=>{
    const password=$("newPassword").value;
    if(password.length<12||password!==$("repeatPassword").value){setStatus("Las contraseñas deben coincidir y tener al menos 12 caracteres.",true);return;}
    perform(async()=>{
      setStatus("Actualizando contraseña…");
      await cloud.setRecoveredPassword(password);
      $("newPassword").value=$("repeatPassword").value="";
      intro.textContent="Tu contraseña se actualizó correctamente.";
      setStatus(local?"Cierra este archivo. Ya puedes iniciar sesión con tu nueva contraseña en la administración de Emily, desde el alojamiento autorizado.":"Vuelve a iniciar sesión con tu nueva contraseña.");
      showStage(3);
    });
  });
  restart.addEventListener("click",()=>perform(async()=>{
    await cloud.signOut();email="";
    $("recoveryCode").value=$("newPassword").value=$("repeatPassword").value="";
    intro.textContent="Solicita un enlace a tu correo y elige una contraseña nueva.";
    setStatus("Solicita un correo solo cuando lo necesites.");showStage(0);
  }));
  showStage(0);setStatus("Introduce el correo que registraste en Supabase.");
})();
