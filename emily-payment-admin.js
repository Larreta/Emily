"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const $=id=>document.getElementById(id),button=$("paymentTestOpen"),dialog=$("paymentTestDialog"),cloud=window.EMILY_CLOUD;
 if(!button||!dialog||!cloud)return;
 const sync=()=>{button.hidden=cloud.accessRole()!=="admin"||$("adminMain").hidden;};
 new MutationObserver(sync).observe($("adminMain"),{attributes:true,attributeFilter:["hidden"]});sync();
 const fmt=cents=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(cents)/100);
 const states={preparing:"Preparando",prepared:"Esperando pago",verifying:"Verificando",paid:"Aprobado",cancelled:"Cancelado",expired:"Vencido",failed:"No confirmado",review:"Por conciliar"};
 let offset=0,loading=false;
 $("paymentTestClose").onclick=()=>dialog.close();
 button.onclick=()=>{if(cloud.accessRole()!=="admin")return;dialog.showModal();offset=0;load();};
 $("paymentNetExample").oninput=()=>{const n=window.EMILY_PRICE.gross($("paymentNetExample").value);$("paymentGrossExample").textContent=n===null?"—":"$"+n.toFixed(2);};
 async function load(){
  if(loading||cloud.accessRole()!=="admin")return;loading=true;
  const root=$("paymentHistory"),status=$("paymentHistoryStatus");status.textContent="Consultando transacciones…";
  try{
   const data=await cloud.paymentHistory(offset);if(!Array.isArray(data?.rows))throw Error("Historial no disponible.");
   $("paymentMode").textContent=data.live_enabled?"Producción configurada":"Modo de prueba";
   $("paymentModeDetail").textContent=data.live_enabled?"Los pagos reales dependen de la configuración del servidor.":"Los pagos de clientes aún no están habilitados. La prueba no afecta pedidos reales, ventas, caja ni inventario.";
   $("paymentTestPrepare").disabled=data.live_enabled;
   root.replaceChildren();
   for(const item of data.rows){
    const card=document.createElement("article");card.className="payment-history-row";
    const heading=document.createElement("div"),name=document.createElement("strong"),amount=document.createElement("strong");
    name.textContent=item.test?"Pedido ficticio":"PED-"+String(item.order_id).padStart(6,"0");
    amount.textContent=fmt(item.amount_cents);heading.append(name,amount);
    const meta=document.createElement("p");
    let when="";try{when=new Intl.DateTimeFormat("es-EC",{dateStyle:"short",timeStyle:"short",timeZone:"America/Guayaquil"}).format(new Date(item.created_at));}catch{}
    const expired=["prepared","preparing"].includes(item.state)&&new Date(item.expires_at)<new Date();
    meta.textContent=(states[expired?"expired":item.state]||"Por revisar")+" · "+when+(item.test?" · Stock ficticio: "+item.test_stock+" de 2":" · Envío: "+fmt(item.shipping_cents));
    card.append(heading,meta);
    if(item.reason){const p=document.createElement("p");p.textContent=item.reason;card.append(p);}
    if(item.state==="review"&&item.provider_id){
     const retry=document.createElement("button");retry.type="button";retry.className="secondary";retry.textContent="Consultar otra vez";
     retry.onclick=async()=>{retry.disabled=true;status.textContent="Conciliando la misma transacción…";try{const r=await cloud.paymentReconcile(item.tx,item.provider_id);status.textContent="Resultado: "+(states[r?.state]||"Por revisar");}catch(e){status.textContent=e.message||"No se pudo consultar.";}finally{retry.disabled=false;await load();}};card.append(retry);
    }
    root.append(card);
   }
   if(!data.rows.length){const p=document.createElement("p");p.className="small-help";p.textContent="Todavía no hay transacciones registradas.";root.append(p);}
   $("paymentHistoryPrev").disabled=offset===0;$("paymentHistoryNext").disabled=data.rows.length<25;
   status.textContent="Historial actualizado.";
  }catch(e){status.textContent=e.message||"No se pudo consultar el historial.";}finally{loading=false;}
 }
 $("paymentHistoryReload").onclick=()=>load();
 $("paymentHistoryPrev").onclick=()=>{if(!loading&&offset>0){offset-=25;load();}};
 $("paymentHistoryNext").onclick=()=>{if(!loading){offset+=25;load();}};
 $("paymentTestPrepare").onclick=async()=>{
  const status=$("paymentTestStatus"),link=$("paymentTestLink"),start=$("paymentTestPrepare");
  if(cloud.accessRole()!=="admin")return;
  start.disabled=true;link.hidden=true;link.removeAttribute("href");status.textContent="Creando pedido ficticio y conectando con Payphone…";
  try{
   const result=await cloud.paymentTestPrepare();if(result?.test!==true||!result?.url)throw Error("No se pudo preparar la prueba.");
   const url=new URL(result.url);if(url.origin!=="https://pay.payphonetodoesposible.com"||url.pathname!=="/Anonymous/Index")throw Error("Enlace de pago no válido.");
   link.href=url.href;link.hidden=false;status.textContent="Pedido ficticio preparado: $0,80 de productos + $0,20 de envío. Abre el formulario y verifica que indique TEST.";
  }catch(e){status.textContent=e.message||"Conexión no disponible.";}
  finally{start.disabled=false;offset=0;load();}
 };
});
