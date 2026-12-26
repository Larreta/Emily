"use strict";
// Same-origin fallback for browsers without the native BarcodeDetector (notably iOS).
// ZXing @zxing/library 0.21.3, Apache-2.0. Images are decoded on the device.
window.STORE_CODE_READER=(()=>{
 const names=["qr_code","ean_13","ean_8","upc_a","upc_e","code_128","code_39"];
 async function create(){
  let native=null;
  const Z=window.ZXing;
  if(typeof BarcodeDetector==="function"){
   try{
    const supported=typeof BarcodeDetector.getSupportedFormats==="function"?await BarcodeDetector.getSupportedFormats():names;
    const formats=names.filter(f=>supported.includes(f));
    if(formats.length)native=new BarcodeDetector({formats});
   }catch{/* A native API may exist without a working decoder. */}
  }
  let reader=null,canvas=null,ctx=null,frame=0;
  if(Z?.MultiFormatReader){
   const hints=new Map();
   hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,names.map(f=>Z.BarcodeFormat[f.toUpperCase()]));
   hints.set(Z.DecodeHintType.TRY_HARDER,true);
   reader=new Z.MultiFormatReader();reader.setHints(hints);
   canvas=document.createElement("canvas");
   ctx=canvas.getContext("2d",{willReadFrequently:true});
  }
  if(!native&&!ctx)throw Error("No se pudo cargar el lector. Actualiza la página e inténtalo otra vez.");
  function software(source,photo,rotate=false,crop=false){
   const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
   if(!w||!h)return [];
   // Keep enough detail for narrow barcode lines, without allocating an oversized canvas.
   const ratio=crop?0.65:1,sw=Math.max(1,Math.round(w*ratio)),sh=Math.max(1,Math.round(h*ratio));
   const scale=Math.min(1,(photo?2048:1280)/Math.max(sw,sh));
   const cw=Math.max(1,Math.round(sw*scale)),ch=Math.max(1,Math.round(sh*scale));
   const width=rotate?ch:cw,height=rotate?cw:ch;
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
   ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
   if(rotate){ctx.translate(width,0);ctx.rotate(Math.PI/2);}
   ctx.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,cw,ch);
   ctx.setTransform(1,0,0,1,0,0);
   const rgba=ctx.getImageData(0,0,width,height).data;
   const gray=new Uint8ClampedArray(width*height);
   for(let i=0,j=0;j<gray.length;i+=4,j++)gray[j]=(rgba[i]*306+rgba[i+1]*601+rgba[i+2]*117+512)>>10;
   const luminance=new Z.RGBLuminanceSource(gray,width,height);
   try{
    const result=reader.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(luminance)));
    const rawValue=result?.getText();
    return rawValue?[{rawValue}]:[];
   }catch(err){
    if(err instanceof Z.NotFoundException||err instanceof Z.ChecksumException||err instanceof Z.FormatException)return [];
    throw err;
   }finally{reader.reset();}
  }
  return {async detect(source,photo=false){
   if(native){
    try{
     const results=await native.detect(source);
     if(results?.some(x=>x.rawValue))return results.filter(x=>x.rawValue);
    }catch(err){if(!ctx)throw err;native=null;}
   }
   if(!ctx)return [];
   if(photo){
    // Read the full photograph first, then try a rotated or central view.
    for(const [rotate,crop] of [[false,false],[true,false],[false,true],[true,true]]){
     const result=software(source,true,rotate,crop);
     if(result.length)return result;
    }
    return [];
   }
   // Alternate full resolution views and a central crop, including vertical barcodes.
   const variant=frame++%4;
   return software(source,false,variant%2===1,variant>=2);
  }};
 }
 return {create};
})();
