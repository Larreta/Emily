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
      if((path.includes("/rpc/emily_staff_")||path.includes("/rpc/emily_publish"))&&code==="P0001"&&typeof data.message==="string")throw Error(data.message);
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
  async function signIn(email,password){
    session=null;
    const data=await request("/auth/v1/token?grant_type=password",{method:"POST",body:{email,password}});
    if(!data?.access_token||!data.user?.id)throw Error("No se pudo iniciar sesión.");
    session={token:data.access_token,expires:Date.now()+Number(data.expires_in||3600)*1000,email:data.user.email||email,userId:data.user.id};
    try{
      const role=await request("/rest/v1/rpc/emily_my_role",{method:"POST",body:{},auth:true});
      if(!["admin","seller","inventory","cashier"].includes(role))throw Error("Esta cuenta no tiene un rol activo en Emily. Contacta al administrador.");
      session.role=role;
      return {email:session.email,expires:session.expires,role};
    }catch(err){await signOut();throw err;}
  }
  async function sendRecovery(email){
    await request("/auth/v1/recover",{method:"POST",body:{email}});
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
    const data=await request("/auth/v1/verify",{method:"POST",body:verification});
    if(!data?.access_token||!data.user?.id||String(data.user.email||"").toLowerCase()!==email.toLowerCase())throw Error("No se pudo verificar el código.");
    session={token:data.access_token,expires:Date.now()+Number(data.expires_in||3600)*1000,email:data.user.email,userId:data.user.id,recovery:true};
    try{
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
  const createOrder=body=>orderRpc("create_order",body);
  const trackOrder=(id,code)=>orderRpc("track_order",{p_id:id,p_code:code});
  const orderEmailSummary=()=>orderRpc("order_email_summary",{},true);
  const listOrders=(status,offset,search)=>orderRpc("list_orders",{p_status:status,p_offset:offset,p_search:search},true);
  const quoteList=(status,search,offset)=>orderRpc("quote_list",{p_status:status,p_search:search,p_offset:offset},true);
  const quoteSave=(request,customer,lines,until)=>orderRpc("quote_save",{p_request:request,p_customer:customer,p_lines:lines,p_valid_until:until},true);
  const quoteAction=(id,revision,action)=>orderRpc("quote_action",{p_id:id,p_revision:revision,p_action:action},true);
  const publicPromotions=()=>orderRpc("active_promotions",{});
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
  const backupSnapshot=()=>orderRpc("backup_snapshot",{},true);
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
  const accessRole=()=>session?.role||null;
  const accountId=()=>session?.userId||null;
  return {resetPreview,resetApply,resetHistory,resetDownload,quoteList,quoteSave,quoteAction,publicPromotions,promotionList,promotionSave,promotionPause,returnOrder,activityList,staffList,staffSet,staffInvite,accessRole,accountId,backupSnapshot,cashDashboard,cashDetail,cashAction,cashArchiveTest,cashTestHistory,posRegister,posFindCustomer,posHistory,crmList,crmHistory,crmPermission,analytics,receiptCatalog,receivePurchase,voidPurchase,expenseSave,expenseVoid,financeList,suppliersList,supplierSave,supplierProducts,supplierAssign,stockAlerts,setStockMinimum,managementCosts,managementSetCost,managementMovements,managementReport,ordersReady,createOrder,trackOrder,listOrders,orderEmailSummary,changeOrder,requested,configured,signIn,signOut,sendRecovery,verifyRecovery,setRecoveredPassword,publicCatalog,publish,readTheme,saveTheme,lookupProduct};
})();
