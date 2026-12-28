"use strict";
window.STORE_CRM=(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),money=v=>Number(v||0).toLocaleString("en-US",{style:"currency",currency:"USD"}),today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Guayaquil",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const fmt=d=>d?new Date(d).toLocaleString("es-EC",{timeZone:"America/Guayaquil",year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"—";
 const labels={allowed:"Autorizado",blocked:"No contactar",unknown:"Sin autorización"},channels={whatsapp:"WhatsApp",email:"Correo"},states={pending:"Pendiente",confirmed:"Confirmado",shipped:"Enviado",delivered:"Entregado",cancelled:"Cancelado",returned:"Devuelto"};
 const metric=items=>items.map(([label,v])=>'<div><span>'+esc(label)+'</span><strong>'+esc(v)+'</strong></div>').join("");
 const tag=s=>'<span class="crm-tag '+(s==="allowed"||s==="blocked"?s:"")+'">'+esc(labels[s]||labels.unknown)+'</span>';
 const empty=t=>'<p class="crm-empty">'+esc(t)+'</p>';
 const cell=v=>{let s=String(v??"");if(typeof v!=="number"&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 function exportCsv(data){
  const rows=[["Nombre","Correo","Teléfono","Ciudad","Solicitudes","Compras confirmadas","Total productos USD","Último pedido","Permiso WhatsApp","Permiso correo"]];
  for(const c of data.clients)rows.push([c.name,c.email,c.phone,c.city,c.requests,c.purchases,c.sales,c.last_request,labels[c.whatsapp],labels[c.email_permission]]);
  // Fórmulas deshabilitadas, teléfono como texto para conservar los ceros.
  const csv="\uFEFF"+rows.map((r,i)=>r.map((v,j)=>cell(i&&j===2?"'"+v:v)).join(";")).join("\r\n");
  const a=document.createElement("a"),u=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.href=u;a.download="Emily-clientes-"+today()+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 function init(cloud){
  const dialog=$("crmDialog");if(!dialog||!cloud||dialog.dataset.ready)return;dialog.dataset.ready="1";
  let offset=0,total=0,historyOffset=0,historyTotal=0,seq=0,busy=false,loading=false,mode="directory",key=null,clients=new Map(),profile=null,permissions=[],editing=null,filter=null;
  const status=(text,type="")=>{$("crmStatus").textContent=text;$("crmStatus").className="status "+type;};
  function controls(){
   $("crmPrev").disabled=busy||loading||offset===0;$("crmNext").disabled=busy||loading||offset+30>=total;
   $("crmHistoryPrev").disabled=busy||loading||historyOffset===0;$("crmHistoryNext").disabled=busy||loading||historyOffset+20>=historyTotal;
   $("crmExport").disabled=busy||loading||!filter||!total;
   $("crmClose").disabled=busy;$("crmBack").disabled=busy;
  }
  function setBusy(v){
   busy=v;dialog.querySelectorAll("button,input,select").forEach(el=>{if(v){el.dataset.crmDisabled=String(el.disabled);el.disabled=true;}else if("crmDisabled" in el.dataset){el.disabled=el.dataset.crmDisabled==="true";delete el.dataset.crmDisabled;}});controls();
  }
  function clearEditor(force=false){
   if(editing&&!force&&!confirm("¿Descartar los cambios del permiso sin guardar?"))return false;
   editing=null;$("crmPermissionForm").hidden=true;return true;
  }
  const contact=c=>'<div class="crm-contact"><p>'+esc(c.email)+'</p><p>'+esc(c.phone)+' · '+esc(c.city||"Ciudad no informada")+'</p></div>';
  function renderDirectory(d){
   if(!d||!d.stats||!Array.isArray(d.clients))throw Error("Respuesta de clientes inválida.");
   const s=d.stats;$("crmMetrics").innerHTML=metric([["Clientes",s.clients],["Con compras",s.buyers],["Frecuentes",s.frequent],["Compras confirmadas",money(s.sales)],["Permiso WhatsApp",s.whatsapp_allowed],["Permiso correo",s.email_allowed]]);
   clients=new Map(d.clients.map(c=>[c.client_key,c]));
   $("crmRows").innerHTML=d.clients.length?d.clients.map(c=>'<article class="crm-card"><header><div><h3>'+esc(c.name||"Sin nombre")+'</h3><small>'+esc(c.purchases)+' compras · '+esc(c.requests)+' solicitudes</small></div><strong>'+money(c.sales)+'</strong></header>'+contact(c)+'<small>Último pedido: '+esc(fmt(c.last_request))+'</small><div class="crm-tags"><small>WhatsApp</small>'+tag(c.whatsapp)+'<small>Correo</small>'+tag(c.email_permission)+'</div><button type="button" class="secondary" data-crm-client="'+esc(c.client_key)+'">Ver historial y permisos</button></article>').join(""):empty("No hay clientes para esta búsqueda. Las fichas se crean a partir de pedidos reales.");
   $("crmPage").textContent=total?((offset+1)+"–"+Math.min(offset+30,total)+" de "+total):"0 clientes";
  }
  async function loadDirectory(message=""){
   if(busy)return;const g=++seq;mode="directory";key=null;loading=true;filter=null;$("crmDirectory").hidden=false;$("crmDetail").hidden=true;$("crmRows").textContent="";status("Consultando clientes…");controls();
   const f={search:$("crmSearch").value.trim(),kind:$("crmKind").value};
   try{const d=await cloud.crmList(f.search,f.kind,offset);if(g!==seq||!dialog.open)return;total=Number(d.total)||0;if(offset&&offset>=total){offset=Math.floor(Math.max(total-1,0)/30)*30;return loadDirectory(message);}renderDirectory(d);filter=f;status(message||"Clientes actualizados.");}
   catch(e){if(g===seq){total=0;$("crmMetrics").textContent="";status(e.message||"No se pudieron consultar los clientes.","error");}}
   finally{if(g===seq){loading=false;controls();}}
  }
  function renderDetail(d){
   if(!d||!d.client||!Array.isArray(d.orders)||!Array.isArray(d.permissions))throw Error("Historial inválido.");
   profile=d.client;permissions=d.permissions;
   $("crmProfile").innerHTML='<article class="crm-profile"><header><div><h3>'+esc(profile.name||"Sin nombre")+'</h3><small>'+esc(profile.purchases)+' compras confirmadas · '+esc(profile.requests)+' solicitudes</small></div><strong>'+money(profile.sales)+'</strong></header>'+contact(profile)+'<small>Último pedido: '+esc(fmt(profile.last_request))+' · Última compra: '+esc(fmt(profile.last_purchase))+'</small></article>';
   $("crmPermissionRows").innerHTML=Object.keys(channels).map(k=>{const p=permissions.find(x=>x.channel===k);return '<div class="crm-permission-row"><div><strong>'+channels[k]+'</strong> '+tag(p?.state||"unknown")+(p?'<small>'+esc(p.evidence_date)+' · '+esc(p.source)+'</small>':'<small>No hay evidencia registrada.</small>')+'</div><button class="secondary" type="button" data-crm-channel="'+k+'">Editar permiso</button></div>';}).join("");
   $("crmHistory").innerHTML=d.orders.length?d.orders.map(o=>'<details class="crm-order"><summary><span>PED-'+String(o.id).padStart(6,"0")+' · '+esc(states[o.status]||o.status)+' · '+(o.channel==="pos"?"Local":"Web")+'</span><strong>'+money(o.total)+'</strong></summary><small>'+esc(fmt(o.created_at))+'</small>'+(o.lines?.length?'<ul>'+o.lines.map(l=>'<li>'+esc(l.name||l.id)+' · '+esc(l.size||"")+' / '+esc(l.color||"")+' · '+esc(l.qty)+' × '+money(l.unit_price)+'</li>').join("")+'</ul>':'<small>Solicitud sin productos.</small>')+'</details>').join(""):empty("No hay pedidos.");
   $("crmHistoryPage").textContent=historyTotal?((historyOffset+1)+"–"+Math.min(historyOffset+20,historyTotal)+" de "+historyTotal):"0 pedidos";
  }
  async function loadHistory(message=""){
   if(busy||!key)return;const g=++seq,k=key;loading=true;mode="detail";$("crmDirectory").hidden=true;$("crmDetail").hidden=false;$("crmHistory").textContent="";status("Consultando historial…");controls();
   try{const d=await cloud.crmHistory(k,historyOffset);if(g!==seq||key!==k||!dialog.open)return;historyTotal=Number(d.total)||0;renderDetail(d);status(message||"Historial actualizado.");}
   catch(e){if(g===seq){$("crmProfile").textContent="";$("crmPermissionRows").textContent="";status(e.message||"No se pudo consultar el historial.","error");}}
   finally{if(g===seq){loading=false;controls();}}
  }
  function openEditor(channel){
   if(busy||loading||!clearEditor())return;
   const p=permissions.find(x=>x.channel===channel);editing={channel,revision:p?.revision||0};
   $("crmPermissionTitle").textContent="Permiso de "+channels[channel];$("crmPermissionState").value=p?.state||"unknown";
   $("crmPermissionDate").min="2000-01-01";$("crmPermissionDate").max=today();$("crmPermissionDate").value=today();
   $("crmPermissionSource").value="";$("crmPermissionConfirm").checked=false;toggleConfirm();$("crmPermissionForm").hidden=false;$("crmPermissionForm").scrollIntoView({block:"nearest"});
  }
  function toggleConfirm(){const allowed=$("crmPermissionState").value==="allowed";$("crmConfirmWrap").hidden=!allowed;$("crmPermissionConfirm").required=allowed;if(!allowed)$("crmPermissionConfirm").checked=false;}
  $("crmOpen").onclick=()=>{if(dialog.open)return;offset=0;$("crmSearch").value="";$("crmKind").value="all";dialog.showModal();loadDirectory();};
  const close=()=>{if(!busy&&clearEditor()){seq++;dialog.close();}};$("crmClose").onclick=close;dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
  $("crmFilter").onsubmit=e=>{e.preventDefault();if(busy)return;offset=0;loadDirectory();};
  ["crmSearch","crmKind"].forEach(id=>$(id).addEventListener("input",()=>{seq++;loading=false;filter=null;clients.clear();$("crmRows").textContent="";total=0;status("Pulsa Buscar para consultar el filtro.");controls();}));
  $("crmPrev").onclick=()=>{offset=Math.max(0,offset-30);loadDirectory();};$("crmNext").onclick=()=>{offset+=30;loadDirectory();};
  $("crmRows").onclick=e=>{const b=e.target.closest("[data-crm-client]");if(!b||busy||loading||!clients.has(b.dataset.crmClient))return;key=b.dataset.crmClient;historyOffset=0;profile=null;permissions=[];$("crmProfile").textContent="";$("crmPermissionRows").textContent="";clearEditor(true);loadHistory();};
  $("crmBack").onclick=()=>{if(!busy&&clearEditor())loadDirectory();};
  $("crmHistoryPrev").onclick=()=>{if(clearEditor()){historyOffset=Math.max(0,historyOffset-20);loadHistory();}};$("crmHistoryNext").onclick=()=>{if(clearEditor()){historyOffset+=20;loadHistory();}};
  $("crmPermissionRows").onclick=e=>{const b=e.target.closest("[data-crm-channel]");if(b&&channels[b.dataset.crmChannel])openEditor(b.dataset.crmChannel);};
  $("crmPermissionState").onchange=toggleConfirm;$("crmPermissionCancel").onclick=()=>clearEditor();
  $("crmPermissionForm").onsubmit=async e=>{e.preventDefault();if(busy||loading||!editing||!key)return;
   const state=$("crmPermissionState").value,source=$("crmPermissionSource").value.trim();
   if(!source||state==="allowed"&&!$("crmPermissionConfirm").checked){status("Indica la constancia del permiso y confirma la autorización expresa.","error");return;}
   const body={p_key:key,p_channel:editing.channel,p_state:state,p_source:source,p_date:$("crmPermissionDate").value,p_revision:editing.revision};
   setBusy(true);status("Guardando permiso…");let saved=false;
   try{await cloud.crmPermission(body);clearEditor(true);saved=true;}
   catch(err){status(err.message||"No se pudo guardar el permiso.","error");}
   finally{setBusy(false);}
   if(saved)loadHistory("Permiso registrado. No se enviaron mensajes.");
  };
  $("crmExport").onclick=async()=>{if(!filter||busy||loading||!total)return;const f={...filter};setBusy(true);status("Preparando archivo privado…");
   try{const d=await cloud.crmList(f.search,f.kind,0,true);if(!Array.isArray(d.clients)||d.clients.length!==Number(d.total))throw Error("La descarga no está completa.");exportCsv(d);status("Archivo preparado. Consérvalo de forma privada.");}
   catch(e){status(e.message||"No se pudo exportar.","error");}finally{setBusy(false);}
  };
 }
 return {init};
})();
