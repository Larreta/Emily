"use strict";
window.STORE_ROLES=(()=>{
 const $=id=>document.getElementById(id);
 const names={admin:"Administrador",seller:"Vendedor",inventory:"Inventario",cashier:"Cajero"};
 const label=role=>names[role]||"Sin acceso";
 function apply(role){
  if(!Object.hasOwn(names,role))throw Error("Rol no autorizado.");
  document.body.dataset.accessRole=role;
  $("roleBadge").textContent=label(role);
  if(role!=="admin"){
   const config={
    seller:["Pedidos web","Gestiona solicitudes, confirma y actualiza pedidos de la tienda.","Los pedidos web descuentan stock al confirmarse. No tienes acceso a caja ni a costos.","Pedidos web"],
    cashier:["Caja y punto de venta","Registra ventas y movimientos del local.","Consulta las ventas del mostrador y sus devoluciones. Los pedidos web no están incluidos.","Ventas del local"],
    inventory:["Productos e inventario","Registra nuevos modelos, genera etiquetas y ajusta existencias.","Publica los cambios de stock en la tienda. Los precios y las fichas existentes se modifican desde administración.",""]
   }[role];
   $("roleHeading").textContent=config[0];$("roleDescription").textContent=config[1];$("roleNotice").textContent=config[2];
   if(config[3]){$("ordersOpen").textContent=config[3];$("ordersTitle").textContent=config[3];}
   $("status").textContent=role==="inventory"?"Registra nuevos artículos o ajusta sus existencias.":"Selecciona una herramienta para comenzar.";
   if(role==="inventory"){
    $("help").innerHTML="<h2>Cómo actualizar el inventario</h2><p>Registra un producto nuevo o lee una etiqueta QR. Ajusta las unidades de los productos existentes y pulsa <strong>Publicar en tienda</strong>. Solo administración puede cambiar fichas y precios existentes.</p>";
    $("scanMode").querySelector('option[value="sale"]').textContent="Ajuste de salida";
   }
  }
 }
 function init(cloud){
  const dialog=$("staffDialog");if(!dialog||dialog.dataset.ready)return;dialog.dataset.ready="true";
  let page=0,total=0,rows=[],editing=null,busy=false,generation=0;
  const status=(msg,error=false)=>{$("staffStatus").textContent=msg;$("staffStatus").className="status "+(error?"error":"");};
  const controls=active=>{busy=active;for(const e of dialog.querySelectorAll("input,select,button"))e.disabled=active;
   if(!active){$("staffEmail").disabled=!!editing;$("staffPrev").disabled=page===0;$("staffNext").disabled=page+25>=total;}};
  function syncMode(){
   const exists=$("staffMode").value==="existing";
   $("staffModeWrap").hidden=!!editing;
   $("staffEnabledWrap").hidden=!editing&&!exists;
   if(!editing){$("staffFormTitle").textContent=exists?"Autorizar empleado":"Crear empleado";$("staffSave").textContent=exists?"Autorizar acceso":"Crear e invitar";}
  }
  function reset(){
   editing=null;$("staffForm").reset();$("staffEmail").disabled=false;$("staffEnabled").checked=true;
   syncMode();$("staffCancelEdit").hidden=true;
  }
  const node=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el;};
  function render(){
   const root=$("staffList");root.replaceChildren();
   if(!rows.length)root.append(node("p","Aún no hay empleados asignados.","small-help"));
   for(const row of rows){
    const card=node("article",undefined,"staff-row"),copy=node("div");
    copy.append(node("strong",row.email||"Cuenta sin correo"),node("span",label(row.access_role)+" · "+(row.enabled?"Activo":"Desactivado")),node("small",row.banned?"Cuenta bloqueada en Supabase":row.confirmed?"Correo confirmado":"Invitación pendiente · correo sin confirmar"));
    const edit=node("button","Editar permisos","secondary");edit.type="button";edit.addEventListener("click",()=>{
     if(busy)return;editing=row;$("staffEmail").value=row.email||"";$("staffEmail").disabled=true;$("staffRole").value=row.access_role;$("staffEnabled").checked=row.enabled;
     syncMode();$("staffFormTitle").textContent="Editar permisos";$("staffSave").textContent="Guardar permisos";$("staffCancelEdit").hidden=false;
     $("staffForm").scrollIntoView({behavior:"smooth",block:"start"});$("staffRole").focus();
    });
    const actions=node("div",undefined,"staff-row-actions");actions.append(edit);
    if(!row.confirmed&&!row.banned&&row.enabled){
     const resend=node("button","Reenviar invitación","secondary");resend.type="button";
     resend.addEventListener("click",async()=>{
      if(busy||!confirm("¿Reenviar la invitación a "+row.email+"?"))return;
      controls(true);status("Solicitando correo de invitación…");let ok=false;
      try{const result=await cloud.staffInvite({action:"resend",email:row.email});if(result?.status!=="resent")throw Error("No se confirmó el reenvío.");ok=true;}
      catch(err){status(err.message,true);}finally{controls(false);}
      if(ok)await load("Invitación reenviada. El empleado debe revisar su correo.");
     });actions.append(resend);
    }card.append(copy,actions);root.append(card);
   }
   $("staffPage").textContent=total?(page+1)+"–"+Math.min(page+25,total)+" de "+total:"0 empleados";
  }
  async function load(message=""){
   if(busy)return;
   const g=++generation;controls(true);status("Cargando usuarios…");
   try{
    const data=await cloud.staffList(page);if(g!==generation)return;
    if(!data||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total))throw Error("No se pudo verificar la lista.");
    rows=data.rows;total=data.total;render();status(message||"Permisos actualizados.");
   }catch(err){rows=[];total=0;render();status(err.message,true);}
   finally{if(g===generation)controls(false);}
  }
  $("staffOpen").onclick=()=>{if(dialog.open)return;reset();page=0;dialog.showModal();load();};
  $("staffClose").onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  $("staffCancelEdit").onclick=reset;
  $("staffMode").onchange=syncMode;
  $("staffReload").onclick=()=>{reset();load();};
  $("staffPrev").onclick=()=>{if(!busy&&page>0){reset();page=Math.max(0,page-25);load();}};
  $("staffNext").onclick=()=>{if(!busy&&page+25<total){reset();page+=25;load();}};
  $("staffForm").onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   const email=$("staffEmail").value.trim(),role=$("staffRole").value,creating=!editing&&$("staffMode").value==="create",enabled=creating||$("staffEnabled").checked;
   if(!email||!["seller","inventory","cashier"].includes(role))return;
   if(!confirm((creating?"¿Crear cuenta y enviar una invitación a ":editing?"¿Actualizar los permisos de ":"¿Autorizar a ")+email+" como "+label(role)+" con acceso "+(enabled?"activo":"desactivado")+"?"))return;
   controls(true);status(creating?"Creando cuenta y enviando invitación…":"Guardando permisos…");
   let succeeded=false;
   try{
    if(creating){
     const result=await cloud.staffInvite({action:"create",email,role});
     if(result?.status!=="created"||result.role!==role)throw Error("No se pudo confirmar la invitación. Actualiza antes de reintentar.");
    }else{
     const result=await cloud.staffSet({p_id:editing?.user_id??null,p_email:editing?null:email,p_role:role,p_enabled:enabled,p_revision:editing?.revision??0});
     if(!result||result.access_role!==role||result.enabled!==enabled)throw Error("No se pudo confirmar el resultado. Actualiza antes de reintentar.");
    }
    reset();page=0;succeeded=true;
   }catch(err){status(err.message,true);}
   finally{controls(false);}
   if(succeeded)await load(creating?"Cuenta creada e invitación enviada. El empleado debe confirmar su correo y crear su contraseña.":"Permisos guardados correctamente.");
  };
 }
 return {label,apply,init};
})();
