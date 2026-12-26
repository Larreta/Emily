"use strict";
window.STORE_ACTIVITY=(()=>{
 const $=id=>document.getElementById(id), money=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}), day=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Guayaquil"});
 const when=new Intl.DateTimeFormat("es-EC",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Guayaquil"});
 const categories={orders:"Pedidos y ventas",inventory:"Movimientos de stock",cash:"Caja",finance:"Compras y gastos",clients:"Preferencias de clientes",staff:"Usuarios y permisos",promotions:"Promociones",quotes:"Cotizaciones"};
 const actions={web_received:"Solicitud registrada",quote_created:"Cotización emitida",quote_converted:"Cotización convertida",quote_cancelled:"Cotización cancelada",web_confirmed:"Pedido confirmado",web_cancelled:"Pedido web cancelado",web_shipped:"Pedido web enviado",web_delivered:"Pedido web entregado",web_returned:"Devolución web",pos_pos_received:"Venta de mostrador",pos_confirmed:"Venta confirmada",pos_delivered:"Venta entregada",pos_cancelled:"Venta cancelada",pos_returned:"Devolución de mostrador",entry:"Entrada de stock",adjustment_out:"Salida por ajuste",sale:"Salida por venta",return:"Reposición por devolución",purchase:"Compra recibida",purchase_void:"Compra anulada",expense:"Gasto registrado",open:"Caja abierta",close:"Caja cerrada",deposit:"Ingreso de efectivo",withdraw:"Retiro de efectivo",consent:"Preferencia de contacto actualizada",staff_latest:"Último cambio de permisos",promotion_latest:"Último cambio de promoción"};
 function node(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
 function today(){const parts=Object.fromEntries(day.formatToParts(new Date()).map(x=>[x.type,x.value]));return parts.year+"-"+parts.month+"-"+parts.day;}
 function daysAgo(n){const d=new Date(today()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10);}
 function init(cloud){
  const dlg=$("activityDialog");if(!dlg||dlg.dataset.ready)return;dlg.dataset.ready="1";
  let busy=false,offset=0,total=0,filters=null;
  const msg=(s,bad=false)=>{$("activityStatus").textContent=s;$("activityStatus").className="status "+(bad?"error":"");};
  const controls=()=>{for(const e of dlg.querySelectorAll("input,select,button"))e.disabled=busy;$("activityPrev").disabled=busy||offset===0;$("activityNext").disabled=busy||offset+40>=total;};
  function draw(rows){
   const list=$("activityList");list.replaceChildren();$("activityCount").textContent=total+" "+(total===1?"operación":"operaciones");
   $("activityPage").textContent=total?(offset+1)+"–"+Math.min(offset+40,total)+" de "+total:"0 resultados";
   if(!rows.length){list.append(node("p","No hay operaciones registradas con estos filtros.","small-help"));return;}
   for(const r of rows){
    const card=node("article",null,"activity-row"),head=node("div",null,"activity-top");
    let date;try{date=when.format(new Date(r.happened));}catch{date="Fecha no disponible";}
    const title=node("strong",actions[r.action]||String(r.action||"Operación registrada").replaceAll("_"," "));
    head.append(title,node("span",categories[r.category]||"Actividad","activity-category"));
    card.append(head,node("p",date+" · "+(r.actor_email||"Cuenta no disponible · "+String(r.actor||"").slice(0,8)),"activity-meta"));
    if(r.reference)card.append(node("p",r.reference,"activity-ref"));
    if(r.detail)card.append(node("p",r.detail,"activity-detail"));
    if(r.amount!=null&&Number.isFinite(Number(r.amount)))card.append(node("strong",money.format(Number(r.amount)),"activity-amount"));
    if(r.demo)card.append(node("span","Prueba / demostración","activity-demo"));
    list.append(card);
   }
  }
  async function load(){
   if(busy||!filters)return;
   busy=true;controls();msg("Consultando actividad…");
   try{
    const {from,to,kind,search}=filters;
    const data=await cloud.activityList(from,to,kind,search,offset);
    if(!data||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0)throw Error("No se pudo verificar la respuesta.");
    total=data.total;if(offset>=total&&offset!==0){offset=0;busy=false;return load();}
    draw(data.rows);msg("Consulta actualizada.");
   }catch(e){total=0;draw([]);msg(e.message||"No se pudo consultar la bitácora.",true);}
   finally{busy=false;controls();}
  }
  function select(){
   const from=$("activityFrom").value,to=$("activityTo").value;
   if(!from||!to||from>to||(Date.parse(to)-Date.parse(from))/86400000>366){msg("Elige un período válido de hasta 366 días.",true);return;}
   filters={from,to,kind:$("activityKind").value,search:$("activitySearch").value.trim()};offset=0;load();
  }
  $("activityOpen").onclick=()=>{if(dlg.open)return;$("activityFrom").value=daysAgo(6);$("activityTo").value=today();$("activityKind").value="all";$("activitySearch").value="";offset=total=0;draw([]);dlg.showModal();select();};
  $("activityClose").onclick=()=>{if(!busy)dlg.close();};
  dlg.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  $("activityForm").onsubmit=e=>{e.preventDefault();select();};
  $("activityPrev").onclick=()=>{if(!busy&&offset>0){offset=Math.max(0,offset-40);load();}};
  $("activityNext").onclick=()=>{if(!busy&&offset+40<total){offset+=40;load();}};
 }
 return {init};
})();
