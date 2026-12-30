"use strict";
window.EMILY_EDITOR=(()=>{
const C=window.EMILY_CATALOG,S=window.STOCK,L=window.EMILY_LOOKUP;
const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
function init(api){
 let fullScan=false,replacingId=null,replacementRef=null,scanReplaceId=null,editingId=null,imageSrc="",rowMemory=new Map(),imageBusy=false,photoSession=0,stream=null,scanSession=0,activeLabel=null,activeVariant=null,registrationLabel=false,pending=null,searching=false,lookupGeneration=0,ops=0,entered=0,sold=0;
 const editor=$("productEditor"),scanner=$("scanDialog"),label=$("labelDialog");
 // A single public price, with optional gross-up before saving. Local inventory remains compatible.
 const fee=window.EMILY_PRICE;
 function pricing(finalId,netId,modeId,summaryId){
  const final=$(finalId),net=$(netId),mode=$(modeId),summary=$(summaryId);
  if(!final||!net||!mode||!summary)return {init:(value)=>{if(final)final.value=value??"";}};
  mode.checked=false;mode.disabled=true;net.disabled=true;net.required=false;mode.closest("label").hidden=true;net.closest("label").hidden=true;final.readOnly=false;
  let rule=null;
  function update(){if(!rule){summary.textContent="Precio base guardado. Consultando tarifas vigentes…";return;}
   const n=Number(final.value);if(final.value===""||!Number.isFinite(n)||n<0){summary.textContent="Introduce un precio base válido.";return;}
   try{const value=window.EMILY_PROMO.publishedBase({precio:n},rule);summary.textContent="Precio público calculado: $"+value.toFixed(2)+" · mismo precio por correo o tarjeta. El precio base no se altera.";}catch{summary.textContent="Revisa el precio base ingresado.";}
  }
  window.EMILY_CLOUD?.pricePolicy?.().then(r=>{rule=r;update();}).catch(()=>{summary.textContent="No se pudieron consultar las tarifas. Guarda solamente el precio base; verifica el precio público antes de vender.";});
  final.addEventListener("input",update);
  return {init(value){final.value=value??"";window.EMILY_CLOUD?.pricePolicy?.().then(r=>{rule=r;update();}).catch(()=>{});update();}};
 }
 const formPrice=pricing("itemPrice","itemNetPrice","itemFeeMode","itemFeeSummary");
 const lookupPrice=pricing("lookupPrice","lookupNetPrice","lookupFeeMode","lookupFeeSummary");
 function populateCategories(){
  $("categoryOptions").innerHTML=[...new Set([...(api.categories?.()||[]),...api.items().map(p=>p.categoria)])].map(x=>'<option value="'+esc(x)+'"></option>').join("");
  populateTypes();
 }
 function populateTypes(){
  const cat=$("itemCategory").value.trim();
  $("typeOptions").innerHTML=[...new Set(api.items().filter(p=>p.categoria===cat).map(p=>p.tipo).filter(Boolean))].map(x=>'<option value="'+esc(x)+'"></option>').join("");
 }
 function readRows(){
  for(const input of $("itemVariantRows").querySelectorAll("input[data-variant]")){
   try{rowMemory.set(input.dataset.variant,input.value);}catch{}
  }
 }
 const sizes=()=>{const v=C.unique($("itemSizes").value);return v.length?v:["Única"]};
 const colors=()=>{const v=C.unique($("itemColors").value);return v.length?v:["Único"]};
 function showRows(){
  readRows();
  const variants=$("itemMode").value==="variants";
  $("itemVariantSection").hidden=!variants;$("totalStockLabel").hidden=variants;$("itemStock").disabled=variants;
  if(!variants){$("itemVariantRows").innerHTML="";return;}
  $("itemVariantRows").innerHTML=sizes().flatMap(t=>colors().map(c=>{
    const key=JSON.stringify([t,c]);
    return '<label>'+esc(t)+' · '+esc(c)+'<input type="number" min="0" max="999999" step="1" required data-variant="'+esc(key)+'" value="'+esc(rowMemory.get(key)??"0")+'"></label>';
  })).join("");
 }
 function imagePreview(){
  const src=$("itemImageURL").value.trim()||imageSrc;
  $("imagePreview").innerHTML=src&&C.safeImage(src)?'<img src="'+esc(src)+'" alt="Vista previa de la fotografía">':'<span>Sin fotografía</span>';
 }
 function error(msg,kind="error"){$("editorError").hidden=!msg;$("editorError").textContent=msg||"";$("editorError").className="status "+kind;}
 function open(p=null,draft={},replacement=null){
  replacingId=replacement?.oldId||null;replacementRef=replacement?.ref||null;
  const old=replacingId&&api.items().find(x=>x.id===replacingId);
  if(replacingId&&!old)throw Error("El producto anterior ya no está disponible.");
  editingId=p?.id||null;photoSession++;imageBusy=false;$("saveItem").disabled=false;
  $("productForm").reset();rowMemory=new Map();$("itemVariantRows").innerHTML="";
  $("itemId").value=p?.id||draft.id||C.nextId(api.items());$("itemId").readOnly=Boolean(p);
  $("itemReadCode").hidden=Boolean(p||replacingId);$("itemQR").readOnly=Boolean(replacingId);$("itemQR").value=p?.codigoQR||draft.codigoQR||"";$("itemName").value=p?.nombre||draft.nombre||"";
  $("itemCategory").value=p?.categoria||draft.categoria||"";$("itemType").value=p?.tipo||draft.tipo||"";
  $("itemGender").value=p?.publico||draft.publico||"Unisex";formPrice.init(p?.precio??draft.precio??"",!p&&!draft.priceIsFinal);
  $("itemSizes").value=p?S.sizes(p).join(", "):draft.tallas||"Única";$("itemColors").value=p?S.colors(p).join(", "):draft.colores||"Único";
  $("itemDesc").value=p?.detalle||draft.detalle||"";$("itemMode").value=p?S.hasVariants(p)?"variants":"total":draft.mode||"total";$("itemStock").value=p?S.total(p):draft.stock??0;
  if(p&&S.hasVariants(p))for(const row of p.inventario)rowMemory.set(JSON.stringify([row.talla,row.color]),row.stock);
  imageSrc=p?.imagen||draft.imagen||"";$("itemImageURL").value=imageSrc.startsWith("data:")?"":imageSrc;
  $("imageStatus").textContent="Las fotos cargadas se comprimen y quedan incluidas en catálogo.js.";
  populateCategories();showRows();imagePreview();error("");
  $("replaceInfo").hidden=!old;
  $("replaceOld").textContent=old?"Reemplazar: "+old.nombre+" · "+old.id+" · "+S.total(old)+" unidades anteriores":"";
  $("replaceSource").textContent=replacement?.note||"";
  const source=$("replaceSourceLink");source.hidden=!replacementRef?.enlace;source.removeAttribute("href");if(replacementRef?.enlace)source.href=replacementRef.enlace;
  $("replaceUseImage").hidden=!replacementRef?.imagen||Boolean(imageSrc);
  $("editorTitle").textContent=old?"Reemplazar producto":p?"Editar producto":"Nuevo producto";
  $("saveItem").textContent=old?"Confirmar reemplazo":"Guardar producto";
  if(!editor.open)editor.showModal();
  $(old&&draft.nombre?draft.categoria?"itemPrice":"itemCategory":"itemName").focus();
 }
 function close(){photoSession++;if(editor.open)editor.close();}
 $("replaceUseImage").addEventListener("click",()=>{
  if(!replacingId||!replacementRef?.imagen)return;
  if(!window.confirm("¿Tienes permiso para utilizar esta fotografía en tu catálogo?"))return;
  $("itemImageURL").value=replacementRef.imagen;imagePreview();$("replaceUseImage").hidden=true;
 });
 $("addItem").addEventListener("click",()=>open());
 $("closeEditor").addEventListener("click",close);$("cancelEditor").addEventListener("click",close);
 editor.addEventListener("close",()=>{photoSession++;});
 for(const id of ["itemSizes","itemColors","itemMode"])$(id).addEventListener("change",showRows);
 $("itemCategory").addEventListener("input",populateTypes);
 $("itemImageURL").addEventListener("input",imagePreview);
 $("removeImage").addEventListener("click",()=>{photoSession++;imageBusy=false;$("saveItem").disabled=false;imageSrc="";$("itemImageURL").value="";$("itemImageFile").value="";imagePreview();});
 $("itemPhotoButton").onclick=()=>$("itemImageFile").click();
 $("itemImageFile").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  if(file.size>25000000||(!file.type.startsWith("image/")&&file.type)){error("Elige una foto de hasta 25 MB.");e.target.value="";return;}
  const session=++photoSession;imageBusy=true;$("saveItem").disabled=true;$("imageStatus").textContent="Procesando la fotografía…";
  let url,bitmap;
  try{
   let img;
   if(typeof createImageBitmap==="function"){try{bitmap=await createImageBitmap(file);img=bitmap;}catch{}}
   if(!img){url=URL.createObjectURL(file);img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url;});}
   const scale=Math.min(1,900/Math.max(img.width,img.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const result=canvas.toDataURL("image/webp",.83);const data=result.startsWith("data:image/webp")?result:canvas.toDataURL("image/jpeg",.85);
   if(session!==photoSession||!editor.open)return;
   imageSrc=data;$("itemImageURL").value="";imagePreview();error("");$("imageStatus").textContent="Foto preparada. Se incluirá al guardar el producto.";
  }catch{if(session===photoSession)error("No se pudo cargar la foto. Prueba con otra imagen.");}
  finally{if(url)URL.revokeObjectURL(url);bitmap?.close();if(session===photoSession){imageBusy=false;$("saveItem").disabled=false;e.target.value="";}}
 });
 $("productForm").addEventListener("submit",e=>{
  e.preventDefault();if(imageBusy){error("Espera a que termine de procesarse la imagen.");return;}
  try{
   readRows();
   const rows=sizes().flatMap(t=>colors().map(c=>({talla:t,color:c,stock:rowMemory.get(JSON.stringify([t,c]))??"0"})));
   const p=C.fromFields({id:$("itemId").value,codigoQR:$("itemQR").value,nombre:$("itemName").value,categoria:$("itemCategory").value,tipo:$("itemType").value,publico:$("itemGender").value,precio:$("itemPrice").value,tallas:$("itemSizes").value,colores:$("itemColors").value,detalle:$("itemDesc").value,imagen:$("itemImageURL").value.trim()||imageSrc,mode:$("itemMode").value,stock:$("itemStock").value},rows,api.items(),editingId);
   if(replacingId){
    const old=api.items().find(x=>x.id===replacingId);
    if(!old)throw Error("El producto anterior ya no está disponible.");
    // Validate before the confirmation. No changes are made by scanning or editing.
    C.replaceProduct(api.items(),replacingId,p);
    if(!window.confirm("¿Reemplazar "+old.nombre+" ("+old.id+") por "+p.nombre+" ("+p.id+")? Se retirarán las "+S.total(old)+" unidades y etiquetas anteriores. El artículo nuevo tendrá "+S.total(p)+" unidades. "+(api.online?"Aplica los cambios al publicar en tienda.":"Aplica los cambios al exportar el catálogo.")))return;
    api.replace(p,replacingId);
   }else api.save(p,editingId);
   close();
  }catch(err){error(err.message);}
 });
 function scanStatus(text,kind=""){const el=$("scanStatus");el.textContent=text;el.className="status "+kind;}
 const mode=()=>$("scanMode").value||"consult";
 const price=p=>"$"+Number(p.precio).toFixed(2);
 const pendingNote=()=>api.online?"Pulsa Publicar en tienda al terminar.":"Descarga el catálogo al terminar.";
 function quantity(){
  const v=Number($("scanQty").value);
  if(!Number.isSafeInteger(v)||v<1||v>999999)throw Error("Indica unidades por lectura entre 1 y 999999.");
  return v;
 }
 const scanControls=["scanMode","scanQty","scanInput","scanSubmit","startCamera","qrImage","qrCapture","qrPhotoButton","qrCaptureButton","lookupFile","lookupTemplate"];
 function lockScan(locked){for(const id of scanControls)$(id).disabled=locked; if(scanReplaceId)$("scanMode").disabled=true;}
 function clearPending(){
  lookupGeneration++;searching=false;pending=null;$("scanPending").hidden=true;$("scanVariantLabel").hidden=true;$("scanVariant").innerHTML="";$("scanVariant").disabled=false;
  $("scanLookupFields").hidden=true;$("lookupUseImage").checked=false;
  for(const id of ["lookupSourceLink","lookupSearchWeb","lookupImageLink"]){$(id).removeAttribute("href");}
  lockScan(false);
 }
 function findKnown(raw){
  return C.knownReference(api.items(),raw);
 }
 function referenceStatus(text){$("lookupReferenceStatus").textContent=text||L.referenceCount()+" referencias importadas en este navegador.";}
 $("lookupFile").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file||pending||searching)return;
  try{if(file.size>4000000)throw Error("El archivo no debe superar 4 MB.");const r=L.importText(await file.text());
   referenceStatus(r.accepted+" referencias cargadas · "+r.skipped+" omitidas · "+r.total+" códigos. "+(r.persisted?"Guardadas en este navegador.":"Solo en esta sesión: no hay espacio de almacenamiento."));
  }catch(err){referenceStatus("No se pudo importar: "+err.message);}finally{e.target.value="";}
 });
 $("lookupTemplate").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([L.template()],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");
  a.href=url;a.download="Emily-referencias-proveedor.csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 function setLookupPending(raw,draft,ref,qty,reason){
  searching=false;
  if(fullScan){const fields={...draft,nombre:ref?.nombre||draft.nombre||"",categoria:ref?.categoria||draft.categoria||"",precio:ref?.precio??draft.precio??"",tipo:ref?.tipo||draft.tipo||"",detalle:ref?.detalle||draft.detalle||"",publico:ref?.publico||draft.publico||"Unisex",tallas:ref?.tallas||draft.tallas||"Única",colores:ref?.colores||draft.colores||"Único",stock:qty};scanner.close();open(null,fields);error(ref?"Datos de referencia cargados. Verifica categoría, precio y stock antes de guardar.":reason||"Código cargado. Completa los datos que no contiene.",ref?"success":"");return;}
  pending={action:"lookup-create",raw,draft,ref,qty};
  $("scanPending").hidden=false;$("scanLookupFields").hidden=false;$("scanVariantLabel").hidden=true;
  $("scanPendingName").textContent=ref?"Producto identificado por su código":"Código nuevo: "+raw;
  $("scanPendingInfo").textContent=(ref?ref.fuente+". "+(ref.precio!==undefined?"Precio de venta importado; revísalo.":"Indica tu precio de venta."):(reason||"No hay datos de referencia. Completa solo nombre, categoría y precio."))+" · "+qty+" unidades iniciales.";
  populateCategories();
  $("lookupName").value=ref?.nombre||"";$("lookupCategory").value=ref?.categoria||"";lookupPrice.init(ref?.precio??"",true);
  $("lookupDetail").textContent=ref?.detalle||"";$("lookupDetail").hidden=!ref?.detalle;
  const source=$("lookupSourceLink");source.hidden=!ref?.enlace;if(ref?.enlace)source.href=ref.enlace;
  const web=$("lookupSearchWeb");web.hidden=!/^\d{6,18}$/.test(raw);if(!web.hidden)web.href="https://www.google.com/search?q="+encodeURIComponent(raw);
  $("lookupPhotoChoice").hidden=!ref?.imagen;$("lookupUseImage").checked=false;if(ref?.imagen)$("lookupImageLink").href=ref.imagen;
  $("scanConfirm").textContent="Registrar producto";lockScan(true);
  scanStatus(ref?"Revisa los datos encontrados. No se ha registrado nada todavía.":"Completa los datos mínimos. No se ha modificado el inventario.");
  $(ref?.nombre?ref?.categoria?"lookupPrice":"lookupCategory":"lookupName").focus();
 }
 function lookupFields(){
  const {draft,ref,qty}=pending;
  return {...draft,nombre:$("lookupName").value.trim(),categoria:$("lookupCategory").value.trim(),precio:$("lookupPrice").value,priceIsFinal:true,
   tipo:ref?.tipo||"",detalle:ref?.detalle||"",publico:ref?.publico||"Unisex",tallas:ref?.tallas||"Única",colores:ref?.colores||"Único",
   imagen:$("lookupUseImage").checked?ref?.imagen||"":"",mode:"total",stock:qty};
 }
 $("lookupEditFull").addEventListener("click",()=>{
  if(pending?.action!=="lookup-create")return;const draft=lookupFields();scanner.close();open(null,draft);
 });
 function showReplacement(raw,oldId,ref,reason){
  const draft=C.replacementDraft(api.items(),oldId,raw,ref);
  const data=C.registrationData(raw);
  const note=data?"Datos cargados desde el QR de registro. Verifica la identificación.":ref?ref.fuente+". Verifica los datos encontrados.":(reason||"No se identificó el artículo. Completa manualmente los datos que faltan.");
  stopCam();scanner.close();open(null,draft,{oldId,ref,note});
 }
 function scanForReplacement(raw){
  const oldId=scanReplaceId;
  // Validate before starting any lookup, including old and duplicate labels.
  const draft=C.replacementDraft(api.items(),oldId,raw);
  if(C.registrationData(raw)){showReplacement(raw,oldId,null);return;}
  const ref=L.local(raw);
  if(ref){showReplacement(raw,oldId,ref);return;}
  if(api.online&&api.externalLookup!==false&&L.externalEligible(raw)&&window.EMILY_CLOUD?.lookupProduct){searchExternal(raw,draft,0,oldId);return;}
  showReplacement(raw,oldId,null,L.externalEligible(raw)?"Consulta comercial reservada a administración. Puedes completar la ficha manualmente.": "El código no contiene una ficha reconocida. Completa los datos manualmente.");
 }
 async function searchExternal(raw,draft,qty,oldId=null){
  searching=true;const generation=++lookupGeneration;lockScan(true);scanStatus("Buscando el código comercial…");
  let ref=null,reason="";
  try{
   const data=await window.EMILY_CLOUD.lookupProduct(raw);
   if(data.status==="found")ref=L.fromRemote(data.product,raw);
   if(!ref)reason=data.status==="ambiguous"?"Se encontraron resultados diferentes; no se asignó ninguno.":data.reason==="limit"?"La consulta externa alcanzó su límite temporal.":data.status==="not_found"?"El código no figura en la base comercial.": "La consulta externa no pudo verificar el producto.";
  }catch(err){reason=err.message||"No se pudo consultar la base externa.";}
  if(!scanner.open||lookupGeneration!==generation)return;
  if(oldId){
   try{
    if(scanReplaceId!==oldId)return;
    showReplacement(raw,oldId,ref,reason);
   }catch(err){clearPending();scanStatus(err.message,"error");}
  }else setLookupPending(raw,draft,ref,qty,reason);
 }
 function count(){
  $("scanCount").hidden=!ops;
  $("scanCount").textContent=ops+" operaciones · "+entered+" entradas · "+sold+" ventas. "+pendingNote();
 }
 function scanAgain(){clearPending();$("scanInput").value="";$("scanInput").focus();count();}
 function setPending(action,p,qty,exact=null){
  pending={action,p,qty,exact};$("scanPending").hidden=false;
  $("scanPendingName").textContent=p.nombre+" · "+price(p);
  $("scanPendingInfo").textContent=action==="create"?"Nuevo producto · "+p.categoria+" · "+qty+" unidades iniciales. Confirma que los datos son correctos.":(action==="entry"?"Entrada de ":"Venta de ")+qty+" unidades. Selecciona la variante.";
  const variant=action!=="create"&&!exact;
  if(exact){
   const available=S.variant(p,exact.talla,exact.color);
   $("scanPendingInfo").textContent=(action==="entry"?"Entrada de ":"Venta de ")+qty+" unidades · Talla: "+exact.talla+" · Color: "+exact.color+" · "+(S.hasVariants(p)?"Stock de la variante: ":"Stock compartido: ")+available+".";
  }
  $("scanVariantLabel").hidden=!variant;
  $("scanVariant").disabled=Boolean(exact);
  $("scanVariant").innerHTML=variant?'<option value="">Elige talla y color</option>'+S.sizes(p).flatMap(t=>S.colors(p).map(c=>({t,c}))).map(({t,c},i)=>'<option value="'+i+'">'+esc(t)+" / "+esc(c)+" · Stock: "+S.variant(p,t,c)+'</option>').join(""):"";
  $("scanVariant").value="";
  $("scanConfirm").textContent=action==="create"?"Registrar producto":"Confirmar "+(action==="entry"?"entrada":"venta");
  lockScan(true);
  scanStatus("Confirma antes de continuar.");
  $(variant?"scanVariant":"scanConfirm").focus();
 }
 function adjust(p,action,qty,index=0,exact=null){
  const result=api.adjustStock(p.id,action,qty,index);
  ops++;if(action==="entry")entered+=qty;else sold+=qty;
  scanAgain();
  const v=exact||(S.hasVariants(p)?result.row:null);
  scanStatus((action==="entry"?"+":"−")+qty+" · "+p.nombre+" · "+price(p)+(v?" · "+v.talla+" / "+v.color:"")+" · "+(v&&!S.hasVariants(p)?"Stock compartido: ":"Stock actual: ")+result.stock+".","success");
 }
 async function scanText(text){
  if(pending||searching){scanStatus(searching?"Espera la consulta del código.":"Confirma o cancela la operación pendiente.","error");return;}
  stopCam();
  const raw=String(text??"").trim();$("scanInput").value=raw;
  if(!raw){scanStatus("Introduce o escanea un código.","error");return;}
  if(raw.length>512){scanStatus("El código es demasiado largo (máximo 512 caracteres).","error");return;}
  try{
   if(api.lookup&&!C.isRetired(api.items(),raw)&&!C.knownReference(api.items(),raw)){
    searching=true;const generation=++lookupGeneration;lockScan(true);scanStatus("Buscando en el inventario de Emily…");
    try{await api.lookup(raw);}finally{if(generation===lookupGeneration){searching=false;lockScan(false);}}
    if(!scanner.open||generation!==lookupGeneration)return;
   }
   if(scanReplaceId){scanForReplacement(raw);return;}
   if(C.isRetired(api.items(),raw))throw Error("Este código pertenece a un producto reemplazado. Utiliza la etiqueta del producto nuevo.");
   const data=C.registrationData(raw),action=mode(),qty=action==="consult"?0:quantity();
   const exact=C.variantFromCode(raw);
   if(exact){
    const p=api.items().find(x=>C.code(x.id)===C.code(exact.id));
    if(!p)throw Error("El modelo de este QR ya no está registrado.");
    if(!C.hasVariant(p,exact))throw Error("La talla o el color de este QR no existe en el producto actual. No se modificó el stock.");
    if(action==="consult"){
     if(fullScan){scanner.close();open(p);return;}scanner.close();api.locate(p.id,exact);
     api.message("QR de variante: "+p.nombre+" · "+price(p)+" · Talla: "+exact.talla+" · Color: "+exact.color+" · "+(S.hasVariants(p)?"Stock de la variante: ":"Stock compartido: ")+S.variant(p,exact.talla,exact.color)+".");
    }else setPending(action,p,qty,exact);
    return;
   }
   const known=findKnown(raw);
   if(known){
    if(action==="consult"){if(fullScan){scanner.close();open(known);return;}scanner.close();api.locate(known.id);api.message("Código reconocido: "+known.nombre+" · "+price(known)+" · Stock: "+S.total(known)+".");return;}
    if(S.hasVariants(known)){setPending(action,known,qty);return;}
    adjust(known,action,qty);return;
   }
   if(action==="sale"){scanStatus("Código no registrado. Usa Entrada o Consultar para agregar el producto.","error");return;}
   const draft={...C.draftFromCode(api.items(),raw),...(data||{}),stock:qty};
   if(C.completeRegistration(data)&&!fullScan){
    const p=C.fromFields({...draft,publico:draft.publico||"Unisex"},[],api.items());
    setPending("create",p,qty);return;
   }
   if(data){scanner.close();open(null,{...draft,priceIsFinal:true});api.message("Datos del QR cargados. Completa lo que falte y revisa las existencias.");return;}
   const ref=L.local(raw);
   if(ref){setLookupPending(raw,draft,ref,qty);return;}
   if(api.online&&api.externalLookup!==false&&L.externalEligible(raw)&&window.EMILY_CLOUD?.lookupProduct){searchExternal(raw,draft,qty);return;}
   setLookupPending(raw,draft,null,qty,L.externalEligible(raw)?"Consulta comercial reservada a administración. Puedes completar la ficha manualmente.":L.restricted(raw)?"Código de circulación restringida: necesita el catálogo de tu proveedor.":"Código propio o no GTIN: necesita una referencia del proveedor.");
  }catch(err){scanStatus(err.message,"error");$("scanInput").focus();}
 }
 $("scanConfirm").addEventListener("click",()=>{
  if(!pending)return;
  try{
   const {action,qty}=pending;let p=pending.p;
   if(action==="lookup-create")p=C.fromFields(lookupFields(),[],api.items());
   if(action==="create"||action==="lookup-create"){
    // Volver a validar el alta en el catálogo al confirmar.
    if(findKnown(p.codigoQR)||api.items().some(x=>C.code(x.id)===C.code(p.id)))throw Error("El producto ya está registrado.");
    api.save(p,null);ops++;entered+=qty;scanAgain();
    scanStatus("Registrado: "+p.nombre+" · "+price(p)+" · Stock: "+qty+".","success");
   }else if(pending.exact){
    const exact=pending.exact;
    p=api.items().find(x=>x.id===p.id);
    if(!C.hasVariant(p,exact))throw Error("La variante ya no está disponible. Cancela y vuelve a escanear.");
    const index=S.hasVariants(p)?C.choices(p).findIndex(v=>v.talla===exact.talla&&v.color===exact.color):0;
    if(index<0)throw Error("Variante no encontrada.");
    adjust(p,action,qty,index,exact);
   }else{
    const selected=$("scanVariant").value;
    if(selected==="")throw Error("Selecciona la talla y el color.");
    adjust(p,action,qty,Number(selected));
   }
  }catch(err){scanStatus(err.message,"error");}
 });
 $("scanCancel").addEventListener("click",()=>{scanAgain();scanStatus("Operación cancelada. No se modificó el stock.");});
 function modeChanged(){
  clearPending();stopCam();$("scanQtyLabel").hidden=mode()==="consult";
  $("scanSubmit").textContent=mode()==="consult"?"Consultar":mode()==="entry"?"Registrar entrada":"Registrar venta";
  $("scanModeHelp").textContent=mode()==="consult"?"Consulta los datos sin modificar el stock.":mode()==="entry"?"Cada lectura suma las unidades indicadas.": "Cada lectura descuenta las unidades indicadas. Verifica la cantidad antes de escanear.";
  if(scanReplaceId){
   $("scanSubmit").textContent="Buscar reemplazo";
   $("scanModeHelp").textContent="La lectura solo prepara la ficha nueva; todavía no modifica el catálogo.";
  }
  scanStatus("Listo para escanear. Puedes pegar el código y se buscará automáticamente.");if(!matchMedia("(pointer:coarse)").matches)$("scanInput").focus();
 }
 $("scanMode").addEventListener("change",modeChanged);
 function stopCam(){
  scanSession++;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  $("qrVideo").pause?.();$("qrVideo").srcObject=null;$("qrVideo").hidden=true;$("stopCamera").hidden=true;$("startCamera").disabled=Boolean(pending||searching);
 }
 function openScan(old=null,full=false){
  fullScan=full;stopCam();scanReplaceId=old?.id||null;ops=entered=sold=0;$("scanInput").value="";$("scanMode").value="consult";$("scanQty").value="1";
  $("scanTitle").textContent=old?"Leer código del reemplazo":"Leer QR o código de barras";
  $("scanIntro").textContent=old?"Apunta la cámara al QR o código de barras del artículo NUEVO, o pega el código. Se buscarán sus datos para preparar el formulario.":"Escanea una etiqueta QR o de barras, o pega el código de cualquier lector. Para un producto nuevo, Emily buscará sus datos.";
  $("scanReplacement").hidden=!old;$("scanReplacement").textContent=old?"Vas a reemplazar: "+old.nombre+" · "+old.id+" · "+S.total(old)+" unidades actuales.":"";
  $("scanSettings").hidden=Boolean(old||full);
  if(!scanner.open)scanner.showModal();modeChanged();count();referenceStatus();
 }
 function openReplacement(p){openScan(p);}
 $("scanOpen").addEventListener("click",()=>openScan());
 async function scanNewForm(raw=""){if(editingId||replacingId)return;if($("itemName").value.trim()||$("itemDesc").value.trim()||$("itemPrice").value){if(!await window.EMILY_MOBILE.confirm("¿Buscar otro producto? Los datos de este borrador se reemplazarán por los del código."))return;}close();openScan(null,true);if(raw)scanText(raw);}
 $("itemReadCode").addEventListener("click",()=>scanNewForm($("itemQR").value.trim()));
 window.EMILY_MOBILE.connectPaste($("itemQR"),raw=>{if(!editingId&&!replacingId)scanNewForm(raw);});
 window.EMILY_MOBILE.connectPaste($("scanInput"),scanText);
 $("closeScan").addEventListener("click",()=>{stopCam();scanner.close();});
 scanner.addEventListener("close",()=>{if(scanner.open)return;stopCam();scanReplaceId=null;clearPending();});
 $("stopCamera").addEventListener("click",()=>{stopCam();$("scanStatus").textContent="Cámara detenida.";});
 $("scanForm").addEventListener("submit",e=>{e.preventDefault();scanText($("scanInput").value);});
 async function detector(){
  if(!window.STORE_CODE_READER)throw Error("No se pudo cargar el lector. Actualiza la página e inténtalo de nuevo.");
  return window.STORE_CODE_READER.create();
 }
 $("startCamera").addEventListener("click",async()=>{
  stopCam();const session=++scanSession;$("startCamera").disabled=true;$("stopCamera").hidden=false;
  scanStatus("Solicitando acceso a la cámara…");
  try{
   
   if(!window.STORE_CODE_READER)throw Error("No se pudo cargar el lector. Actualiza la página.");
   // Call the camera directly from the user's tap, including on Safari.
   const media=await window.EMILY_MOBILE.camera();
   if(session!==scanSession||!scanner.open){media.getTracks().forEach(t=>t.stop());return;}
   stream=media;const video=$("qrVideo");video.playsInline=true;video.muted=true;video.autoplay=true;
   video.srcObject=stream;video.hidden=false;
   await window.EMILY_MOBILE.play(video,media);
   if(session!==scanSession||!scanner.open)return;
   const reader=await detector();
   if(session!==scanSession||!scanner.open)return;
   scanStatus("Centra el QR o las barras, con buena luz. Acerca o aleja lentamente hasta que se vea nítido.");
   async function loop(){
    if(session!==scanSession||!scanner.open)return;
    try{if(video.readyState>=2){const codes=await reader.detect(video);if(session!==scanSession||!scanner.open)return;if(codes.length&&codes[0].rawValue){scanText(codes[0].rawValue);return;}}}
    catch{if(session!==scanSession)return;stopCam();scanStatus("No se pudo leer la cámara. Intenta abrirla otra vez o usa Leer foto de código.","error");return;}
    setTimeout(loop,200);
   }
   loop();
  }catch(err){
   if(session===scanSession){
    stopCam();
    scanStatus(err.name==="NotAllowedError"?"Permite el acceso a la cámara en los ajustes de Safari o Chrome y vuelve a intentarlo. También puedes leer una foto.":err.name==="NotReadableError"?"La cámara está ocupada. Cierra otras aplicaciones que la estén utilizando e inténtalo de nuevo.":err.name==="NotFoundError"?"No se encontró una cámara disponible. Usa Leer foto de código.":err.message||"No se pudo abrir la cámara.","error");
   }
  }
 });
 for(const [button,input] of [["qrPhotoButton","qrImage"],["qrCaptureButton","qrCapture"]]){
  $(button).addEventListener("click",()=>$(input).click());
  $(input).addEventListener("change",async e=>{
   const file=e.target.files?.[0];if(!file)return;stopCam();const session=++scanSession;e.target.value="";lockScan(true);scanStatus("Leyendo la imagen…");
   try{const raw=await window.EMILY_MOBILE.photo(file);if(session!==scanSession||!scanner.open)return;lockScan(false);scanText(raw);}
   catch(err){if(session===scanSession)scanStatus(err.message||"No se pudo leer la foto.","error");}
   finally{if(session===scanSession&&!pending&&!searching)lockScan(false);}
  });
 }
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&stream)stopCam();});
 function qrLabel(p,registration=false,variant=null){
  try{
   if(variant&&!C.hasVariant(p,variant))throw Error("La talla o el color no están registrados.");
   if(variant)registration=false;
   const publicLink=registration?null:variant?C.variantURL(p.id,variant.talla,variant.color):C.productURL(p.id);
   const text=variant?C.variantCode(p.id,variant.talla,variant.color):registration?C.registrationCode(p):publicLink||"EMILY:"+encodeURIComponent(p.id);
   const matrix=window.EMILY_QR.matrix(text),size=matrix.length,quiet=4,scale=8,canvas=$("qrCanvas");
   canvas.width=canvas.height=(size+quiet*2)*scale;const ctx=canvas.getContext("2d");
   ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";
   matrix.forEach((row,y)=>row.forEach((on,x)=>{if(on)ctx.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale);}));
   activeLabel=p;activeVariant=variant;registrationLabel=registration;
   $("downloadQR").disabled=false;
   $("labelTitle").textContent=variant?"Etiqueta QR de variante":registration?"QR de registro":"Etiqueta QR";
   $("toggleRegistrationQR").hidden=Boolean(variant);
   $("toggleRegistrationQR").textContent=registration?"Volver al QR público":"Generar QR de registro";
   $("labelProduct").textContent=p.nombre;$("labelCode").textContent=p.id+(variant?" · Talla: "+variant.talla+" · Color: "+variant.color:"");
   const link=$("labelPublicLink"),help=$("labelHelp");
   link.hidden=!publicLink;
   if(publicLink){
    link.href=publicLink;
    help.textContent=variant?"Este QR abre la talla y el color indicados y los identifica en el inventario. "+(S.hasVariants(p)?"Consulta las existencias publicadas de esta combinación.":"Este modelo utiliza stock compartido; la disponibilidad no se separa por variante."):"Escanea con la cámara del celular para ver la ficha, el precio y las existencias publicadas. El mismo QR sirve para identificar este modelo en el inventario.";
    $("labelPublishNote").hidden=false;
   }else if(registration){
    link.removeAttribute("href");help.textContent="QR interno con referencia, nombre, categoría, precio y variantes. Escanéalo desde el inventario para prellenar un alta. No incluye fotografía, descripción ni las unidades de stock; utiliza la cantidad definida al escanear.";
    $("labelPublishNote").hidden=true;
   }else{
    link.removeAttribute("href");help.textContent=(variant?"QR interno de esta talla y color. ":"QR interno de inventario. ")+"Configura la URL pública de la tienda para que también abra la ficha del producto.";
    $("labelPublishNote").hidden=true;
   }
   if(!label.open)label.showModal();
  }catch(err){activeLabel=null;activeVariant=null;$("downloadQR").disabled=true;api.message("No se pudo generar el QR: "+err.message,"error");if(label.open) $("labelHelp").textContent="No se pudo generar el QR solicitado: "+err.message;}
 }
 $("toggleRegistrationQR").addEventListener("click",()=>{if(activeLabel&&!activeVariant)qrLabel(activeLabel,!registrationLabel);});
 $("closeLabel").addEventListener("click",()=>label.close());
 $("downloadQR").addEventListener("click",()=>{
  if(!activeLabel)return;
  const a=document.createElement("a"),qr=$("qrCanvas");
  let image=qr;
  if(activeVariant){
   // Una etiqueta legible también fuera de la pantalla; no incluir el stock ni el precio, que cambian.
   const out=document.createElement("canvas"),size=qr.width;
   out.width=Math.max(size,560);out.height=size+150;
   const ctx=out.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,out.width,out.height);
   ctx.drawImage(qr,Math.floor((out.width-size)/2),0);
   ctx.fillStyle="#111";ctx.textAlign="center";
   const lines=[activeLabel.nombre,activeLabel.id,"Talla: "+activeVariant.talla+" · Color: "+activeVariant.color];
   lines.forEach((line,i)=>{ctx.font=(i===0?"bold 22px":i===2?"bold 23px":"19px")+" Arial";ctx.fillText(line,out.width/2,size+30+i*35,out.width-24);});
   image=out;
  }
  const safe=v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]/g,"_").slice(0,80);
  a.href=image.toDataURL("image/png");a.download=(registrationLabel?"Emily-QR-registro-":"Emily-QR-")+safe(activeLabel.id)+(activeVariant?"-Talla-"+safe(activeVariant.talla)+"-Color-"+safe(activeVariant.color):"")+".png";document.body.appendChild(a);a.click();a.remove();
 });
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stopCam();});
 window.addEventListener("pagehide",stopCam);
 return {open,openScan,openReplacement,qrLabel,scanText};
}
return {init};
})();