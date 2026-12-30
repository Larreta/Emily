"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const $=id=>document.getElementById(id),title=$("resultTitle"),detail=$("resultDetail"),label=$("resultLabel"),note=$("resultNote"),back=$("resultBack"),retry=$("resultRetry");
 const params=new URLSearchParams(location.search),rawId=params.get("id"),rawTx=params.get("clientTransactionId");
 const valid=(id,tx)=>/^\d{1,15}$/.test(String(id||""))&&/^[TP]-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(String(tx||""));
 let id=rawId,clientTransactionId=rawTx;
 const key="emily-payment-result-v2";
 if(valid(id,clientTransactionId)){try{sessionStorage.setItem(key,JSON.stringify({id,clientTransactionId,at:Date.now()}));}catch{}}
 else if(!rawId&&!rawTx){try{const x=JSON.parse(sessionStorage.getItem(key)||"null");if(x&&Date.now()-x.at<3600000&&valid(x.id,x.clientTransactionId)){id=x.id;clientTransactionId=x.clientTransactionId;}}catch{}}
 history.replaceState(null,"",location.pathname);
 if(!valid(id,clientTransactionId)){title.textContent="Pago sin confirmar";detail.textContent="No se recibió una referencia válida. Consulta tu pedido antes de intentar un nuevo pago.";return;}
 const test=clientTransactionId.startsWith("T-");
 label.textContent=test?"Emily · Payphone · Prueba":"Emily · Payphone";
 back.href=test?"/admin":"/tienda#seguimiento";back.textContent=test?"Volver a administración":"Consultar mi pedido";
 note.textContent=test?"Operación ficticia: no modifica pedidos reales, ventas, caja ni existencias.":"Si el resultado está por verificar, no repitas el pago hasta que se confirme.";
 const fmt=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(c)/100);
 let busy=false;
 async function check(){
  if(busy)return;busy=true;retry.hidden=true;title.textContent="Comprobando resultado";detail.textContent="Verificando con Payphone y Emily…";
  try{
   const config=window.TIENDA.supabase;
   const r=await fetch(config.url+"/functions/v1/emily-payphone-payments",{method:"POST",headers:{"Content-Type":"application/json",apikey:config.publicKey},body:JSON.stringify({action:"confirm",id,clientTransactionId}),cache:"no-store",redirect:"error"});
   const d=await r.json();if(!r.ok||d.test!==test)throw Error(d.error||"No se pudo verificar.");
   if(d.state==="paid"||d.status==="approved"){
    title.textContent=test?"Prueba aprobada":"Pago aprobado";
    detail.textContent=(test?"Payphone confirmó ":"Recibimos ")+fmt(d.amountCents)+" USD."+(test?" El pedido ficticio quedó pagado. Stock ficticio restante: "+d.testStock+" de 2 unidades.":" Pedido PED-"+String(d.orderId).padStart(6,"0")+" confirmado.");
   }else if(d.state==="cancelled"){
    title.textContent="Pago cancelado";detail.textContent="Payphone confirmó la cancelación. No se registró como pagado.";
   }else if(["failed","expired"].includes(d.state)){
    title.textContent="Pago no confirmado";detail.textContent=(d.reason||"No se confirmó el cobro.")+" Consulta tu pedido.";
   }else{title.textContent="Pago por verificar";detail.textContent="No se ha confirmado el resultado final. No vuelvas a pagar. Consulta nuevamente o contacta a Emily.";retry.hidden=false;}
  }catch{title.textContent="Resultado por verificar";detail.textContent="No se pudo verificar el resultado. No vuelvas a pagar hasta que se confirme.";retry.hidden=false;}
  finally{busy=false;}
 }
 retry.onclick=check;check();
});
