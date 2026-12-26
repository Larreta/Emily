"use strict";
(function(){
 // Secure UUIDs, common modern APIs used by older iOS/WebView releases, and dialogs.
 if(!Object.hasOwn)Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
 if(!String.prototype.at)Object.defineProperty(String.prototype,"at",{value:function(i){return this.charAt(i<0?this.length+i:i)||undefined;},configurable:true});
 if(!Array.prototype.at)Object.defineProperty(Array.prototype,"at",{value:function(i){return this[i<0?this.length+i:i];},configurable:true});
 if(!String.prototype.replaceAll)Object.defineProperty(String.prototype,"replaceAll",{value:function(a,b){return a instanceof RegExp?this.replace(a,b):this.split(String(a)).join(b);},configurable:true});
 if(window.crypto&&crypto.getRandomValues&&!crypto.randomUUID)try{crypto.randomUUID=function(){const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=Array.from(a,n=>n.toString(16).padStart(2,"0")).join("");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");};}catch{}
 const $=id=>document.getElementById(id);
 function setupDialog(d){
  if(typeof d.showModal==="function"&&typeof d.close==="function")return;
  const attr="data-emily-dialog";d.setAttribute(attr,"");d.setAttribute("role","dialog");d.setAttribute("aria-modal","true");
  let before=null;
  if(!("open" in d))Object.defineProperty(d,"open",{get(){return d.hasAttribute("open");}});
  d.showModal=function(){if(d.open)return;before=document.activeElement;d.setAttribute("open","");d.style.zIndex=String(10000+document.querySelectorAll("dialog[open]").length);document.body.classList.add("emily-modal-open");};
  d.close=function(){if(!d.open)return;d.removeAttribute("open");if(!document.querySelector("dialog[open]"))document.body.classList.remove("emily-modal-open");d.dispatchEvent(new Event("close"));if(before&&before.isConnected)before.focus();};
 }
 function install(){document.querySelectorAll("dialog").forEach(setupDialog);}
 install();document.addEventListener("DOMContentLoaded",install);
 document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const open=[...document.querySelectorAll("dialog[data-emily-dialog][open]")].sort((a,b)=>Number(b.style.zIndex)-Number(a.style.zIndex))[0];if(open&&open.dispatchEvent(new Event("cancel",{cancelable:true})))open.close();});
 const amount=v=>{const s=String(v??"").trim();return /^\d+(?:[.,]\d{1,2})?$/.test(s)?Number(s.replace(",",".")):NaN;};
 function decodeImage(file){return new Promise((resolve,reject)=>{
  if(!file||file.size>25000000){reject(Error("Elige una foto de hasta 25 MB."));return;}const u=URL.createObjectURL(file),img=new Image();
  img.onload=()=>resolve({image:img,release:()=>URL.revokeObjectURL(u)});img.onerror=()=>{URL.revokeObjectURL(u);reject(Error("No se pudo abrir la foto. Usa una imagen JPG o PNG, o una captura de pantalla."));};img.src=u;
 });}
 async function photo(file){if(!file||file.size>25000000)throw Error("Elige una foto de hasta 25 MB.");const reader=await window.STORE_CODE_READER.create();let picture,release=()=>{};
  if(typeof createImageBitmap==="function"){try{picture=await createImageBitmap(file);release=()=>picture.close();}catch{}}
  if(!picture){const result=await decodeImage(file);picture=result.image;release=result.release;}
  try{const rows=await reader.detect(picture,true);if(!rows?.length)throw Error("No se encontró un código legible. Usa una foto más cercana y nítida.");return rows[0].rawValue;}finally{release();}
 }
 function camera(){if(!navigator.mediaDevices?.getUserMedia)throw Error("Abre Emily en Safari o Chrome con HTTPS. También puedes tomar una foto o pegar el código.");return navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}}});}
 async function play(video,media){video.setAttribute("playsinline","");video.setAttribute("webkit-playsinline","");video.muted=true;video.autoplay=true;video.playsInline=true;video.srcObject=media;
  // Keep the main stream even if the device cannot apply optional autofocus.
  const track=media.getVideoTracks()[0];try{const caps=track?.getCapabilities?.();if(caps?.focusMode?.includes("continuous"))await track.applyConstraints({advanced:[{focusMode:"continuous"}]});}catch{}
  await video.play();
 }
 function cameraError(e){return e?.name==="NotAllowedError"?"Permite la cámara en los ajustes de Safari o Chrome. También puedes tomar una foto o pegar el código.":e?.name==="NotReadableError"?"La cámara está ocupada. Cierra otras apps que la usan o toma una foto.":e?.message||"No se pudo abrir la cámara. Usa una foto.";}
 function connectPaste(input,read){input.addEventListener("paste",e=>{const value=e.clipboardData?.getData("text")?.trim();if(value&&value.length<=512){e.preventDefault();input.value=value;read(value);}});}
 function confirmAction(message){
  const dlg=$("mobileConfirm");if(!dlg)return Promise.resolve(window.confirm(message));
  if(dlg.open)return Promise.resolve(false);
  $("mobileConfirmText").textContent=message;dlg.showModal();
  return new Promise(resolve=>{let complete=false;const yes=$("mobileConfirmYes"),no=$("mobileConfirmNo");
   function finish(value){if(complete)return;complete=true;yes.onclick=no.onclick=null;dlg.removeEventListener("cancel",onCancel);dlg.removeEventListener("close",onClose);if(dlg.open)dlg.close();resolve(value);}
   function onCancel(e){e.preventDefault();finish(false);}function onClose(){finish(false);}
   yes.onclick=()=>finish(true);no.onclick=()=>finish(false);dlg.addEventListener("cancel",onCancel);dlg.addEventListener("close",onClose);
  });
 }
 window.EMILY_MOBILE={amount,photo,camera,play,cameraError,connectPaste,confirm:confirmAction};
})();
