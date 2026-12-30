"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const $=id=>document.getElementById(id),button=$("paymentTestOpen"),dialog=$("paymentTestDialog"),cloud=window.EMILY_CLOUD;
 if(!button||!dialog||!cloud)return;
 const sync=()=>{button.hidden=cloud.accessRole()!=="admin"||$("adminMain").hidden;};
 new MutationObserver(sync).observe($("adminMain"),{attributes:true,attributeFilter:["hidden"]});sync();
 $("paymentTestClose").onclick=()=>dialog.close();
 button.onclick=()=>{if(cloud.accessRole()!=="admin")return;dialog.showModal();};
 $("paymentNetExample").oninput=()=>{const n=window.EMILY_PRICE.gross($("paymentNetExample").value);$("paymentGrossExample").textContent=n===null?"—":"$"+n.toFixed(2);};
 $("paymentTestPrepare").onclick=async()=>{
  const status=$("paymentTestStatus"),link=$("paymentTestLink"),start=$("paymentTestPrepare");
  if(cloud.accessRole()!=="admin")return;
  start.disabled=true;link.hidden=true;link.removeAttribute("href");status.textContent="Conectando con Payphone…";
  try{const result=await cloud.paymentTestPrepare();if(!result?.url)throw Error("No se pudo preparar la prueba.");
   const url=new URL(result.url);if(url.origin!=="https://pay.payphonetodoesposible.com"||url.pathname!=="/Anonymous/Index")throw Error("Enlace de pago no válido.");
   link.href=url.href;link.hidden=false;status.textContent="Prueba preparada. Abre el formulario y utiliza únicamente datos de prueba.";
  }catch(e){status.textContent=e.message||"Conexión no disponible.";}
  finally{start.disabled=false;}
 };
});
