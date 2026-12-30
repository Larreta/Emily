"use strict";
window.EMILY_CATALOG=(()=>{
  const str=x=>String(x??"").trim();
  const code=x=>str(x).toUpperCase();
  const unique=x=>[...new Set(String(x??"").split(",").map(str).filter(Boolean))];
  const validId=x=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(x);
  const safeImage=x=>!x||/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(x)||/^https:\/\/[^\s<>]+$/i.test(x)||/^assets\/[\w./%-]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(x)&&!x.includes("..");
  // QR público: una URL HTTPS estable con la referencia inmutable del modelo.
  function storeURL(){
    const configured=str(window.TIENDA?.urlTiendaPublica);
    if(!configured)return null;
    try{
      const base=new URL(configured);
      if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash)return null;
      if(base.pathname.endsWith("/index.html"))base.pathname=base.pathname.slice(0,-10);
      if(!base.pathname.endsWith("/"))base.pathname+="/";
      return base;
    }catch{return null;}
  }
  function productURL(id){
    const base=storeURL();
    if(!base||!validId(id))return null;
    base.searchParams.set("producto",id);
    return base.href;
  }
  // QR por variante. Las etiquetas guardan nombres, no posiciones de una lista ni stock.
  const variantPrefix="EMILY-VARIANT:";
  const choices=p=>window.STOCK.sizes(p).flatMap(talla=>window.STOCK.colors(p).map(color=>({talla,color})));
  const hasVariant=(p,v)=>Boolean(p&&v&&window.STOCK.sizes(p).includes(v.talla)&&window.STOCK.colors(p).includes(v.color));
  function validVariant(v){
    return v&&typeof v.id==="string"&&validId(v.id)&&typeof v.talla==="string"&&v.talla.length>0&&typeof v.color==="string"&&v.color.length>0;
  }
  function selectionFromParams(params){
    if(!params.has("talla")&&!params.has("color"))return null;
    const v={id:params.get("producto"),talla:params.get("talla"),color:params.get("color")};
    if(!["producto","talla","color"].every(k=>params.getAll(k).length===1)||!validVariant(v))throw Error("QR de variante inválido: requiere referencia, talla y color.");
    return v;
  }
  function variantURL(id,talla,color){
    if(!validVariant({id,talla,color}))throw Error("La variante no tiene datos válidos.");
    const base=productURL(id);
    if(!base)return null;
    const link=new URL(base);
    link.searchParams.set("talla",talla);link.searchParams.set("color",color);
    return link.href;
  }
  function variantCode(id,talla,color){
    const link=variantURL(id,talla,color);
    const raw=link||variantPrefix+encodeURIComponent(JSON.stringify([id,talla,color]));
    if(raw.length>512)throw Error("Los nombres de talla y color son demasiado largos para este QR (máximo 512 caracteres).");
    return raw;
  }
  function variantFromCode(raw){
    const text=str(raw);
    if(text.startsWith(variantPrefix)){
      let v;
      try{const arr=JSON.parse(decodeURIComponent(text.slice(variantPrefix.length)));if(Array.isArray(arr)&&arr.length===3)v={id:arr[0],talla:arr[1],color:arr[2]};}
      catch{}
      if(!validVariant(v))throw Error("QR de variante inválido.");
      return v;
    }
    let link;
    try{link=new URL(text);}catch{return null;}
    const base=storeURL();
    if(!base||link.origin!==base.origin||![base.pathname,base.pathname+"index.html"].includes(link.pathname)||link.username||link.password)return null;
    return selectionFromParams(link.searchParams);
  }
  // El QR de registro lleva datos explícitos; un código normal no contiene precio ni nombre.
  const dataPrefix="EMILY-DATA:";
  function registrationData(raw){
    const text=str(raw);
    if(!text.startsWith(dataPrefix)&&!text.startsWith("{"))return null;
    let data;
    try{data=JSON.parse(text.startsWith(dataPrefix)?text.slice(dataPrefix.length):text);}
    catch{throw Error("QR de registro inválido: no contiene JSON válido.");}
    if(!data||typeof data!=="object"||Array.isArray(data)||typeof data.id!=="string"||!validId(str(data.id)))throw Error("El QR de registro requiere una referencia válida.");
    const fields={id:code(data.id),codigoQR:text};
    for(const [key,max] of Object.entries({nombre:160,categoria:80,tipo:80,detalle:1500,imagen:512})){
      if(data[key]===undefined)continue;
      if(typeof data[key]!=="string"||str(data[key]).length>max)throw Error("Dato inválido en el QR: "+key+".");
      fields[key]=str(data[key]);
    }
    if(fields.imagen&&!safeImage(fields.imagen))throw Error("La fotografía del QR no tiene una ruta válida.");
    if(data.precio!==undefined){
      if(typeof data.precio!=="number"||!Number.isFinite(data.precio)||data.precio<0||data.precio>99999999)throw Error("Precio inválido en el QR.");
      fields.precio=data.precio;
    }
    if(data.publico!==undefined){
      if(!["Mujer","Hombre","Unisex"].includes(data.publico))throw Error("Público inválido en el QR.");
      fields.publico=data.publico;
    }
    for(const key of ["tallas","colores"]){
      if(data[key]===undefined)continue;
      if(!Array.isArray(data[key])||data[key].length>30||data[key].some(x=>typeof x!=="string"||!str(x)||x.includes(",")||x.length>80))throw Error("Lista inválida en el QR: "+key+".");
      fields[key]=data[key].map(str).join(", ");
    }
    if(data.mode!==undefined&&!["total","variants"].includes(data.mode))throw Error("Control de stock inválido en el QR.");
    fields.mode=data.mode||"total";
    return fields;
  }
  const completeRegistration=d=>Boolean(d&&d.nombre&&d.categoria&&d.precio!==undefined&&d.mode==="total");
  function registrationCode(p){
    const data={id:p.id,nombre:p.nombre,categoria:p.categoria,precio:p.precio,publico:p.publico,tipo:p.tipo,tallas:p.tallas,colores:p.colores,mode:Array.isArray(p.inventario)?"variants":"total"};
    // ASCII para compatibilidad con el codificador QR existente. No incluir stock ni fotos.
    const raw=dataPrefix+JSON.stringify(data).replace(/[^\x20-\x7e]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
    if(raw.length>512)throw Error("Los datos básicos superan el máximo de 512 caracteres del QR de registro.");
    return raw;
  }
  const scanCode=x=>{
    const raw=str(x);
    try{const variant=variantFromCode(raw);if(variant)return variant.id;}catch{}
    try{const data=registrationData(raw);if(data)return data.id;}catch{}
    if(/^EMILY:/i.test(raw)){try{return decodeURIComponent(raw.slice("EMILY:".length));}catch{return raw.slice("EMILY:".length);}}
    try{
      const base=storeURL(),link=new URL(raw);
      const samePath=base&&(link.pathname===base.pathname||link.pathname===base.pathname+"index.html");
      const id=link.searchParams.get("producto");
      if(base&&link.origin===base.origin&&samePath&&!link.username&&!link.password&&link.searchParams.getAll("producto").length===1&&validId(id||""))return id;
    }catch{}
    return raw;
  };
  function findCode(items,raw){
    const text=str(raw),id=scanCode(text);
    if(!text)return undefined;
    return items.find(p=>code(p.id)===code(id)||str(p.codigoQR)===text);
  }
  // A replaced model's references remain retired, so its printed labels cannot
  // accidentally select a different product in a future registration.
  function matchReference(a,b){
    if(!str(a)||!str(b))return false;
    if(code(scanCode(a))===code(scanCode(b)))return true;
    const L=window.EMILY_LOOKUP;
    return Boolean(L?.externalEligible(a)&&L?.externalEligible(b)&&L.same(a,b));
  }
  const retiredReferences=p=>Array.isArray(p.retiredReferences)?p.retiredReferences:[];
  const isRetired=(items,raw)=>items.some(p=>retiredReferences(p).some(ref=>matchReference(ref,raw)));
  function knownReference(items,raw){
    return findCode(items,raw)||items.find(p=>matchReference(p.id,raw)||matchReference(p.codigoQR,raw));
  }
  function nextId(items){
    if(window.EMILY_PAGED_CATALOG){
      const bytes=new Uint8Array(10);crypto.getRandomValues(bytes);
      return "EMI-"+Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
    }
    const used=new Set(items.map(p=>code(p.id)));let i=1;
    while(used.has("EMI-"+String(i).padStart(5,"0"))||isRetired(items,"EMI-"+String(i).padStart(5,"0")))i++;
    return "EMI-"+String(i).padStart(5,"0");
  }
  function draftFromCode(items,raw){
    const txt=str(raw),id=scanCode(txt);
    if(isRetired(items,txt))throw Error("Este código pertenece a un producto reemplazado. Utiliza la etiqueta del producto nuevo.");
    return {id:validId(id)&&!knownReference(items,id)?code(id):nextId(items),codigoQR:txt};
  }
  function integer(value,max=999999){
    const n=Number(value);if(str(value)===""||!Number.isSafeInteger(n)||n<0||n>max)throw Error("El stock debe ser un entero entre 0 y "+max+".");return n;
  }
  function fromFields(fields,rows,items,editingId=null){
    const id=editingId||code(fields.id),name=str(fields.nombre),category=str(fields.categoria),tipo=str(fields.tipo)||"General",qr=str(fields.codigoQR),price=Number(fields.precio);
    if(!validId(id))throw Error("Usa una referencia de 1 a 64 caracteres: letras, números, guion, punto o guion bajo.");
    if(!name||!category)throw Error("Completa el nombre y la categoría.");
    if(category.toLowerCase()==="todos")throw Error("El nombre de categoría «Todos» está reservado para el filtro.");
    if(!["Mujer","Hombre","Unisex"].includes(fields.publico))throw Error("Selecciona el público.");
    if(str(fields.precio)===""||!Number.isFinite(price)||price<0||price>99999999)throw Error("Introduce un precio válido.");
    if(qr.length>512)throw Error("El código QR admite hasta 512 caracteres de contenido.");
    if(!safeImage(str(fields.imagen)))throw Error("Usa una foto cargada, una URL HTTPS o una ruta dentro de assets/.");
    const others=items.filter(p=>p.id!==editingId);
    if(isRetired(items,id)||qr&&isRetired(items,qr))throw Error("La referencia o código pertenece a un producto reemplazado y no puede reutilizarse.");
    if(others.some(p=>code(p.id)===code(id)||p.codigoQR&&code(scanCode(p.codigoQR))===code(id)))throw Error("La referencia ya está registrada.");
    if(qr&&knownReference(others,qr))throw Error("Ese código QR o de barras ya pertenece a otro producto.");
    if(knownReference(others,id))throw Error("La referencia ya está registrada.");
    const tallas=unique(fields.tallas);if(!tallas.length)tallas.push("Única");
    const colores=unique(fields.colores);if(!colores.length)colores.push("Único");
    const p={id,nombre:name,categoria:category,tipo,publico:fields.publico,precio:Math.round(price*100)/100,detalle:str(fields.detalle),imagen:str(fields.imagen),color:colores[0],colores,tallas,stock:0};
    if(qr)p.codigoQR=qr;
    const old=items.find(x=>x.id===editingId);
    if(old&&retiredReferences(old).length)p.retiredReferences=[...retiredReferences(old)];
    if(fields.mode==="variants"){
      const stockMap=new Map(rows.map(r=>[JSON.stringify([r.talla,r.color]),r.stock]));
      p.inventario=tallas.flatMap(t=>colores.map(c=>({talla:t,color:c,stock:integer(stockMap.get(JSON.stringify([t,c]))??"0")})));
      p.stock=p.inventario.reduce((s,r)=>s+r.stock,0);
    }else p.stock=integer(fields.stock);
    return p;
  }
  function replacementDraft(items,oldId,raw,ref=null){
    if(!items.some(p=>p.id===oldId))throw Error("No se encontró el producto que quieres reemplazar.");
    if(isRetired(items,raw))throw Error("Este código pertenece a un producto reemplazado. Escanea el artículo nuevo.");
    const known=knownReference(items,raw);
    if(known)throw Error(known.id===oldId?"El código corresponde al mismo artículo. Usa Editar producto.":"El código ya pertenece a "+known.nombre+". Usa su ficha; no se pueden duplicar productos.");
    const data=registrationData(raw);
    // A product or variant link to our own shop contains a reference, not a product ficha.
    const selection=variantFromCode(raw);
    if(selection||!data&&scanCode(raw)!==str(raw))throw Error("Este QR identifica un modelo de Emily, no contiene los datos de un producto nuevo. Usa un código comercial o un QR de registro.");
    const fields=data||ref||{};
    const base={...draftFromCode(items,raw),nombre:fields.nombre||"",categoria:fields.categoria||"",tipo:fields.tipo||"",publico:fields.publico||"Unisex",
      tallas:fields.tallas||"Única",colores:fields.colores||"Único",detalle:fields.detalle||"",imagen:data?.imagen||"",precio:"",stock:0};
    base.mode=data?.mode==="variants"||unique(base.tallas).length*unique(base.colores).length>1?"variants":"total";
    return base;
  }
  function replaceProduct(items,oldId,p){
    const old=items.find(x=>x.id===oldId);
    if(!old)throw Error("No se encontró el producto que quieres reemplazar.");
    if(!str(p.codigoQR)||knownReference(items,p.codigoQR)||knownReference(items,p.id)||isRetired(items,p.codigoQR)||isRetired(items,p.id))
      throw Error("El reemplazo necesita una referencia y un código nuevos, no registrados ni retirados.");
    const next={...p,retiredReferences:[...new Set([...retiredReferences(old),old.id,...(old.codigoQR?[old.codigoQR]:[])])]};
    return items.map(x=>x.id===oldId?next:x);
  }
  return {retiredReferences,isRetired,knownReference,replacementDraft,replaceProduct,str,code,unique,validId,safeImage,productURL,variantURL,variantCode,variantFromCode,selectionFromParams,choices,hasVariant,scanCode,findCode,nextId,draftFromCode,fromFields,registrationData,completeRegistration,registrationCode};
})();
