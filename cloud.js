"use strict";
// Only public project configuration belongs in config.js. Passwords and tokens stay in memory.
window.EMILY_CLOUD=(()=>{
  const c=window.TIENDA.supabase||{};
  const url=String(c.url||"").replace(/\/$/,"");
  const key=String(c.publicKey||"");
  const requested=Boolean(url||key);
  const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
  let session=null;
  function requireConfig(){if(!configured)throw Error("Conecta primero el proyecto Supabase con su URL y clave pública.");}
  async function request(path,{method="GET",body,auth=false,signal}={}){
    requireConfig();
    const headers={apikey:key,"Accept":"application/json"};
    if(auth){
      if(!session||Date.now()>=session.expires)throw Error("Tu sesión caducó. Exporta los cambios pendientes y vuelve a iniciar sesión.");
      headers.Authorization="Bearer "+session.token;
    }
    if(body!==undefined)headers["Content-Type"]="application/json";
    const local=signal?null:new AbortController(),timer=local?setTimeout(()=>local.abort(),35000):null;let res;try{res=await fetch(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",signal:signal||local.signal});}catch(e){if(e.name==="AbortError")throw Error("La conexión tardó demasiado. Reintenta cuando tengas señal.");throw e;}finally{if(timer)clearTimeout(timer);}
    if(!res.ok){
      let data={};try{data=await res.json();}catch{}
      const code=data.error_code||data.code;
      const messages={
        invalid_credentials:"Correo o contraseña incorrectos. Si olvidaste tu contraseña, recupera tu acceso.",
        captcha_failed:"No se pudo validar la verificación de seguridad. Inténtalo nuevamente.",
        mfa_verification_failed:"Código del autenticador incorrecto o caducado. Vuelve a intentarlo.",
        mfa_challenge_expired:"El desafío caducó. Introduce un código nuevo.",
        captcha_verification_failed:"No se pudo validar la verificación de seguridad. Inténtalo nuevamente.",
        email_not_confirmed:"El correo todavía no está confirmado.",
        otp_expired:"El código es incorrecto o ha caducado. Solicita uno nuevo.",
        over_email_send_rate_limit:"Se alcanzó el límite de correos. Espera antes de solicitar otro.",
        over_request_rate_limit:"Demasiados intentos. Espera unos minutos.",
        email_address_not_authorized:"Supabase no permite enviar correo a esta dirección con el servicio de correo actual.",
        weak_password:"Elige una contraseña más fuerte.",
        same_password:"La contraseña nueva debe ser diferente de la anterior.",
        otp_disabled:"La recuperación por código no está habilitada."
      };
      if(messages[code])throw Error(messages[code]);
      if(path==="/functions/v1/emily-staff-invite"&&typeof data.error==="string"&&data.error.length<300)throw Error(data.error);
      if((path.includes("/rpc/emily_staff_")||path.includes("/rpc/emily_publish")||path.includes("/rpc/emily_admin_")||path.includes("/rpc/emily_gallery_save")||path.includes("/rpc/emily_backup_snapshot_v26"))&&code==="P0001"&&typeof data.message==="string")throw Error(data.message);
      if((path.includes("/rpc/emily_pos_")||path.includes("/rpc/emily_cash_")) && code==="P0001" && typeof data.message==="string"){const err=Error(data.message);err.posRejected=true;err.cashRejected=true;throw err;}
      if(path.includes("_order")||path.includes("_orders")||path.includes("emily_operations_reset_")){
        if(code==="P0001"&&typeof data.message==="string")throw Error(data.message);
        if(code==="PGRST202"||res.status===404)throw Error(path.includes("emily_operations_reset_")?"El reinicio de operaciones todavía no está activado.": "El módulo de pedidos aún no está activado. Ejecuta su SQL en Supabase.");
      }
      if(code==="40001")throw Error("Otra sesión publicó cambios primero. Exporta tu trabajo y vuelve a cargar el catálogo antes de continuar.");
      if(res.status===401||res.status===403)throw Error("Acceso no autorizado o sesión caducada.");
      throw Error("No se pudo completar la operación ("+res.status+"). Comprueba la configuración y conexión.");
    }
    if(res.status===204)return null;
    try{return await res.json();}catch{return null;}
  }
  // Security only: one fresh Turnstile response per Auth request. No secret is stored in this file.
  const captchaSiteKey="0x4AAAAAAHKmpRl4sqtYMJ98";
  let captchaLoading=null,captchaBusy=false;
  function officialAuthPage(){
    try{
      const site=new URL(window.TIENDA.urlTiendaPublica),root=site.pathname.endsWith("/")?site.pathname:site.pathname+"/";
      return site.protocol==="https:"&&location.origin===site.origin&&location.protocol==="https:"&&["admin","admin.html","recuperar","recuperar.html","activar-empleado","activar-empleado.html"].some(p=>location.pathname===root+p);
    }catch{return false;}
  }
  function loadCaptcha(){
    if(captchaLoading)return captchaLoading;
    captchaLoading=new Promise((resolve,reject)=>{
      let script,timer,settled=false;
      const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){script?.remove();reject(error);}else resolve(window.turnstile);};
      const loaded=()=>{const api=window.turnstile;if(!api||typeof api.render!=="function")return finish(Error("No se pudo cargar la verificación de seguridad. Reintenta."));finish();};
      timer=setTimeout(()=>finish(Error("La verificación de seguridad tardó demasiado. Comprueba tu conexión.")),20000);
      if(window.turnstile&&typeof window.turnstile.render==="function"){loaded();return;}
      // Turnstile's explicit onload callback supports async loading; turnstile.ready() does not.
      window.emilyTurnstileOnload=loaded;
      script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=emilyTurnstileOnload";script.async=true;
      script.onerror=()=>finish(Error("No se pudo conectar con la verificación de seguridad. Reintenta."));document.head.append(script);
    }).catch(error=>{captchaLoading=null;throw error;});
    return captchaLoading;
  }
  async function protectAuth(body){
    if(!officialAuthPage())throw Error("La verificación de seguridad solo funciona en la página oficial de Emily. Abre https://emily-cor.pages.dev/recuperar para recuperar tu cuenta.");
    if(captchaBusy)throw Error("Ya se está realizando una verificación de seguridad.");
    captchaBusy=true;
    try{
      const api=await loadCaptcha();
      const token=await new Promise((resolve,reject)=>{
        const overlay=document.createElement("div"),panel=document.createElement("section"),title=document.createElement("h2"),hint=document.createElement("p"),mount=document.createElement("div"),cancel=document.createElement("button");
        overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Verificación de seguridad");
        Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"2147483647",background:"rgba(0,0,0,.55)",display:"grid",placeItems:"center",padding:"12px",overflow:"auto"});
        Object.assign(panel.style,{background:"#fff",color:"#222",padding:"16px",borderRadius:"12px",width:"min(100%, 360px)",boxSizing:"border-box",font:"16px system-ui,sans-serif"});
        title.textContent="Verificación de seguridad";title.style.fontSize="18px";hint.textContent="Confirma que no eres un robot si se te solicita.";hint.setAttribute("role","status");cancel.type="button";cancel.textContent="Cancelar";cancel.style.marginTop="12px";
        panel.append(title,hint,mount,cancel);overlay.append(panel);document.body.append(overlay);cancel.focus();
        let widget=null,timer,settled=false;
        const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);try{if(widget!==null)api.remove(widget);}catch{}overlay.remove();if(error)reject(error);else resolve(value);};
        const fail=()=>finish(Error("La respuesta de seguridad no es válida. Vuelve a iniciar sesión."));
        const challengeError=code=>{
          const id=typeof code==="number"||typeof code==="string"?String(code):"";
          const detail=/^[0-9]{6}$/.test(id)?" (código "+id+")":"";
          finish(Error("Cloudflare no pudo completar la verificación"+detail+". Vuelve a iniciar sesión."));
          return true;
        };
        cancel.addEventListener("click",()=>finish(Error("Verificación cancelada. Puedes intentarlo otra vez.")));
        timer=setTimeout(()=>finish(Error("La verificación caducó. Vuelve a intentarlo.")),180000);
        try{
          widget=api.render(mount,{sitekey:captchaSiteKey,language:"es",size:window.innerWidth<380?"compact":"flexible",retry:"never","refresh-expired":"never","refresh-timeout":"never",callback:value=>{if(typeof value!=="string"||!value||value.length>2048){fail();return;}finish(null,value);},"error-callback":challengeError,"expired-callback":()=>finish(Error("La respuesta de Cloudflare caducó. Vuelve a iniciar sesión.")),"timeout-callback":()=>finish(Error("Se agotó el tiempo para marcar la casilla. Vuelve a iniciar sesión."))});
          if(settled&&widget!==null)try{api.remove(widget);}catch{}
        }catch{finish(Error("No se pudo mostrar la verificación de Cloudflare. Recarga la página."));}
      });
      return {...body,gotrue_meta_security:{captcha_token:token}};
    }finally{captchaBusy=false;}
  }
  // MFA: enrollment is optional until the owner verifies a factor; verified accounts must complete AAL2.
  const factorIdOk=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  async function mfaFactors(user){
    if(!session)throw Error("Inicia sesión antes de configurar la verificación en dos pasos.");
    const profile=Array.isArray(user?.factors)?user:await request("/auth/v1/user",{auth:true});
    if(profile?.id!==session.userId)throw Error("No se pudo confirmar la seguridad de la cuenta.");
    return Array.isArray(profile.factors)?profile.factors:[];
  }
  function tokenIsAal2(token){try{const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");const claims=JSON.parse(atob(part));return claims.sub===session?.userId&&claims.aal==="aal2";}catch{return false;}}
  async function verifyTotp(id,code){
    if(!factorIdOk(id)||!/^\d{6}$/.test(code))throw Error("Introduce el código de seis dígitos de tu autenticador.");
    const path="/auth/v1/factors/"+id;
    const challenge=await request(path+"/challenge",{method:"POST",auth:true,body:{}});
    if(!factorIdOk(challenge?.id))throw Error("No se pudo iniciar la verificación. Intenta otra vez.");
    const data=await request(path+"/verify",{method:"POST",auth:true,body:{challenge_id:challenge.id,code}});
    if(!data?.access_token||!tokenIsAal2(data.access_token))throw Error("No se pudo confirmar la sesión protegida.");
    session.token=data.access_token;session.expires=Date.now()+Number(data.expires_in||3600)*1000;
  }
  function totpPrompt(factors,setup=null){
    return new Promise((resolve,reject)=>{
      const overlay=document.createElement("div"),panel=document.createElement("section"),heading=document.createElement("h2"),info=document.createElement("p"),form=document.createElement("form"),input=document.createElement("input"),submit=document.createElement("button"),cancel=document.createElement("button"),message=document.createElement("p");
      overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Verificación en dos pasos");
      Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"2147483647",background:"rgba(0,0,0,.55)",display:"grid",placeItems:"center",padding:"12px",overflow:"auto"});
      Object.assign(panel.style,{background:"#fff",color:"#222",padding:"16px",borderRadius:"12px",width:"min(100%, 360px)",maxHeight:"90vh",overflow:"auto",boxSizing:"border-box",font:"16px system-ui,sans-serif"});
      heading.textContent=setup?"Activar verificación en dos pasos":"Confirma tu identidad";heading.style.fontSize="18px";info.textContent=setup?"Escanea el QR o agrega la clave manualmente en tu aplicación de autenticación. Guarda el acceso al autenticador de forma segura antes de continuar.":"Abre tu aplicación de autenticación e introduce el código de seis dígitos.";panel.append(heading,info);
      if(setup){
        const img=document.createElement("img"),keyLine=document.createElement("p"),qr=String(setup.qr_code||"");
        if(qr.startsWith("<svg"))img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(qr);
        else if(qr.startsWith("data:image/svg+xml"))img.src=qr;
        if(img.getAttribute("src")){img.alt="QR privado de configuración del autenticador";img.style.maxWidth="100%";img.style.width="180px";panel.append(img);}
        keyLine.textContent="Clave privada de configuración: "+String(setup.secret||"");keyLine.style.overflowWrap="anywhere";panel.append(keyLine);
      }
      const selector=document.createElement("select");selector.setAttribute("aria-label","Autenticador");
      for(const f of factors){const option=document.createElement("option");option.value=f.id;option.textContent=f.friendly_name||"Autenticador";selector.append(option);}
      if(factors.length>1)form.append(selector);
      input.type="text";input.inputMode="numeric";input.autocomplete="one-time-code";input.maxLength=6;input.pattern="[0-9]{6}";input.required=true;input.setAttribute("aria-label","Código de seis dígitos");input.placeholder="000000";input.style.width="100%";
      submit.type="submit";submit.textContent="Verificar";cancel.type="button";cancel.textContent="Cancelar";message.setAttribute("role","status");message.style.color="#9b3025";
      form.append(input,submit,cancel,message);panel.append(form);overlay.append(panel);document.body.append(overlay);input.focus();
      let busy=false,closed=false;
      const close=(error)=>{if(closed)return;closed=true;input.value="";overlay.remove();if(error)reject(error);else resolve();};
      cancel.addEventListener("click",()=>{if(!busy)close(Error("Verificación en dos pasos cancelada."));});
      form.addEventListener("submit",async e=>{e.preventDefault();if(busy||closed)return;const code=input.value.trim();if(!/^\d{6}$/.test(code)){message.textContent="Introduce seis dígitos.";return;}busy=true;submit.disabled=cancel.disabled=input.disabled=true;message.textContent="";try{await verifyTotp(factors.length>1?selector.value:factors[0].id,code);close();}catch(err){message.textContent=err.message||"Código incorrecto o caducado. Reintenta.";input.value="";}finally{busy=false;submit.disabled=cancel.disabled=input.disabled=false;if(!closed)input.focus();}});
    });
  }
  async function requireMfa(user){
    const verified=(await mfaFactors(user)).filter(f=>f.status==="verified");
    if(!verified.length||tokenIsAal2(session.token))return;
    const totp=verified.filter(f=>f.factor_type==="totp"&&factorIdOk(f.id));
    if(!totp.length)throw Error("Tu cuenta requiere un método de verificación que no está disponible en Emily. Contacta al administrador.");
    await totpPrompt(totp);
  }
  async function enrollMfa(){
    if(!session?.role||session.recovery)throw Error("Inicia sesión normalmente para activar la verificación en dos pasos.");
    const factors=await mfaFactors();
    if(factors.some(f=>f.status==="verified"))return {enabled:true,already:true};
    const factor=await request("/auth/v1/factors",{method:"POST",auth:true,body:{factor_type:"totp",friendly_name:"Emily "+Date.now(),issuer:"Emily"}});
    if(!factorIdOk(factor?.id)||!factor.totp?.secret)throw Error("No se pudo preparar el autenticador.");
    let verified=false;
    try{await totpPrompt([factor],factor.totp);verified=true;return {enabled:true,already:false};}
    finally{if(!verified)try{await request("/auth/v1/factors/"+factor.id,{method:"DELETE",auth:true});}catch{}}
  }
  async function signIn(email,password){
    session=null;
    const data=await request("/auth/v1/token?grant_type=password",{method:"POST",body:await protectAuth({email,password})});
    if(!data?.access_token||!data.user?.id)throw Error("No se pudo iniciar sesión.");
    session={token:data.access_token,expires:Date.now()+Number(data.expires_in||3600)*1000,email:data.user.email||email,userId:data.user.id};
    try{
      await requireMfa(data.user);
      const role=await request("/rest/v1/rpc/emily_my_role",{method:"POST",body:{},auth:true});
      if(!["admin","seller","inventory","cashier"].includes(role))throw Error("Esta cuenta no tiene un rol activo en Emily. Contacta al administrador.");
      session.role=role;
      return {email:session.email,expires:session.expires,role};
    }catch(err){await signOut();throw err;}
  }
  async function sendRecovery(email){
    await request("/auth/v1/recover",{method:"POST",body:await protectAuth({email})});
  }
  async function verifyRecovery(email,token){
    session=null;
    let verification;
    if(/^\d{6,10}$/.test(token))verification={email,token,type:"recovery"};
    else{
      let link;
      try{link=new URL(token);}catch{throw Error("Copia la dirección completa del enlace de recuperación del correo, sin abrirlo.");}
      const hash=link.searchParams.get("token");
      if(link.origin!==url||link.username||link.password||link.pathname!=="/auth/v1/verify"||link.searchParams.get("type")!=="recovery"||!hash||!/^[A-Za-z0-9_-]{20,256}$/.test(hash))throw Error("El enlace no corresponde a la recuperación de este proyecto de Supabase.");
      verification={token_hash:hash,type:"recovery"};
    }
    const data=await request("/auth/v1/verify",{method:"POST",body:await protectAuth(verification)});
    if(!data?.access_token||!data.user?.id||String(data.user.email||"").toLowerCase()!==email.toLowerCase())throw Error("No se pudo verificar el código.");
    session={token:data.access_token,expires:Date.now()+Number(data.expires_in||3600)*1000,email:data.user.email,userId:data.user.id,recovery:true};
    try{
      await requireMfa(data.user);
      const role=await request("/rest/v1/rpc/emily_my_role",{method:"POST",body:{},auth:true});
      if(!["admin","seller","inventory","cashier"].includes(role))throw Error("Esta cuenta no tiene un rol activo en Emily. Contacta al administrador.");
      session.role=role;
      return {email:session.email,expires:session.expires,role};
    }catch(err){await signOut();throw err;}
  }
  async function setRecoveredPassword(password){
    if(!session?.recovery||Date.now()>=session.expires)throw Error("La verificación caducó. Inicia otra vez la recuperación.");
    const role=await request("/rest/v1/rpc/emily_my_role",{method:"POST",body:{},auth:true});
    if(!["admin","seller","inventory","cashier"].includes(role)){await signOut();throw Error("Esta cuenta no tiene un rol activo.");}
    if(typeof password!=="string"||password.length<12)throw Error("Utiliza al menos 12 caracteres.");
    const userId=session.userId;
    const data=await request("/auth/v1/user",{method:"PUT",auth:true,body:{password}});
    if(data?.id!==userId)throw Error("No se pudo confirmar el cambio de contraseña.");
    await signOut();
  }
  async function signOut(){
    try{if(session&&Date.now()<session.expires)await request("/auth/v1/logout",{method:"POST",auth:true});}catch{}
    finally{session=null;}
  }
  async function state(){const rows=await request("/rest/v1/emily_state?id=eq.1&select=version,initialized,demo");if(!Array.isArray(rows)||rows.length!==1)throw Error("No se encontró la configuración del catálogo. Ejecuta el SQL de instalación.");return rows[0];}
  // The public storefront requests bounded, indexed pages; admin full reads remain unchanged.
  async function catalogMeta(){return request("/rest/v1/rpc/emily_catalog_meta_v1",{method:"POST",body:{}});}
  async function catalogPage(filters,cursor=null,cart={}){
    const data=await request("/rest/v1/rpc/emily_catalog_page_v1",{method:"POST",body:{p_filters:filters,p_cursor:cursor,p_cart:cart}});
    if(!data||!Array.isArray(data.items)||data.items.length>12)throw Error("Respuesta de catálogo inválida.");
    return data;
  }
  async function catalogItems(ids){
    const valid=[...new Set(ids.filter(x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(x)))];
    const result=[];
    for(let i=0;i<valid.length;i+=40){
      const sku=valid.slice(i,i+40).map(x=>'"'+x+'"').join(",");
      const rows=await request("/rest/v1/emily_products?select=data&sku=in."+encodeURIComponent("("+sku+")"));
      if(!Array.isArray(rows))throw Error("No se pudieron cargar los artículos de tu bolsa.");
      result.push(...rows.map(x=>x.data));
    }
    return result;
  }
  async function adminMeta(low=3){return request("/rest/v1/rpc/emily_admin_meta_v1",{method:"POST",auth:true,body:{p_low:low}});}
  async function adminPage({search="",category="",availability="",low=3,after=null,limit=24}={}){
    const result=await request("/rest/v1/rpc/emily_admin_page_v1",{method:"POST",auth:true,body:{p_search:search,p_category:category,p_availability:availability,p_low:low,p_after:after,p_limit:limit}});
    if(!result||!Array.isArray(result.items)||result.items.length>100)throw Error("Respuesta de inventario inválida.");
    return result;
  }
  async function adminLookup(raw,id=raw){return request("/rest/v1/rpc/emily_admin_lookup_v1",{method:"POST",auth:true,body:{p_raw:raw,p_id:id}});}
  async function publishPatch({changes,version,demo,importing=false}){
    const result=await request("/rest/v1/rpc/emily_publish_patch_v1",{method:"POST",auth:true,body:{expected_version:version,p_changes:changes,p_demo:demo,p_import:importing}});
    if(!result||!Number.isSafeInteger(result.version))throw Error("No se pudo verificar la publicación. Recarga antes de reintentar.");
    return result;
  }
  async function publicCatalog(){
    // Read by batches; verifies no publish occurred while the pages were loading.
    for(let attempt=0;attempt<3;attempt++){
      const start=await state();
      if(!start.initialized)return {...start,items:null};
      const items=[];let offset=0;
      for(;;){
        const rows=await request("/rest/v1/emily_products?select=data&order=position.asc,sku.asc&limit=30&offset="+offset);
        if(!Array.isArray(rows))throw Error("Respuesta de catálogo inválida.");
        if(!rows.length)break;
        rows.forEach(row=>items.push(row.data));offset+=rows.length;
      }
      const end=await state();
      if(String(start.version)===String(end.version))return {...end,items};
    }
    throw Error("El catálogo está cambiando. Vuelve a cargar la página.");
  }
  async function publish({items,version,demo}){
    const result=await request("/rest/v1/rpc/emily_publish",{method:"POST",auth:true,body:{expected_version:version,new_products:items,is_demo:demo}});
    if(!Number.isSafeInteger(result))throw Error("No se pudo verificar la versión nueva. Recarga el catálogo.");
    return result;
  }
  // Configuración visual separada: no reemplaza ni modifica el catálogo.
  async function readTheme(){
    const rows=await request("/rest/v1/emily_theme?id=eq.1&select=version,data");
    if(!Array.isArray(rows)||rows.length!==1||!Number.isSafeInteger(rows[0].version))throw Error("La configuración de apariencia aún no está disponible.");
    return rows[0];
  }
  async function saveTheme({data,version}){
    const result=await request("/rest/v1/rpc/emily_publish_theme",{method:"POST",auth:true,body:{expected_version:version,new_theme:data}});
    if(!Number.isSafeInteger(result))throw Error("No se pudo verificar la apariencia guardada. Recarga la página.");
    return result;
  }
  async function lookupProduct(codigo){
    requireConfig();
    if(!session||Date.now()>=session.expires)throw Error("Inicia sesión para consultar el catálogo externo.");
    if(session.role!=="admin")throw Error("La búsqueda comercial externa está reservada a administración. Registra la ficha manualmente o usa referencias del proveedor.");
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),22000);
    try{
      const res=await fetch(url+"/functions/v1/emily-product-lookup",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+session.token,"Content-Type":"application/json"},body:JSON.stringify({codigo}),signal:ctl.signal,cache:"no-store",credentials:"omit",redirect:"error"});
      if(!res.ok)throw Error(res.status===404?"La consulta online aún no está activada.":res.status===401||res.status===403?"La consulta online requiere una sesión de administrador.":"La consulta externa no está disponible.");
      const data=await res.json();if(!data||!["found","not_found","unavailable","unsupported","ambiguous"].includes(data.status))throw Error("Respuesta de consulta inválida.");
      return data;
    }finally{clearTimeout(timer);}
  }

  async function orderRpc(name,body,auth=false){
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
    try{return await request("/rest/v1/rpc/emily_"+name,{method:"POST",body,auth,signal:ctl.signal});}
    catch(err){if(err.name==="AbortError")throw Error("La respuesta tardó demasiado. Actualiza o reintenta con los mismos datos.");throw err;}
    finally{clearTimeout(timer);}
  }
  const ordersReady=()=>orderRpc("orders_ready",{});
  const cardPaymentStatus=()=>request("/rest/v1/rpc/emily_public_card_status_v1",{method:"POST",body:{}});
  const createOrder=body=>orderRpc("create_order",body);
  const trackOrder=(id,code)=>orderRpc("track_order",{p_id:id,p_code:code});
  const saveShippingQuote=(id,data)=>orderRpc("save_shipping_quote",{p_id:id,p_data:data},true);
  const orderEmailSummary=()=>orderRpc("order_email_summary",{},true);
  const listOrders=(status,offset,search)=>orderRpc("list_orders",{p_status:status,p_offset:offset,p_search:search},true);
  const quoteList=(status,search,offset)=>orderRpc("quote_list",{p_status:status,p_search:search,p_offset:offset},true);
  const quoteSave=(request,customer,lines,until)=>orderRpc("quote_save",{p_request:request,p_customer:customer,p_lines:lines,p_valid_until:until},true);
  const quoteAction=(id,revision,action)=>orderRpc("quote_action",{p_id:id,p_revision:revision,p_action:action},true);
  async function pricePolicy(){const r=await request("/rest/v1/rpc/emily_price_policy_v1",{method:"POST",body:{}});if(!r||typeof r.enabled!=="boolean")throw Error("Tarifas no disponibles.");if(window.EMILY_PROMO?.configure)window.EMILY_PROMO.configure(r);return r;}
  const priceSchedule=(day,enabled,vat,commission,feeVat,source)=>request("/rest/v1/rpc/emily_price_schedule_v1",{method:"POST",auth:true,body:{p_day:day,p_enabled:enabled,p_vat:vat,p_commission:commission,p_fee_vat:feeVat,p_source:source}});
  async function publicPromotions(){const [offers]=await Promise.all([orderRpc("active_promotions",{}),pricePolicy()]);return offers;}
  const promotionList=offset=>orderRpc("promotion_list",{p_offset:offset},true);
  const promotionSave=(id,revision,data)=>orderRpc("promotion_save",{p_id:id,p_revision:revision,p_data:data},true);
  const promotionPause=(id,revision)=>orderRpc("promotion_pause",{p_id:id,p_revision:revision},true);
  const returnOrder=(id,kind,reason,quantities)=>orderRpc("return_order",{p_id:id,p_kind:kind,p_reason:reason,p_restock:quantities},true);
  const changeOrder=(id,action)=>orderRpc("change_order",{p_id:id,p_action:action},true);
  const managementCosts=(search,offset)=>orderRpc("management_costs",{p_search:search,p_offset:offset},true);
  const managementSetCost=(sku,cost)=>orderRpc("management_set_cost",{p_sku:sku,p_cost:cost},true);
  const managementMovements=(search,offset,from,to)=>orderRpc("management_movements",{p_search:search,p_offset:offset,p_from:from,p_to:to},true);
  const managementReport=(from,to,offset)=>orderRpc("management_report",{p_from:from,p_to:to,p_offset:offset},true);
  const stockAlerts=(search,filter,category,offset)=>orderRpc("stock_alerts",{p_search:search,p_filter:filter,p_category:category,p_offset:offset},true);
  const setStockMinimum=(sku,minimum,name)=>orderRpc("set_stock_minimum",{p_sku:sku,p_minimum:minimum,p_name:name},true);
  const suppliersList=(search,filter,offset)=>orderRpc("suppliers_list",{p_search:search,p_filter:filter,p_offset:offset},true);
  const supplierSave=(id,revision,data)=>orderRpc("supplier_save",{p_id:id,p_revision:revision,p_data:data},true);
  const supplierProducts=(search,mode,supplier,offset)=>orderRpc("supplier_products",{p_search:search,p_mode:mode,p_supplier:supplier,p_offset:offset},true);
  const supplierAssign=(sku,name,supplier,reference,revision)=>orderRpc("supplier_assign",{p_sku:sku,p_name:name,p_supplier:supplier,p_reference:reference,p_revision:revision},true);
  const receiptCatalog=(search,offset)=>orderRpc("receipt_catalog",{p_search:search,p_offset:offset},true);
  const receivePurchase=body=>orderRpc("receive_purchase",body,true);
  const voidPurchase=(id,reason)=>orderRpc("void_purchase",{p_id:id,p_reason:reason},true);
  const expenseSave=body=>orderRpc("expense_save",body,true);
  const expenseVoid=(id,reason)=>orderRpc("expense_void",{p_id:id,p_reason:reason},true);
  const financeList=(type,from,to,offset)=>orderRpc("finance_list",{p_type:type,p_from:from,p_to:to,p_offset:offset},true);
  const analytics=(from,to,group)=>orderRpc("analytics",{p_from:from,p_to:to,p_group:group},true);
  const crmList=(search,filter,offset,download=false)=>orderRpc("crm_list",{p_search:search,p_filter:filter,p_offset:offset,p_export:download},true);
  const crmHistory=(key,offset)=>orderRpc("crm_history",{p_key:key,p_offset:offset},true);
  const crmPermission=(body)=>orderRpc("crm_set_permission",body,true);
  const posRegister=body=>orderRpc(body.p_customer?"cash_pos_register_customer":"cash_pos_register",body,true);
  const posFindCustomer=(email,phone)=>orderRpc("cash_pos_find_customer",{p_email:email,p_phone:phone},true);
  const posHistory=offset=>orderRpc("pos_history",{p_offset:offset},true);
  const cashDashboard=offset=>orderRpc("cash_dashboard",{p_offset:offset},true);
  const cashDetail=(id,offset)=>orderRpc("cash_detail",{p_id:id,p_offset:offset},true);
  const cashArchiveTest=body=>orderRpc("cash_archive_test",body,true);
  const cashTestHistory=()=>orderRpc("cash_test_history",{},true);
  const cashAction=body=>orderRpc("cash_action",body,true);
  const resetPreview=()=>orderRpc("operations_reset_preview",{},true);
  const resetApply=body=>orderRpc("operations_reset_apply",body,true);
  const resetHistory=()=>orderRpc("operations_reset_history",{},true);
  const resetDownload=id=>orderRpc("operations_reset_download",{p_id:id},true);
  const backupSnapshot=()=>request("/rest/v1/rpc/emily_backup_snapshot_v26",{method:"POST",body:{},auth:true});
  const activityList=(from,to,kind,search,offset)=>orderRpc("activity_list",{p_from:from,p_to:to,p_kind:kind,p_search:search,p_offset:offset},true);
  const staffList=offset=>orderRpc("staff_list",{p_offset:offset},true);
  const staffSet=body=>orderRpc("staff_set",body,true);
  async function staffInvite(body){
    if(session?.role!=="admin")throw Error("Solo el administrador puede invitar empleados.");
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),45000);
    try{return await request("/functions/v1/emily-staff-invite",{method:"POST",body,auth:true,signal:ctl.signal});}
    catch(err){if(err.name==="AbortError")throw Error("No se confirmó la invitación. Actualiza el listado antes de reintentar.");throw err;}
    finally{clearTimeout(timer);}
  }

  // Galería independiente; el token de sesión permanece dentro de este módulo.
  const galleryBucket="emily-product-media";
  const gallerySku=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
  const galleryPath=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|mp4)$/;
  function galleryURL(path){
    if(!galleryPath.test(path))throw Error("Referencia de archivo inválida.");
    return url+"/storage/v1/object/public/"+galleryBucket+"/"+path.split("/").map(encodeURIComponent).join("/");
  }
  async function galleryCovers(ids){
    if(Array.isArray(ids)){
      const valid=[...new Set(ids.filter(x=>typeof x==="string"&&gallerySku.test(x)))],result=[];
      for(let i=0;i<valid.length;i+=40){
        const sku=valid.slice(i,i+40).map(x=>'"'+x+'"').join(",");
        const rows=await request("/rest/v1/emily_product_gallery?select=sku,cover_path&cover_path=not.is.null&sku=in."+encodeURIComponent("("+sku+")"));
        if(!Array.isArray(rows))throw Error("No se pudo consultar la portada.");
        result.push(...rows);
      }
      return result;
    }
    const result=[];let offset=0;
    for(;;){
      const rows=await request("/rest/v1/emily_product_gallery?select=sku,cover_path&cover_path=not.is.null&order=sku.asc&limit=200&offset="+offset);
      if(!Array.isArray(rows))throw Error("No se pudo consultar la portada.");
      result.push(...rows);if(rows.length<200)return result;offset+=rows.length;
    }
  }
  async function galleryGet(sku,admin=false){
    if(!gallerySku.test(sku))throw Error("Referencia inválida.");
    const rows=await request("/rest/v1/emily_product_gallery?select=sku,product_name,version,items,cover_path&sku=eq."+encodeURIComponent(sku)+"&limit=1",{auth:admin});
    if(!Array.isArray(rows))throw Error("No se pudo consultar la galería.");
    return rows[0]||null;
  }
  function gallerySession(){
    requireConfig();
    if(!session||Date.now()>=session.expires||session.role!=="admin")throw Error("Inicia sesión como administrador para gestionar la galería.");
    return {apikey:key,Authorization:"Bearer "+session.token};
  }
  async function gallerySave(body){
    gallerySession();
    return request("/rest/v1/rpc/emily_gallery_save",{method:"POST",body,auth:true});
  }
  async function galleryUpload(path,file){
    if(!galleryPath.test(path)||!(file instanceof Blob))throw Error("Archivo inválido.");
    const mime=path.endsWith(".jpg")?"image/jpeg":"video/mp4";
    if(file.type!==mime||file.size<1||file.size>10485760)throw Error("Formato o tamaño de archivo inválido.");
    const headers={...gallerySession(),"Content-Type":mime,"x-upsert":"false","cache-control":"max-age=31536000"};
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),120000);
    try{
      const res=await fetch(url+"/storage/v1/object/"+galleryBucket+"/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers,body:file,credentials:"omit",redirect:"error",signal:ctl.signal});
      if(!res.ok){
        if(res.status===409){const found=await fetch(galleryURL(path),{method:"HEAD",cache:"no-store",credentials:"omit",signal:ctl.signal});if(found.ok&&Number(found.headers.get("Content-Length"))===file.size&&found.headers.get("Content-Type")?.split(";")[0]===mime)return;}
        throw Error("No se pudo subir el archivo ("+res.status+"). Comprueba espacio, conexión y formato.");
      }
    }catch(err){if(err.name==="AbortError")throw Error("Se agotó el tiempo de carga. Reintenta con buena conexión.");throw err;}
    finally{clearTimeout(timer);}
  }
  async function galleryDelete(paths){
    if(!Array.isArray(paths)||paths.some(p=>!galleryPath.test(p)))throw Error("Rutas inválidas.");
    if(!paths.length)return;
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),35000);
    try{const res=await fetch(url+"/storage/v1/object/"+galleryBucket,{method:"DELETE",headers:{...gallerySession(),"Content-Type":"application/json"},body:JSON.stringify({prefixes:paths}),credentials:"omit",redirect:"error",signal:ctl.signal});if(!res.ok)throw Error("No se pudo liberar el almacenamiento del archivo.");}
    finally{clearTimeout(timer);}
  }
  const paymentTestPrepare=()=>request("/functions/v1/emily-payphone-payments",{method:"POST",auth:true,body:{action:"prepare"}});
  const paymentHistory=offset=>orderRpc("payment_history",{p_offset:offset},true);
  const paymentPrepareOrder=(orderId,code)=>request("/functions/v1/emily-payphone-payments",{method:"POST",body:{action:"prepare_order",orderId,code}});
  const paymentReconcile=(clientTransactionId,id)=>request("/functions/v1/emily-payphone-payments",{method:"POST",auth:true,body:{action:"reconcile",clientTransactionId,id}});
  const accessRole=()=>session?.role||null;
  const accountId=()=>session?.userId||null;
  async function dispatchData(keys,value=null){
    if(accessRole()!=='admin')throw Error('Solo administración');
    const owner=accountId();
    const data=await request('/rest/v1/rpc/emily_dispatch_v1',{method:'POST',auth:true,body:{p_keys:keys,p_value:value}});
    if(!owner||accountId()!==owner||accessRole()!=='admin'||!data||typeof data!=='object')throw Error('Revisa tu sesión');
    return data;
  }
  return {dispatchData,cardPaymentStatus,pricePolicy,priceSchedule,saveShippingQuote,paymentTestPrepare,paymentHistory,paymentPrepareOrder,paymentReconcile,catalogState:state,adminMeta,adminPage,adminLookup,publishPatch,catalogMeta,catalogPage,catalogItems,galleryCovers,galleryGet,galleryURL,gallerySave,galleryUpload,galleryDelete,resetPreview,resetApply,resetHistory,resetDownload,quoteList,quoteSave,quoteAction,publicPromotions,promotionList,promotionSave,promotionPause,returnOrder,activityList,staffList,staffSet,staffInvite,accessRole,accountId,backupSnapshot,cashDashboard,cashDetail,cashAction,cashArchiveTest,cashTestHistory,posRegister,posFindCustomer,posHistory,crmList,crmHistory,crmPermission,analytics,receiptCatalog,receivePurchase,voidPurchase,expenseSave,expenseVoid,financeList,suppliersList,supplierSave,supplierProducts,supplierAssign,stockAlerts,setStockMinimum,managementCosts,managementSetCost,managementMovements,managementReport,ordersReady,createOrder,trackOrder,listOrders,orderEmailSummary,changeOrder,requested,configured,protectAuth,enrollMfa,signIn,signOut,sendRecovery,verifyRecovery,setRecoveredPassword,publicCatalog,publish,readTheme,saveTheme,lookupProduct};
})();
