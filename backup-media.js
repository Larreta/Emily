"use strict";
// Emily media backup v2: authenticated, individually encrypted frames.
// No password, session token or plaintext backup is sent to another service.
globalThis.EMILY_MEDIA_BACKUP=(()=>{
 const B=globalThis.EMILY_BACKUP, enc=new TextEncoder(), dec=new TextDecoder("utf-8",{fatal:true});
 const magic=enc.encode("EMILYB02"), HEADER=32, MAX_TOTAL=512*1024*1024, MAX_FILE=10*1024*1024;
 const GALLERY_INSTALL="-- Emily: instala las galerías en un proyecto NUEVO tras recuperar el catálogo.\nbegin;\ncreate table if not exists public.emily_product_gallery (\n sku text not null primary key check(sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),\n product_name text not null, version bigint not null default 1 check(version>0),\n items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array' and jsonb_array_length(items)<=10),\n cover_path text, updated_at timestamptz not null default now()\n);\nalter table public.emily_product_gallery enable row level security;\nrevoke all on public.emily_product_gallery from public,anon,authenticated;\ngrant select on public.emily_product_gallery to anon,authenticated;\ninsert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)\nvalues('emily-product-media','emily-product-media',true,10485760,array['image/jpeg','video/mp4'])\non conflict(id) do nothing;\ndrop policy if exists \"emily_gallery_admin_read\" on public.emily_product_gallery;\ncreate policy \"emily_gallery_admin_read\" ON public.emily_product_gallery AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT emily_my_role() AS emily_my_role) = 'admin'::text));\ndrop policy if exists \"emily_gallery_public_read\" on public.emily_product_gallery;\ncreate policy \"emily_gallery_public_read\" ON public.emily_product_gallery AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1\n   FROM emily_products p\n  WHERE ((p.sku = emily_product_gallery.sku) AND ((p.data ->> 'nombre'::text) = emily_product_gallery.product_name)))));\ndrop policy if exists \"emily_gallery_storage_admin_select\" on storage.objects;\ncreate policy \"emily_gallery_storage_admin_select\" ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated USING (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text)));\ndrop policy if exists \"emily_gallery_storage_delete_unused\" on storage.objects;\ncreate policy \"emily_gallery_storage_delete_unused\" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text) AND (NOT (EXISTS ( SELECT 1\n   FROM (emily_product_gallery g\n     CROSS JOIN LATERAL jsonb_array_elements(g.items) i(value))\n  WHERE ((i.value ->> 'path'::text) = objects.name))))));\ndrop policy if exists \"emily_gallery_storage_insert\" on storage.objects;\ncreate policy \"emily_gallery_storage_insert\" ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'emily-product-media'::text) AND (( SELECT emily_my_role() AS emily_my_role) = 'admin'::text) AND (name ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|mp4)$'::text) AND (EXISTS ( SELECT 1\n   FROM emily_products p\n  WHERE (p.sku = split_part(objects.name, '/'::text, 1))))));\nCREATE OR REPLACE FUNCTION public.emily_gallery_save(p_sku text, p_product_name text, p_version bigint, p_items jsonb, p_cover text)\n RETURNS jsonb\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''\nAS $function$\ndeclare\n  row_version bigint;\n  current_name text;\n  item jsonb;\n  item_path text;\n  item_kind text;\n  photos int:=0;\n  videos int:=0;\n  seen text[]:='{}';\n  row_result public.emily_product_gallery%rowtype;\nbegin\n  if public.emily_my_role() is distinct from 'admin' then raise exception 'Solo administración puede modificar la galería.'; end if;\n  if p_sku is null or p_sku !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' or p_version is null or p_version<0 then raise exception 'Referencia o versión inválida.'; end if;\n  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_sku,2311));\n  select data->>'nombre' into current_name from public.emily_products where sku=p_sku;\n  if current_name is null or current_name is distinct from p_product_name then raise exception 'El producto cambió o no está publicado. Actualiza el catálogo.'; end if;\n  select version into row_version from public.emily_product_gallery where sku=p_sku for update;\n  if coalesce(row_version,0)<>p_version then raise exception 'Otra sesión actualizó esta galería. Vuelve a abrirla antes de guardar.'; end if;\n  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>10 then raise exception 'Máximo 8 fotografías y 2 videos.'; end if;\n  for item in select value from jsonb_array_elements(p_items) loop\n    if jsonb_typeof(item)<>'object' or (item - 'path' - 'type')<>'{}'::jsonb then raise exception 'Archivo inválido.'; end if;\n    item_path:=item->>'path'; item_kind:=item->>'type';\n    if item_path is null or item_kind is null or item_kind not in ('image','video') or split_part(item_path,'/',1)<>p_sku\n      or item_path !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|mp4)$'\n      or item_path=any(seen) then raise exception 'Archivo inválido o duplicado.'; end if;\n    if item_kind='image' then\n      photos:=photos+1;\n      if right(item_path,4)<>'.jpg' then raise exception 'Formato de fotografía inválido.'; end if;\n    else\n      videos:=videos+1;\n      if right(item_path,4)<>'.mp4' then raise exception 'Formato de video inválido.'; end if;\n    end if;\n    if not exists(select 1 from storage.objects o where o.bucket_id='emily-product-media' and o.name=item_path\n      and o.metadata->>'mimetype'=case item_kind when 'image' then 'image/jpeg' else 'video/mp4' end)\n      then raise exception 'Falta un archivo o su formato no coincide. Reintenta la carga.'; end if;\n    seen:=array_append(seen,item_path);\n  end loop;\n  if photos>8 or videos>2 then raise exception 'Máximo 8 fotografías y 2 videos.'; end if;\n  if p_cover is not null and not exists(select 1 from jsonb_array_elements(p_items) i where i->>'path'=p_cover and i->>'type'='image') then raise exception 'La portada debe ser una fotografía de la galería.'; end if;\n  insert into public.emily_product_gallery(sku,product_name,version,items,cover_path)\n  values(p_sku,current_name,1,p_items,p_cover)\n  on conflict(sku) do update set product_name=excluded.product_name,version=emily_product_gallery.version+1,items=excluded.items,cover_path=excluded.cover_path,updated_at=now()\n  returning * into row_result;\n  return to_jsonb(row_result);\nend;\n$function$;\nrevoke all on function public.emily_gallery_save(text,text,bigint,jsonb,text) from public,anon,authenticated;\ngrant execute on function public.emily_gallery_save(text,text,bigint,jsonb,text) to authenticated;\ncommit;\nnotify pgrst,'reload schema';\n";
 const internalNames=["cash_test_archive","cash_test_order_requests","operations_reset_archive","operations_reset_clients","operations_reset_keys","order_email"];
 const galleryRx=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|mp4)$/;
 const assetRx=/^assets\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpe?g|png|webp|gif|svg|avif)$/i;
 const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
 const object=o=>o&&typeof o==="object"&&!Array.isArray(o);
 const exact=(o,ks)=>object(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
 const fail=msg=>{throw Error(msg);};
 function legacy(x){
  const tables={...x.tables},counts={...x.counts};delete tables.emily_product_gallery;delete counts.emily_product_gallery;
  return JSON.stringify({format:x.format,schema_version:16,created_at:x.created_at,tables,counts,sequences:x.sequences});
 }
 function inspect(raw){
  if(typeof raw!=="string"||enc.encode(raw).length>B.MAX)fail("La copia de registros supera el límite.");
  const x=JSON.parse(raw);
  if(x?.schema_version!==26||!object(x.tables)||!object(x.counts))fail("No se recibió el respaldo integral actualizado.");
  const summary=B.validate(legacy(x));
  const rows=x.tables.emily_product_gallery;
  if(!Array.isArray(rows)||x.counts.emily_product_gallery!==rows.length||!exact(x.internal_tables,internalNames)||!exact(x.internal_counts,internalNames))fail("Faltan registros del respaldo ampliado.");
  for(const k of internalNames){if(!Array.isArray(x.internal_tables[k])||!x.internal_tables[k].every(object)||x.internal_counts[k]!==x.internal_tables[k].length)fail("Historial interno incompleto.");}
  const referenced=new Set();
  for(const g of rows){
   if(!object(g)||typeof g.sku!=="string"||!Array.isArray(g.items)||g.items.length>10)fail("Galería inválida.");
   const paths=new Set();
   for(const it of g.items){
    if(!object(it)||typeof it.path!=="string"||!galleryRx.test(it.path)||it.path.split("/")[0]!==g.sku||paths.has(it.path)||it.type!==(it.path.endsWith(".jpg")?"image":"video"))fail("Archivo de galería inválido.");
    paths.add(it.path);referenced.add(it.path);
   }
   if(g.cover_path!==null&&(!paths.has(g.cover_path)||!g.cover_path.endsWith(".jpg")))fail("Portada inválida.");
  }
  if(!Array.isArray(x.media)||x.media.length!==referenced.size)fail("El inventario de fotos y videos no está completo.");
  const seen=new Set();
  const files=x.media.map(m=>{
   if(!exact(m,["path","size","mime"])||!referenced.has(m.path)||seen.has(m.path)||!Number.isSafeInteger(m.size)||m.size<1||m.size>MAX_FILE||m.mime!==(m.path.endsWith(".jpg")?"image/jpeg":"video/mp4"))fail("Hay un archivo multimedia inválido.");
   seen.add(m.path);
   return {kind:"gallery",path:m.path,size:m.size,mime:m.mime};
  });
  // Public catalog image references: data URLs are already inside the JSON.
  // Same-origin published assets are copied too; external URLs remain references.
  const assets=new Set(),external=new Set();
  const walk=(o)=>{
   if(typeof o==="string"){if(assetRx.test(o))assets.add(o);else if(/^https?:\/\//i.test(o)&&/\.(?:jpe?g|png|webp|gif|avif|svg)(?:[?#]|$)/i.test(o))external.add(o);return;}
   if(o&&typeof o==="object")Object.values(o).forEach(walk);
  };
  x.tables.emily_products.forEach(r=>{walk(r.data);if(!r.data?.imagen&&Number.isInteger(r.data?.imagenPos)&&r.data.imagenPos>=0)assets.add("assets/producto-"+String(r.data.imagenPos+1).padStart(2,"0")+".webp");const src=r.data?.imagen;if(typeof src==="string"&&/^https?:\/\//i.test(src))external.add(src);});
  x.tables.emily_theme.forEach(r=>walk(r.data));
  for(const path of [...assets].sort())files.push({kind:"asset",path});
  if(files.length>20000||files.reduce((n,f)=>n+(f.size||0),0)>MAX_TOTAL)fail("Hay demasiados archivos para una sola copia. Utiliza un respaldo por servidor.");
  return {x,files,legacyRaw:legacy(x),summary:{...summary,counts:{...summary.counts,emily_product_gallery:rows.length},mediaCount:files.filter(f=>f.kind==="gallery").length,assetCount:assets.size,externalCount:external.size,internalCount:Object.values(x.internal_counts).reduce((a,b)=>a+b,0),full:true}};
 }
 async function derive(password,salt){
  if(!B.passwordOk(password))fail("Utiliza una frase de 16 a 256 caracteres.");
  if(!globalThis.crypto?.subtle)fail("El navegador no permite cifrar. Abre Emily por HTTPS.");
  const pw=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},pw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 }
 const uint=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;};
 const uread=b=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);
 function params(header,index,length){const n=uint(index),iv=new Uint8Array(12),aad=new Uint8Array(40);iv.set(header.slice(24,32));iv.set(n,8);aad.set(header);aad.set(n,32);aad.set(uint(length),36);return {name:"AES-GCM",iv,additionalData:aad,tagLength:128};}
 async function frame(k,h,index,bytes){const len=bytes.byteLength+16;return [uint(len),await crypto.subtle.encrypt(params(h,index,len),k,bytes)];}
 async function create(raw,password,load,progress=()=>{}){
  const info=inspect(raw),header=new Uint8Array(HEADER);
  header.set(magic);header.set(crypto.getRandomValues(new Uint8Array(16)),8);header.set(crypto.getRandomValues(new Uint8Array(8)),24);
  const k=await derive(password,header.slice(8,24));
  const parts=[header,...await frame(k,header,0,enc.encode(raw))];
  let total=parts.reduce((s,p)=>s+p.byteLength,0);
  for(let i=0;i<info.files.length;i++){
   const f=info.files[i];progress(i+1,info.files.length);
   const blob=await load(f);
   if(!(blob instanceof Blob)||blob.size<1||blob.size>MAX_FILE||(f.size!==undefined&&blob.size!==f.size))fail("No se pudo verificar el tamaño de "+f.path+". No se creó una copia parcial.");
   if(f.mime&&blob.type.split(";")[0]!==f.mime)fail("El formato de "+f.path+" no coincide.");
   total+=blob.size+20;if(total>MAX_TOTAL)fail("La copia supera 512 MiB. No se creó un archivo parcial. Usa un respaldo por servidor.");
   parts.push(...await frame(k,header,i+1,await blob.arrayBuffer()));
  }
  return {blob:new Blob(parts,{type:"application/octet-stream"}),summary:info.summary};
 }
 async function open(file,password,progress=()=>{}){
  if(!file||file.size<8)fail("Archivo vacío.");
  const start=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(magic.some((b,i)=>start[i]!==b))return B.decrypt(file,password);
  if(file.size<HEADER+20||file.size>MAX_TOTAL)fail("Archivo incompleto o demasiado grande.");
  const h=new Uint8Array(await file.slice(0,HEADER).arrayBuffer()),k=await derive(password,h.slice(8,24));
  let offset=HEADER;
  async function read(index,max){
   if(offset+4>file.size)fail("Faltan archivos en el respaldo.");
   const len=uread(new Uint8Array(await file.slice(offset,offset+4).arrayBuffer()));offset+=4;
   if(len<17||len>max+16||offset+len>file.size)fail("Archivo dañado o incompleto.");
   const cipher=await file.slice(offset,offset+len).arrayBuffer();offset+=len;
   try{return await crypto.subtle.decrypt(params(h,index,len),k,cipher);}catch{fail("Frase incorrecta o archivo alterado.");}
  }
  const raw=dec.decode(await read(0,B.MAX)), info=inspect(raw),files=[];
  for(let i=0;i<info.files.length;i++){
   const f=info.files[i];progress(i+1,info.files.length);
   const bytes=await read(i+1,MAX_FILE);
   if(f.size!==undefined&&bytes.byteLength!==f.size)fail("El tamaño del archivo "+f.path+" no coincide.");
   files.push({...f,blob:new Blob([bytes],{type:f.mime||"application/octet-stream"})});
  }
  if(offset!==file.size)fail("La copia contiene datos adicionales inesperados.");
  return {raw:info.legacyRaw,fullRaw:raw,summary:info.summary,files,x:info.x};
 }
 // Stored ZIP for offline recovery; no dependency on external scripts.
 const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
 function header(n){return new Uint8Array(n);}
 async function zip(entries){
  if(entries.length>65535)fail("Demasiados archivos para el paquete ZIP.");
  const chunks=[],central=[];let offset=0,csize=0;
  for(const {path,blob} of entries){
   const name=enc.encode(path),size=blob.size,sum=crc(new Uint8Array(await blob.arrayBuffer()));
   const local=header(30),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,0x21,true);l.setUint32(14,sum,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);
   const cd=header(46),c=new DataView(cd.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,0x21,true);c.setUint32(16,sum,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
   chunks.push(local,name,blob);central.push(cd,name);offset+=30+name.length+size;csize+=46+name.length;
  }
  const end=header(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,entries.length,true);d.setUint16(10,entries.length,true);d.setUint32(12,csize,true);d.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end],{type:"application/zip"});
 }
 function details(el,s){
  if(!s.full){const p=document.createElement("p");p.className="backup-warning";p.textContent="Copia anterior: no contiene archivos multimedia ni los historiales ampliados.";el.append(p);return;}
  const p=document.createElement("p");p.textContent="Galerías: "+s.counts.emily_product_gallery+" · Fotos y videos adicionales: "+s.mediaCount+" · Archivos del catálogo y apariencia: "+s.assetCount+" · Registros internos: "+s.internalCount+".";el.append(p);
  if(s.externalCount){const w=document.createElement("p");w.className="backup-warning";w.textContent=s.externalCount+" enlaces de imágenes externas se conservan como referencias, no como archivos.";el.append(w);}
 }
 function textBlob(t){return new Blob([t],{type:"text/plain;charset=utf-8"});}
 function sqlJson(value){const bytes=enc.encode(JSON.stringify(value)),chunks=[];for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));return "convert_from(decode('"+chunks.join("\n")+"','base64'),'UTF8')::jsonb";}
 function restoreGallery(x){
  return "-- SOLO proyecto nuevo, tras instalar el módulo de galería y cargar los archivos en Storage.\nBEGIN;\nDO $restore_gallery$\nDECLARE j jsonb := "+sqlJson(x.tables.emily_product_gallery)+";\nBEGIN\nIF EXISTS(SELECT 1 FROM public.emily_product_gallery) THEN RAISE EXCEPTION 'La galería destino debe estar vacía; no se sobrescribirá nada.'; END IF;\nIF EXISTS(SELECT 1 FROM jsonb_array_elements(j) g CROSS JOIN LATERAL jsonb_array_elements(g->'items') i LEFT JOIN storage.objects o ON o.bucket_id='emily-product-media' AND o.name=i->>'path' WHERE o.id IS NULL) THEN RAISE EXCEPTION 'Faltan archivos en Storage; carga primero todas las carpetas.'; END IF;\nIF EXISTS(SELECT 1 FROM jsonb_array_elements(j) g LEFT JOIN public.emily_products p ON p.sku=g->>'sku' WHERE p.sku IS NOT NULL AND p.data->>'nombre' IS DISTINCT FROM g->>'product_name') THEN RAISE EXCEPTION 'Catálogo destino incompatible.'; END IF;\nINSERT INTO public.emily_product_gallery SELECT * FROM jsonb_populate_recordset(NULL::public.emily_product_gallery,j);\nEND $restore_gallery$;\nCOMMIT;\n";
 }
 function restoreHistories(x){
  const tables=["cash_test_archive","cash_test_order_requests","operations_reset_archive","operations_reset_clients","operations_reset_keys","order_email"];
  return "-- SOLO proyecto nuevo con módulos actuales ya instalados. No actives el envío de correos hasta revisar esta cola.\nBEGIN;\nDO $restore_histories$\nDECLARE j jsonb := "+sqlJson(x.internal_tables)+";\nBEGIN\n"+
   tables.map(t=>"IF EXISTS(SELECT 1 FROM emily_internal."+t+") THEN RAISE EXCEPTION 'El historial destino "+t+" no está vacío. No se sobrescribirá.'; END IF;").join("\n")+"\n"+
   tables.map(t=>"INSERT INTO emily_internal."+t+" SELECT * FROM jsonb_populate_recordset(NULL::emily_internal."+t+",j->'"+t+"');").join("\n")+"\nEND $restore_histories$;\nCOMMIT;\n";
 }
 async function recoveryZip(r){
  if(!r?.summary?.full)fail("Esta copia anterior no contiene archivos.");
  const entries=r.files.map(f=>({path:f.kind==="gallery"?"emily-product-media/"+f.path:f.path,blob:f.blob}));
  entries.push({path:"galerias.json",blob:textBlob(JSON.stringify(r.x.tables.emily_product_gallery,null,2))},{path:"historicos-internos.json",blob:textBlob(JSON.stringify(r.x.internal_tables,null,2))},{path:"INSTALAR-GALERIA.sql",blob:textBlob(GALLERY_INSTALL)},{path:"RECUPERAR-GALERIAS.sql",blob:textBlob(restoreGallery(r.x))},{path:"RECUPERAR-HISTORIALES.sql",blob:textBlob(restoreHistories(r.x))},{path:"LEEME.txt",blob:textBlob("EMILY — RECUPERACIÓN PRIVADA\nNo subas este ZIP a GitHub ni lo compartas: incluye historiales privados. El SQL principal se descarga por separado. Primero restaura los registros en un proyecto nuevo. Reinstala la versión actual de los módulos, incluido el de galería con INSTALAR-GALERIA.sql; restaura assets/ en los archivos de la web, y sube la carpeta emily-product-media/ conservando rutas al bucket emily-product-media. Ejecuta RECUPERAR-GALERIAS.sql únicamente en el proyecto nuevo, después de subir todos los archivos. Los historiales internos se conservan en JSON y RECUPERAR-HISTORIALES.sql para recuperación técnica. Ejecuta ese SQL solamente después de instalar los módulos actuales en el proyecto nuevo, antes de habilitar el envío automático de correos. Revisa la cola antes de habilitar avisos. Conserva el original cifrado. Auth, credenciales, roles y configuración del alojamiento se restablecen por separado.\n")});
  return zip(entries);
 }
 return {inspect,create,open,details,recoveryZip,MAX_TOTAL};
})();
