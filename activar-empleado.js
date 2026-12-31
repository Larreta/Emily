"use strict";
(()=>{
 const $=id=>document.getElementById(id), cfg=window.TIENDA?.supabase||{};
 const base=String(cfg.url||"").replace(/\/$/,""), key=String(cfg.publicKey||"");
 const forms=[$("inviteForm"),$("passwordForm")],status=$("activationStatus"),intro=$("activationIntro");
 let stage=0,busy=false,session=null;
 function message(s,error=false){status.textContent=s;status.style.color=error?"#9b3025":"";}
 function show(){forms.forEach((f,i)=>{f.hidden=i!==stage;for(const e of f.elements)e.disabled=busy||i!==stage;});}
 async function run(action){if(busy)return;busy=true;show();try{await action();}catch(e){message(e.message||"No se pudo conectar.",true);}finally{busy=false;show();}}
 async function request(path,method,body,auth=false){
  if(auth&&(!session||Date.now()>=session.expires))throw Error("La verificación caducó. Usa Recuperar acceso.");
  const headers={apikey:key,Accept:"application/json","Content-Type":"application/json"};
  if(auth)headers.Authorization="Bearer "+session.token;
  const res=await fetch(base+path,{method,headers,body:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(18000)});
  let data=null;try{data=await res.json();}catch{}
  if(!res.ok){
   const msg={otp_expired:"Código incorrecto o caducado. Pide que reenvíen la invitación.",weak_password:"Elige una contraseña más fuerte.",over_request_rate_limit:"Demasiados intentos. Espera unos minutos."}[data?.error_code||data?.code];
   throw Error(msg||"No se pudo completar la verificación. Revisa tus datos o usa Recuperar acceso si ya confirmaste el correo.");
  }
  return data;
 }
 forms.forEach(f=>f.addEventListener("submit",e=>e.preventDefault()));
 let trusted=false;
 try{const site=new URL(window.TIENDA.urlTiendaPublica);trusted=site.protocol==="https:"&&location.origin===site.origin&&location.protocol==="https:"&&["/activar-empleado","/activar-empleado.html"].includes(location.pathname)&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);}catch{}
 if(!trusted){message("Abre la página oficial de Emily antes de introducir códigos o contraseñas.",true);return;}
 async function staffRole(){
  const role=await request("/rest/v1/rpc/emily_my_role","POST",{},true);
  if(!["seller","inventory","cashier"].includes(role)){session=null;throw Error("El correo se confirmó, pero no tienes acceso de empleado activo. Contacta al administrador y, después, usa Recuperar acceso.");}
 }
 $("inviteForm").addEventListener("submit",()=>run(async()=>{
  const email=$("inviteEmail").value.trim().toLowerCase(),token=$("inviteCode").value.trim();
  if(!/^\d{6,10}$/.test(token))throw Error("Introduce el código numérico de la invitación.");
  message("Confirmando correo…");
  const data=await request("/auth/v1/verify","POST",await window.EMILY_CLOUD.protectAuth({email,token,type:"invite"}));
  if(!data?.access_token||!data.user?.id||String(data.user.email||"").toLowerCase()!==email)throw Error("No se pudo confirmar tu cuenta.");
  session={token:data.access_token,id:data.user.id,expires:Date.now()+Number(data.expires_in||3600)*1000};$("inviteCode").value="";
  await staffRole();stage=1;intro.textContent="Correo confirmado. Elige una contraseña que solo tú conozcas.";message("");
 }));
 $("passwordForm").addEventListener("submit",()=>run(async()=>{
  const password=$("newPassword").value;
  if(password.length<12||password!==$("repeatPassword").value)throw Error("Las contraseñas deben coincidir y tener al menos 12 caracteres.");
  message("Creando contraseña…");await staffRole();
  const data=await request("/auth/v1/user","PUT",{password},true);
  if(data?.id!==session.id)throw Error("No se pudo confirmar el cambio. Usa Recuperar acceso.");
  try{await request("/auth/v1/logout?scope=local","POST",{},true);}catch{}
  session=null;$("newPassword").value=$("repeatPassword").value="";stage=2;
  intro.textContent="Tu cuenta está lista.";message("Ya puedes iniciar sesión en Emily con tu correo y tu contraseña.");
 }));
 show();message("Introduce el correo y el código recibido.");
})();
