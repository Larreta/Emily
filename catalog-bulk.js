"use strict";
window.EMILY_BULK=(()=>{
 const C=window.EMILY_CATALOG;
 async function* lines(file){
  const decoder=new TextDecoder("utf-8",{fatal:true});let buffer="";
  for(let i=0;i<file.size;i+=262144){
   buffer+=decoder.decode(await file.slice(i,i+262144).arrayBuffer(),{stream:true});
   let j;while((j=buffer.indexOf("\n"))>=0){yield buffer.slice(0,j).replace(/\r$/,"");buffer=buffer.slice(j+1);}
   if(buffer.length>2000000)throw Error("Una fila supera 2 MB. Utiliza enlaces HTTPS para fotografías.");
  }
  buffer+=decoder.decode();if(buffer)yield buffer.replace(/\r$/,"");
 }
 function columns(line,sep){
  const arr=[];let val="",quoted=false,end=false;
  for(let i=0;i<line.length;i++){
   const c=line[i];
   if(quoted){if(c==='"'){if(line[i+1]==='"'){val+='"';i++;}else{quoted=false;end=true;}}else val+=c;}
   else if(c===sep){arr.push(val.trim());val="";end=false;}
   else if(c==='"'&&!val&&!end)quoted=true;
   else if(end){if(!/\s/.test(c))throw Error("CSV: comillas inválidas.");}
   else val+=c;
  }
  if(quoted)throw Error("CSV: no se admiten saltos de línea dentro de una celda. Usa JSONL para esos textos.");
  arr.push(val.trim());return arr;
 }
 async function* records(file){
  if(/\.(json|js)$/i.test(file.name)){
   if(file.size>16000000)throw Error("Para archivos mayores de 16 MB utiliza CSV o JSONL; evitas cargar todo el archivo en memoria.");
   let txt=await file.text(),match=txt.match(/window\.PRODUCTOS\s*=\s*(\[[\s\S]*\])\s*;?\s*$/);
   const parsed=JSON.parse(match?match[1]:txt);
   if(!Array.isArray(parsed))throw Error("El JSON debe ser una lista de productos.");
   yield* parsed;return;
  }
  if(!/\.(csv|jsonl|ndjson)$/i.test(file.name))throw Error("Formato no admitido. Utiliza CSV, JSONL o JSON.");
  let header=null,sep=",";
  for await(const raw of lines(file)){
   const line=raw.replace(/^\uFEFF/,"");if(!line.trim())continue;
   if(/\.(jsonl|ndjson)$/i.test(file.name)){yield JSON.parse(line);continue;}
   if(!header){
    sep=line.includes(";")&&!line.includes(",")?";":",";
    header=columns(line,sep).map(v=>v.toLowerCase());
    if(new Set(header).size!==header.length||!["id","nombre","categoria","precio","stock"].every(k=>header.includes(k)))throw Error("La plantilla CSV requiere id, nombre, categoria, precio y stock.");
    continue;
   }
   const values=columns(line,sep);if(values.length!==header.length)throw Error("CSV: cantidad de columnas incorrecta.");
   yield Object.fromEntries(header.map((k,i)=>[k,values[i]]));
  }
 }
 function normalize(p,includeFee=false){
  if(!p||typeof p!=="object"||Array.isArray(p))throw Error("Ficha inválida.");
  if(!String(p.id??"").trim())throw Error("Cada producto necesita una referencia única (id).");
  if(p.retiredReferences?.length)throw Error("No se pueden importar referencias retiradas como altas nuevas.");
  const split=Array.isArray(p.inventario),strList=x=>Array.isArray(x)?x.join(", "):String(x??"");
  const original=typeof p.precio==="string"?p.precio.replace(",","."):p.precio;const precio=includeFee?window.EMILY_PRICE.gross(original):original;if(includeFee&&precio===null)throw Error("Importe neto inválido.");
  return C.fromFields({id:p.id,nombre:p.nombre,categoria:p.categoria,tipo:p.tipo,publico:p.publico||"Unisex",precio,stock:p.stock,tallas:strList(p.tallas)||"Única",colores:strList(p.colores)||p.color||"Único",detalle:p.detalle||"",imagen:p.imagen||"",codigoQR:p.codigoQR||p.codigoqr||p.codigoBarras||p.codigobarras||"",mode:split?"variants":"total"},split?p.inventario:[],[]);
 }
 async function run(file,{cloud,version,demo,cancelled,progress}){
  const includeFee=Boolean(document.getElementById("bulkFeeMode")?.checked);let batch=[],bytes=0,read=0,added=0,skipped=0,committed=0;
  const summary=()=>added+" productos agregados · "+skipped+" referencias existentes omitidas · "+committed+" filas procesadas.";
  const flush=async()=>{
   if(!batch.length)return;
   const result=await cloud.publishPatch({changes:batch,version,demo,importing:true});
   version=result.version;added+=result.added;skipped+=result.skipped.length;committed+=batch.length;batch=[];bytes=0;
   progress(summary()+" Puedes detener después de cada lote.");
  };
  try{
   for await(const p of records(file)){
    if(cancelled())break;read++;
    const data=normalize(p,includeFee),size=JSON.stringify(data).length;
    if(batch.length>=25||bytes+size>1800000){await flush();if(cancelled())break;}
    batch.push({old_id:null,data});bytes+=size;
   }
   if(!cancelled())await flush();
   return {version,summary:(cancelled()?"Carga detenida. ":"Carga completa. ")+summary()};
  }catch(err){throw Error("Carga detenida cerca de la fila "+Math.max(read,committed+1)+". "+summary()+" No se confirmó el lote pendiente. "+err.message+" Vuelve a seleccionar el archivo tras corregirlo; las referencias existentes se omiten.");}
 }
 function template(){
  const a=document.createElement("a"),data="id,nombre,categoria,tipo,publico,precio,stock,tallas,colores,codigoqr,detalle,imagen\r\n";
  const url=URL.createObjectURL(new Blob(["\uFEFF",data],{type:"text/csv;charset=utf-8"}));a.href=url;a.download="Emily-plantilla-productos.csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return {run,template,normalize,records};
})();
