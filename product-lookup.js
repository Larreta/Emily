"use strict";
// Referencias externas sin stock ni precio de compra. Solo se registran tras revisión.
window.EMILY_LOOKUP=(()=>{
 const C=window.EMILY_CATALOG;
 const key="emily-referencias-proveedor-v1";
 const text=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
 const https=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}};
 function gtin(raw){
  const v=C.str(raw);
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v))return null;
  let sum=0;for(let i=v.length-2,j=0;i>=0;i--,j++)sum+=Number(v[i])*(j%2===0?3:1);
  return (10-sum%10)%10===Number(v.at(-1))?v:null;
 }
 function restricted(raw){
  const v=gtin(raw);if(!v)return false;
  const ean=v.length===12?"0"+v:v.length===14&&v[0]==="0"?v.slice(1):v;
  return ean.length===13&&/^(?:02|2[0-9])/.test(ean);
 }
 const externalEligible=v=>Boolean(gtin(v)&&!restricted(v));
 const referenceKey=v=>C.code(C.str(v));
 const canonical=v=>gtin(v)?v.padStart(14,"0"):null;
 function parsePrice(v){
  if(v===null||v===undefined||C.str(v)==="")return undefined;
  if(typeof v!=="number"&&!(typeof v==="string"&&/^\d+(?:[.,]\d{1,2})?$/.test(v.trim())))return undefined;
  const n=Number(String(v).trim().replace(",","."));
  return Number.isFinite(n)&&n>=0&&n<=99999999?Math.round(n*100)/100:undefined;
 }
 function clean(r,source="Catálogo del proveedor"){
  if(!r||typeof r!=="object"||Array.isArray(r))return null;
  const codigo=text(r.codigo,512),nombre=text(r.nombre,160);
  if(!codigo||!nombre||codigo.startsWith("{")||codigo.startsWith("EMILY-DATA:"))return null;
  const model={codigo,nombre,categoria:text(r.categoria,80),tipo:text(r.tipo,80),detalle:text(r.detalle,1500),colores:text(r.colores,160)||"Único",tallas:text(r.tallas,160)||"Única",
   publico:["Unisex","Mujer","Hombre"].includes(r.publico)?r.publico:"Unisex",
   imagen:https(r.imagen),fuente:text(r.fuente,160)||source,enlace:https(r.enlace)};
  const precio=parsePrice(r.precio_venta);
  if(precio!==undefined)model.precio=precio;
  return model;
 }
 // Dos identificaciones verificadas con los EAN de las cajas aportadas por el usuario.
 // Datos objetivos, sin precio, stock ni imágenes de terceros.
 const samples=[
  {codigo:"6972576183002",nombre:"HiFuture Zone3 reloj inteligente negro",categoria:"Electrónica",tipo:"Relojes inteligentes",colores:"Negro",detalle:"Pantalla IPS de 1,85 pulgadas; llamadas Bluetooth; autonomía de hasta 7 días según el fabricante; más de 100 modos deportivos.",fuente:"EAN cotejado con Riviera Electronic",enlace:"https://rivieraelectronic.com/shop/destacados-47/hifuz3b-hifuture-smartwatch-zone-3-negro-50681"},
  {codigo:"6972576181657",nombre:"HiFuture SonicAIR audífonos inalámbricos negros",categoria:"Electrónica",tipo:"Audífonos",colores:"Negro",detalle:"Bluetooth 5.3; cuatro micrófonos con ENC; hasta 35 horas de reproducción con el estuche; controladores de 10 mm.",fuente:"EAN cotejado con DS Componentes",enlace:"https://www.dscomponentes.es/producto/tws-earbuds-enc-sonic-air-negro-hifuture-sonicairblk/"}
 ].map(x=>clean(x,"Referencias verificadas"));
 let references=new Map();
 try{const raw=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(raw))for(const x of raw){const r=clean(x);if(r){if(parsePrice(x.precio)!==undefined)r.precio=parsePrice(x.precio);references.set(referenceKey(r.codigo),r);}}}catch{}
 function same(a,b){return referenceKey(a)===referenceKey(b)||(canonical(a)&&!restricted(a)&&!restricted(b)&&canonical(a)===canonical(b));}
 function local(raw){
  const exact=references.get(referenceKey(raw));if(exact)return {...exact};
  const imported=[...references.values()].find(r=>same(r.codigo,raw));if(imported)return {...imported};
  const sample=samples.find(r=>same(r.codigo,raw));return sample?{...sample}:null;
 }
 // CSV (comma or semicolon), including standard escaped quotes, newlines and BOM.
 function parseCSV(raw){
  let input=String(raw).replace(/^\uFEFF/,"");const line=input.split(/\r?\n/,1)[0],sep=line.split(";").length>line.split(",").length?";":",";
  const rows=[];let row=[],field="",quoted=false;
  for(let i=0;i<input.length;i++){
   const ch=input[i];
   if(ch==='"'){if(quoted&&input[i+1]==='"'){field+='"';i++;}else if(quoted||field==="")quoted=!quoted;else throw Error("CSV inválido: comillas en un campo.");}
   else if(!quoted&&ch===sep){row.push(field);field="";}
   else if(!quoted&&(ch==="\n"||ch==="\r")){if(ch==="\r"&&input[i+1]==="\n")i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field="";}
   else field+=ch;
  }
  if(quoted)throw Error("CSV inválido: faltan comillas de cierre.");
  row.push(field);if(row.some(x=>x.trim()))rows.push(row);
  if(!rows.length)throw Error("El archivo está vacío.");
  const normalize=s=>s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
  const cols=rows.shift().map(normalize);
  const alias={codigo:["codigo","codigo_de_barras","codigo_barras","ean","ean13","upc","gtin","sku","referencia"],nombre:["nombre","producto","nombre_producto","descripcion_corta","title"],categoria:["categoria","category"],tipo:["tipo","subcategoria"],detalle:["detalle","descripcion","description"],colores:["color","colores"],tallas:["talla","tallas"],publico:["publico"],imagen:["imagen","foto","url_imagen"],precio_venta:["precio_venta","pvp","precio_publico"],enlace:["enlace","url_producto"]};
  const positions=Object.fromEntries(Object.entries(alias).map(([k,names])=>[k,cols.findIndex(c=>names.includes(c))]));
  if(positions.codigo<0||positions.nombre<0)throw Error("El CSV debe incluir columnas codigo y nombre.");
  return rows.map(r=>Object.fromEntries(Object.entries(positions).filter(([k,i])=>i>=0).map(([k,i])=>[k,r[i]??""])));
 }
 function importText(raw){
  if(typeof raw!=="string"||raw.length>4000000)throw Error("El archivo no debe superar 4 MB.");
  const trimmed=raw.replace(/^\uFEFF/,"").trim();
  let data=trimmed.startsWith("[")?JSON.parse(trimmed):parseCSV(trimmed);
  if(!Array.isArray(data)||!data.length||data.length>10000)throw Error("Importa de 1 a 10000 referencias.");
  const next=new Map(references);let accepted=0,skipped=0;
  for(const r of data){const item=clean(r);if(item){next.set(referenceKey(item.codigo),item);accepted++;}else skipped++;}
  if(!accepted)throw Error("No se encontró ninguna referencia válida.");
  if(next.size>10000)throw Error("El catálogo de referencia admite hasta 10000 códigos.");
  // No modificar catálogos ni existencias. Guardar en este navegador si hay espacio.
  const entries=[...next.values()].map(x=>({...x,precio_venta:x.precio}));
  let persisted=true;
  try{localStorage.setItem(key,JSON.stringify(entries));}catch{persisted=false;}
  references=next;return {accepted,skipped,total:next.size,persisted};
 }
 function template(){return "codigo,nombre,categoria,tipo,colores,tallas,detalle,imagen,precio_venta\r\n";}
 function fromRemote(p,raw){
  if(!p||!same(p.codigo,raw))return null;
  // Los precios de terceros nunca son precios de venta de Emily.
  const r=clean({...p,precio_venta:undefined,fuente:"UPCitemdb (verifica antes de guardar)"},"UPCitemdb");
  if(r){delete r.precio;return r;}return null;
 }
 return {gtin,restricted,externalEligible,same,local,importText,template,fromRemote,parsePrice,referenceCount:()=>references.size};
})();
