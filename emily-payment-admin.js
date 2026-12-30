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
 button.onclick=()=>{if(cloud.accessRole()!=="admin")return;dialog.showModal();offset=0;load();loadRates();};
 const tday=()=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Guayaquil"}).format(new Date());
 const basisPoints=(id,max)=>{const raw=$(id).value;const n=Number(raw);if(!raw||!Number.isFinite(n)||n<0||n>max||Math.abs(n*100-Math.round(n*100))>0.000001)throw Error("Revisa los porcentajes de tarifa.");return Math.round(n*100);};
 function draftRule(){return {enabled:$("pricePolicyEnabled").checked,vat_bps:basisPoints("rateProductVat",25),commission_bps:basisPoints("rateCommission",20),commission_vat_bps:basisPoints("rateFeeVat",25)};}
 function previewRate(){try{const n=Number($("paymentNetExample").value);if(!Number.isFinite(n)||n<0||$("paymentNetExample").value==="")throw Error();$("paymentGrossExample").textContent="$"+window.EMILY_PROMO.publishedBase({precio:n},draftRule()).toFixed(2);}catch{$("paymentGrossExample").textContent="—";}}
 async function loadRates(){const status=$("rateStatus");try{const r=await cloud.pricePolicy();for(const [id,val] of [["rateProductVat",r.vat_bps],["rateCommission",r.commission_bps],["rateFeeVat",r.commission_vat_bps]])$(id).value=val/100;$("pricePolicyEnabled").checked=r.enabled;$("rateDay").min=tday();$("rateDay").value=tday();$("pricePolicyCurrent").textContent=(r.enabled?"Cálculo comercial activo":"Cálculo desactivado · precios base conservados")+" · Vigencia: "+(r.effective_on||"—")+" · IVA estimado "+r.vat_bps/100+"% · Comisión "+r.commission_bps/100+"% + IVA de comisión "+r.commission_vat_bps/100+"%.";previewRate();$("rateSave").disabled=false;}catch(e){status.textContent="No se pudieron consultar tarifas: "+e.message;$("rateSave").disabled=true;}}
 for(const id of ["paymentNetExample","rateProductVat","rateCommission","rateFeeVat","pricePolicyEnabled"])$(id).addEventListener("input",previewRate);
 $("rateSave").onclick=async()=>{const b=$("rateSave"),status=$("rateStatus");if(cloud.accessRole()!=="admin")return;try{const r=draftRule(),day=$("rateDay").value,source=$("rateSource").value.trim();if(!day||source.length<5)throw Error("Indica la fecha de vigencia y la fuente oficial o motivo.");if(!window.confirm("¿Programar los precios de todo Emily desde "+day+"? Los precios base, pedidos existentes e inventario no se modifican."))return;b.disabled=true;await cloud.priceSchedule(day,r.enabled,r.vat_bps,r.commission_bps,r.commission_vat_bps,source);await loadRates();status.textContent="Tarifa guardada. Se aplicará desde la fecha indicada; los pedidos anteriores conservan los importes registrados.";$("rateSource").value="";}catch(e){status.textContent=e.message||"No se pudo guardar.";}finally{b.disabled=false;}};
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