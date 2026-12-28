"use strict";
// Format 1. Local AES-GCM with PBKDF2-SHA256; password never sent to the server.
globalThis.EMILY_BACKUP=(()=>{
 const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
 const magic=encoder.encode("EMILYB01"),HEADER=36,MAX=64*1024*1024;
 const names=["emily_state","emily_products","emily_theme","emily_orders","emily_order_events","emily_costs","emily_sale_costs","emily_restock_minimums","emily_suppliers","emily_product_suppliers","emily_purchases","emily_expenses","emily_movements","emily_crm_permissions","emily_crm_permission_events","emily_cash_shifts","emily_cash_entries","emily_cash_requests","emily_promotions","emily_quotes"];
 const sequences=["emily_orders","emily_order_events","emily_suppliers","emily_purchases","emily_expenses","emily_movements","emily_crm_permission_events","emily_cash_shifts","emily_cash_entries","emily_quotes"];
 const groups=[["Catálogo e inventario",["emily_products","emily_costs","emily_restock_minimums","emily_movements"]],["Pedidos y ventas",["emily_orders","emily_order_events","emily_sale_costs","emily_quotes"]],["Proveedores, compras y gastos",["emily_suppliers","emily_product_suppliers","emily_purchases","emily_expenses"]],["Permisos de clientes",["emily_crm_permissions","emily_crm_permission_events"]],["Caja y movimientos",["emily_cash_shifts","emily_cash_entries","emily_cash_requests"]],["Configuración de la tienda",["emily_state","emily_theme","emily_promotions"]]];
 const plainObject=x=>x&&typeof x==="object"&&!Array.isArray(x);
 const keys=(obj,list)=>plainObject(obj)&&Object.keys(obj).length===list.length&&list.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
 const passwordOk=p=>typeof p==="string"&&p.length>=16&&p.length<=256;
 function validate(raw){
  if(typeof raw!=="string"||raw.length>MAX)throw Error("El respaldo excede el tamaño compatible.");
  let x;try{x=JSON.parse(raw);}catch{throw Error("Formato de respaldo inválido.");}
  if(!plainObject(x)||x.format!=="emily-business-backup"||![10,15,16].includes(x.schema_version)||!Number.isFinite(Date.parse(x.created_at))||!keys(x.tables,x.schema_version===10?names.slice(0,-2):x.schema_version===15?names.slice(0,-1):names)||!keys(x.counts,x.schema_version===10?names.slice(0,-2):x.schema_version===15?names.slice(0,-1):names)||!keys(x.sequences,x.schema_version===16?sequences:sequences.slice(0,-1)))throw Error("La copia es incompleta o pertenece a otra versión o tienda.");
  for(const n of (x.schema_version===10?names.slice(0,-2):x.schema_version===15?names.slice(0,-1):names)){
   if(!Array.isArray(x.tables[n])||!x.tables[n].every(plainObject)||!Number.isSafeInteger(x.counts[n])||x.counts[n]!==x.tables[n].length)throw Error("No coincide el número de registros de "+n+".");
  }
  for(const n of (x.schema_version===16?sequences:sequences.slice(0,-1))){const s=x.sequences[n];if(!keys(s,["last_value","is_called"])||typeof s.last_value!=="string"||!(/^[1-9][0-9]{0,18}$/).test(s.last_value)||typeof s.is_called!=="boolean"||BigInt(s.last_value)>9223372036854775807n)throw Error("Numeración inválida.");}
  if(x.counts.emily_state!==1||x.counts.emily_theme!==1||x.tables.emily_state[0].id!==1||x.tables.emily_theme[0].id!==1)throw Error("Configuración incompleta.");
  return {created_at:x.created_at,counts:{emily_promotions:0,emily_quotes:0,...x.counts},openCash:x.tables.emily_cash_shifts.some(t=>t.closed_at===null),demo:x.tables.emily_state[0].demo};
 }
 async function key(password,salt){
  if(!passwordOk(password))throw Error("Usa una frase de al menos 16 caracteres (máximo 256).");
  if(!globalThis.crypto?.subtle)throw Error("Este navegador no permite cifrar. Abre Emily por HTTPS o usa un navegador actualizado.");
  const pw=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},pw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 }
 async function encrypt(raw,password){
  validate(raw);
  const bytes=encoder.encode(raw);if(bytes.length>MAX)throw Error("El respaldo supera 64 MiB. No se descargó una copia parcial.");
  const header=new Uint8Array(HEADER);header.set(magic,0);header.set(crypto.getRandomValues(new Uint8Array(16)),8);header.set(crypto.getRandomValues(new Uint8Array(12)),24);
  const k=await key(password,header.slice(8,24));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv:header.slice(24,36),additionalData:header,tagLength:128},k,bytes);
  return new Blob([header,encrypted],{type:"application/octet-stream"});
 }
 async function decrypt(file,password){
  if(!file||file.size<HEADER+16||file.size>MAX+HEADER+16)throw Error("Archivo vacío o demasiado grande.");
  const bytes=new Uint8Array(await file.arrayBuffer()),header=bytes.slice(0,HEADER);
  if(magic.some((byte,i)=>byte!==header[i]))throw Error("Este archivo no es un respaldo protegido de Emily.");
  const k=await key(password,header.slice(8,24));
  let raw;try{raw=decoder.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:header.slice(24,36),additionalData:header,tagLength:128},k,bytes.slice(HEADER)));}catch{throw Error("Clave incorrecta o archivo alterado. No se recuperaron datos.");}
  return {raw,summary:validate(raw)};
 }
 function download(blob,name){
  const a=document.createElement("a"),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 function stamp(value){return new Date(value).toLocaleString("es-EC",{timeZone:"America/Guayaquil"});}
 function filename(value){return new Date(value).toISOString().replace(/[:.]/g,"-");}
 function renderSummary(el,summary){
  const frag=document.createDocumentFragment();
  const date=document.createElement("p");date.textContent="Copia del "+stamp(summary.created_at)+" · "+(summary.demo?"Catálogo de demostración":"Tienda real");frag.append(date);
  const grid=document.createElement("div");grid.className="backup-metrics";
  for(const [title,n] of [["Productos",summary.counts.emily_products],["Pedidos / ventas",summary.counts.emily_orders],["Proveedores",summary.counts.emily_suppliers],["Compras",summary.counts.emily_purchases],["Gastos",summary.counts.emily_expenses],["Turnos de caja",summary.counts.emily_cash_shifts]]){
   const item=document.createElement("div"),label=document.createElement("small"),val=document.createElement("strong");label.textContent=title;val.textContent=String(n);item.append(label,val);grid.append(item);
  }
  frag.append(grid);
  const detail=document.createElement("details"),caption=document.createElement("summary");caption.textContent="Detalle de los registros comerciales incluidos";detail.append(caption);
  const list=document.createElement("ul");
  for(const [title,group] of groups){const li=document.createElement("li");li.textContent=title+": "+group.reduce((n,k)=>n+summary.counts[k],0)+" registros";list.append(li);}
  detail.append(list);frag.append(detail);
  if(summary.openCash){const warning=document.createElement("p");warning.className="backup-warning";warning.textContent="La copia tiene un turno abierto. Al recuperar, comprueba físicamente el efectivo y las ventas posteriores a esta fecha.";frag.append(warning);}
  el.replaceChildren(frag);el.hidden=false;
 }
 return {validate,encrypt,decrypt,download,stamp,filename,renderSummary,passwordOk,names,sequences,MAX};
})();