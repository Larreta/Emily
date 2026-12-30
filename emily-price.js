"use strict";
window.EMILY_PRICE=(()=>{
 // Fee = 5% + 15% VAT on the fee. Integer cents, round upward to preserve the net.
 const cents=value=>{
  if(value===null||String(value??"").trim()==="")return null;
  const n=Number(value);if(!Number.isFinite(n)||n<0||n>99999999||Math.abs(n*100-Math.round(n*100))>1e-5)return null;
  return Math.round(n*100);
 };
 const gross=value=>{const n=cents(value);if(n===null)return null;const result=Math.ceil(n*10000/9425);return result<=9999999900?result/100:null;};
 const net=value=>{const n=cents(value);return n===null?null:Math.round(n*9425/10000)/100;};
 return Object.freeze({fee:0.0575,gross,net});
})();
