"use strict";
document.addEventListener("DOMContentLoaded",async()=>{
 const title=document.getElementById("resultTitle"),detail=document.getElementById("resultDetail");
 const params=new URLSearchParams(location.search),id=params.get("id"),clientTransactionId=params.get("clientTransactionId");
 history.replaceState(null,"",location.pathname);
 if(!id||!clientTransactionId){title.textContent="Prueba sin confirmar";detail.textContent="No se recibió una referencia de pago. Puedes volver a administración.";return;}
 try{
  const config=window.TIENDA.supabase;
  const res=await fetch(config.url+"/functions/v1/emily-payphone-test",{method:"POST",headers:{"Content-Type":"application/json",apikey:config.publicKey},body:JSON.stringify({action:"confirm",id,clientTransactionId}),cache:"no-store",redirect:"error"});
  const result=await res.json();
  if(!res.ok||result.test!==true)throw Error("No se verificó la transacción.");
  if(result.status==="approved"){title.textContent="Prueba aprobada";detail.textContent="Payphone confirmó la transacción de prueba por $1,00. No se registró una venta real.";}
  else{title.textContent="Prueba no aprobada";detail.textContent="El proveedor no confirmó un pago aprobado.";}
 }catch{title.textContent="Resultado no verificado";detail.textContent="No se puede confirmar el resultado. No se registró una venta. Revisa la transacción en Payphone.";}
});
