"use strict";
(()=>{
  const C=window.EMILY_CLOUD;
  if(!C?.configured||typeof C.galleryGet!=="function")return;
  const $=id=>document.getElementById(id);
  const skuOK=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(s);
  const errorText=e=>e?.message||"No se pudo completar la operación.";
  const create=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const btn=(label,cls,fn)=>{const b=create("button",cls,label);b.type="button";if(fn)b.addEventListener("click",fn);return b;};
  const photoSrc=p=>p?.imagen||(Number.isInteger(p?.imagenPos)?"assets/producto-"+String(p.imagenPos+1).padStart(2,"0")+".webp":"");
  const mediaURL=path=>{try{return C.galleryURL(path);}catch{return "";}};
  function safeItems(row,sku){
    if(!Array.isArray(row?.items))return [];
    return row.items.filter(x=>x&&["image","video"].includes(x.type)&&typeof x.path==="string"&&x.path.split("/")[0]===sku&&mediaURL(x.path)&&x.path.endsWith(x.type==="image"?".jpg":".mp4")).slice(0,10);
  }
  function image(src,alt,cls=""){
    const im=create("img",cls);im.src=src;im.alt=alt;im.decoding="async";return im;
  }
  function closeVideo(container){container.querySelectorAll("video").forEach(v=>{v.pause();v.removeAttribute("src");v.load();});}
  function zoomImage(src,alt){
    const z=create("dialog","emilyGalleryZoom");
    z.setAttribute("aria-label",alt);
    const x=btn("Cerrar fotografía ×","gallery-zoom-close",()=>z.close());
    const im=image(src,alt);
    z.append(x,im);
    z.addEventListener("close",()=>z.remove(),{once:true});
    document.body.append(z);
    try{z.showModal();}catch{z.remove();}
  }
  // PUBLIC: the photo already published is left in place until a valid gallery is loaded.
  // Only photo covers are requested in the listing. Video bytes are not requested until playback.
  function initPublic(){
    const list=$("products"),detail=$("productDetail"),dialog=$("productDialog");if(!list||!detail||!dialog)return;
    const covers=new Map(),started=new WeakSet(),asked=new Set();let coverReady=false;
    function applyCovers(root){
      if(!coverReady)return;
      root.querySelectorAll("button[data-product]").forEach(b=>{
        const src=covers.get(b.dataset.product);if(!src||b.dataset.galleryCover===src)return;
        const old=b.querySelector(".product-photo");if(!old)return;
        const im=image(src,old.getAttribute("alt")||old.getAttribute("aria-label")||b.getAttribute("aria-label")||"Producto","product-photo image-photo");
        im.loading="lazy";b.dataset.galleryCover=src;
        // A missing or damaged cover falls back to the initial catalog photograph.
        im.addEventListener("error",()=>{if(im.isConnected)im.replaceWith(old);},{once:true});
        old.replaceWith(im);
      });
    }
    async function loadCovers(){
      const ids=[...list.querySelectorAll("button[data-product]"),...detail.querySelectorAll("button[data-product]")].map(b=>b.dataset.product).filter(sku=>skuOK(sku)&&!asked.has(sku));
      const unique=[...new Set(ids)];if(!unique.length)return;unique.forEach(sku=>asked.add(sku));
      try{const rows=await C.galleryCovers(unique);for(const row of rows){if(skuOK(row.sku)&&typeof row.cover_path==="string"&&row.cover_path.split("/")[0]===row.sku&&row.cover_path.endsWith(".jpg")){const src=mediaURL(row.cover_path);if(src)covers.set(row.sku,src);}}
        coverReady=true;applyCovers(list);applyCovers(detail);
      }catch{unique.forEach(sku=>asked.delete(sku));/* Existing catalog and photos remain usable. */}
    }
    function makeGallery(layout,original,row,sku,name){
      let items=safeItems(row,sku).map(x=>({type:x.type,path:x.path,src:mediaURL(x.path)}));
      if(!items.length)return;
      const originalSrc=original.tagName==="IMG"?original.getAttribute("src"):"";
      if(originalSrc)items.unshift({type:"image",path:null,src:originalSrc});
      const cover=items.findIndex(x=>x.path===row.cover_path&&x.type==="image");
      let index=cover<0?0:cover;
      const wrap=create("section","emily-product-gallery");wrap.setAttribute("aria-label","Galería de "+name);
      const stage=create("div","gallery-stage");
      const stageControls=create("div","gallery-navigation");
      const count=create("span","gallery-count");
      count.setAttribute("aria-live","polite");
      const thumbs=create("div","gallery-thumbnails");thumbs.setAttribute("aria-label","Selecciona una fotografía o video");
      let startX=null,startY=null;
      const prev=btn("‹","gallery-nav-btn",()=>select(index-1));prev.setAttribute("aria-label","Anterior fotografía o video");
      const next=btn("›","gallery-nav-btn",()=>select(index+1));next.setAttribute("aria-label","Siguiente fotografía o video");
      stageControls.append(prev,count,next);
      const thumbButtons=items.map((item,i)=>{
        const b=btn("","gallery-thumb",()=>select(i));b.setAttribute("aria-label",(item.type==="video"?"Video ":"Fotografía ")+(i+1));
        if(item.type==="image"){const im=image(item.src,"","");im.loading="lazy";b.append(im);}else{b.append(create("span","gallery-video-mark","▶ Video"));}
        thumbs.append(b);return b;
      });
      function select(i){
        index=(i+items.length)%items.length;const entry=items[index];closeVideo(stage);stage.replaceChildren();
        if(entry.type==="video"){
          const video=create("video","gallery-video");
          video.controls=true;video.playsInline=true;video.setAttribute("playsinline","");
          video.preload="none";video.src=entry.src;video.setAttribute("aria-label","Video de "+name);
          video.addEventListener("error",()=>{if(video.isConnected)stage.replaceChildren(create("p","gallery-media-error","No se pudo reproducir este video. Elige otra fotografía o video."));},{once:true});
          stage.append(video);
        }else{
          const full=btn("","gallery-image-button",()=>zoomImage(entry.src,"Fotografía de "+name));
          full.setAttribute("aria-label","Ampliar fotografía de "+name);
          const im=image(entry.src,name,"gallery-main-image");
          im.addEventListener("error",()=>{if(im.isConnected){full.replaceChildren(create("p","gallery-media-error","Fotografía no disponible"));full.disabled=true;}},{once:true});
          const tag=create("span","gallery-zoom-label","Ampliar");
          full.append(im,tag);stage.append(full);
        }
        count.textContent=(index+1)+" de "+items.length;
        thumbButtons.forEach((b,n)=>{b.classList.toggle("selected",n===index);b.setAttribute("aria-pressed",String(n===index));});
        const selected=thumbButtons[index];if(selected.offsetLeft<thumbs.scrollLeft||selected.offsetLeft+selected.offsetWidth>thumbs.scrollLeft+thumbs.clientWidth)thumbs.scrollLeft=selected.offsetLeft-thumbs.offsetLeft;
      }
      stage.addEventListener("touchstart",ev=>{if(ev.target.closest("video"))return;const t=ev.changedTouches[0];startX=t.clientX;startY=t.clientY;},{passive:true});
      stage.addEventListener("touchend",ev=>{if(startX===null)return;const t=ev.changedTouches[0],dx=t.clientX-startX,dy=t.clientY-startY;startX=startY=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)select(index+(dx<0?1:-1));},{passive:true});
      stage.addEventListener("touchcancel",()=>{startX=startY=null;},{passive:true});
      wrap.append(stage,stageControls,thumbs);
      original.replaceWith(wrap);select(index);
    }
    function observeDetail(){
      applyCovers(detail);
      const layout=detail.querySelector(".detail-layout");if(!layout||started.has(layout))return;
      const original=layout.querySelector(":scope > .product-photo");
      const sku=layout.querySelector(".model-ref")?.textContent.replace(/^Referencia:\s*/,"").trim();
      const name=layout.querySelector("#detailName")?.textContent||"Producto";
      if(!original||!skuOK(sku))return;
      started.add(layout);
      C.galleryGet(sku).then(row=>{
        if(!layout.isConnected||!dialog.open||!row||row.product_name!==name||!original.isConnected)return;
        makeGallery(layout,original,row,sku,name);
      }).catch(()=>{/* no gallery never breaks product selection */});
    }
    new MutationObserver(()=>{applyCovers(list);loadCovers();}).observe(list,{childList:true,subtree:true});
    new MutationObserver(()=>{observeDetail();loadCovers();}).observe(detail,{childList:true,subtree:true});
    // A video must stop when the existing product dialog is closed or replaced.
    dialog.addEventListener("close",()=>closeVideo(detail));
    observeDetail();loadCovers();
  }

  // ADMIN: independent dialog, not a nested product form. A product must already be published.
  function initAdmin(){
    const main=$("adminMain"),list=$("catalog-list"),openButton=$("galleryOpen");if(!main||!list||!openButton)return;
    const isAdmin=()=>!main.hidden&&C.accessRole()==="admin";
    const dlg=create("dialog","admin-dialog emily-gallery-admin");dlg.id="galleryAdminDialog";dlg.setAttribute("aria-labelledby","galleryAdminHeading");
    dlg.innerHTML='<div class="dialog-head"><h2 id="galleryAdminHeading">Galería de productos</h2><button type="button" class="dialog-close" id="galleryClose" aria-label="Cerrar galería">×</button></div><div class="gallery-admin-body"><p class="gallery-help">Selecciona un producto publicado. Puedes guardar hasta 8 fotografías adicionales y 2 videos MP4 (10 MB por video). La foto del catálogo se conserva.</p><div class="gallery-product-search"><label>Buscar producto<input type="search" id="gallerySearch" placeholder="Nombre o referencia" autocomplete="off"></label><label>Producto<select id="gallerySelect"><option value="">Selecciona un producto</option></select></label></div><p id="galleryAdminStatus" class="status" role="status" aria-live="polite">Selecciona un producto.</p><div id="galleryControls" hidden><div id="galleryOriginal"></div><div class="gallery-upload-row"><label for="galleryFiles" class="secondary gallery-upload-label">Añadir fotos o videos</label><input type="file" multiple id="galleryFiles" accept="image/*,video/mp4,.mp4"><small>Imágenes comprimidas automáticamente. Videos MP4, preferiblemente H.264. No se publican hasta guardar.</small></div><div id="galleryAdminItems" class="gallery-admin-items"></div><div class="gallery-save-row"><button type="button" class="primary" id="gallerySave">Guardar galería</button><button type="button" class="secondary" id="galleryCancel">Cerrar</button></div></div></div>';
    document.body.append(dlg);
    const search=$("gallerySearch"),select=$("gallerySelect"),controls=$("galleryControls"),status=$("galleryAdminStatus"),save=$("gallerySave"),files=$("galleryFiles"),originalBox=$("galleryOriginal"),itemsBox=$("galleryAdminItems");
    let products=[],product=null,entries=[],originalRow=null,cover=null,busy=false,dirty=false,epoch=0,disposedURLs=new Set(),searchGeneration=0,searchTimer=null;
    const setStatus=(message,kind="")=>{status.textContent=message;status.className="status"+(kind?" "+kind:"");};
    const setBusy=(b)=>{busy=b;search.disabled=select.disabled=files.disabled=b;save.disabled=b||!product;for(const item of itemsBox.querySelectorAll("button"))item.disabled=b||item.dataset.unavailable==="true";for(const item of originalBox.querySelectorAll("button"))item.disabled=b||item.dataset.unavailable==="true";};
    function releaseObjectURLs(){for(const src of disposedURLs)URL.revokeObjectURL(src);disposedURLs.clear();}
    function resetEditor(){releaseObjectURLs();product=null;entries=[];originalRow=null;cover=null;dirty=false;controls.hidden=true;files.value="";itemsBox.replaceChildren();originalBox.replaceChildren();}
    function adminButtons(){
      openButton.hidden=!isAdmin();
      for(const row of list.querySelectorAll(".product-row[data-id]")){
        let b=row.querySelector(".gallery-row-open");const tools=row.querySelector(".product-tools");
        if(!tools||!skuOK(row.dataset.id))continue;
        if(!isAdmin()){if(b)b.remove();continue;}
        if(!b){b=btn("Fotos y videos","secondary gallery-row-open",()=>open(row.dataset.id));tools.append(b);}
      }
    }
    new MutationObserver(adminButtons).observe(list,{childList:true,subtree:true});
    new MutationObserver(()=>{adminButtons();if(!isAdmin()&&dlg.open&&!busy){dlg.close();}}).observe(main,{attributes:true,attributeFilter:["hidden"]});
    adminButtons();
    openButton.addEventListener("click",()=>open(""));
    const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
    function updateSelect(wanted=""){
      const q=norm(search.value.trim());
      const found=products;
      const result=found.slice(0,200);
      const current=products.find(p=>p.id===wanted);
      if(current&&!result.some(p=>p.id===current.id))result.unshift(current);
      select.replaceChildren(new Option("Selecciona un producto · escribe para buscar más",""));
      for(const p of result)select.append(new Option(p.nombre+" · "+p.id,p.id));
      select.value=wanted;
    }
    async function open(sku){
      if(!isAdmin()||busy||dlg.open)return;
      if(dirty&&!await canDiscard())return;
      resetEditor();products=[];search.value="";updateSelect();setStatus("Cargando productos publicados…");const serial=++epoch;
      try{dlg.showModal();}catch{setStatus("No se pudo abrir la galería.","error");return;}
      setBusy(true);
      try{
        const [page,exact]=await Promise.all([C.adminPage({limit:60}),sku?C.catalogItems([sku]):Promise.resolve([])]);if(!dlg.open||serial!==epoch||!isAdmin())return;
        products=[...exact,...page.items.filter(p=>!exact.some(x=>x.id===p.id))].filter(p=>skuOK(p.id));updateSelect(sku);
        setStatus(products.length?"Selecciona un producto.":"Publica un producto antes de añadir su galería.");
      }catch(e){setStatus(errorText(e),"error");}
      finally{setBusy(false);}
      if(sku&&products.some(p=>p.id===sku)&&dlg.open)await loadProduct(sku);
      else if(sku&&dlg.open)setStatus("Guarda y publica primero este producto. Después podrás añadir su galería.","error");
    }
    async function cleanUnpublished(){
      const paths=entries.filter(e=>e.file&&e.uploaded).map(e=>e.path);
      if(paths.length)try{await C.galleryDelete(paths);}catch{/* no referenced object can be deleted by this endpoint */}
    }
    async function canDiscard(){
      if(!dirty)return true;
      if(window.EMILY_MOBILE?.confirm)return await window.EMILY_MOBILE.confirm("Hay cambios de galería sin guardar. ¿Deseas descartarlos?");
      return window.confirm("Hay cambios de galería sin guardar. ¿Deseas descartarlos?");
    }
    async function requestClose(){
      if(busy)return;
      if(!await canDiscard())return;
      setBusy(true);
      try{await cleanUnpublished();dirty=false;dlg.close();}
      finally{setBusy(false);}
    }
    $("galleryClose").addEventListener("click",requestClose);$("galleryCancel").addEventListener("click",requestClose);
    dlg.addEventListener("cancel",ev=>{ev.preventDefault();requestClose();});
    dlg.addEventListener("close",()=>{epoch++;searchGeneration++;clearTimeout(searchTimer);resetEditor();setBusy(false);});
    search.addEventListener("input",()=>{
      const generation=++searchGeneration;clearTimeout(searchTimer);
      searchTimer=setTimeout(async()=>{
       if(!dlg.open||busy)return;
       try{
        const page=await C.adminPage({search:search.value.trim(),limit:60});
        if(generation!==searchGeneration||!dlg.open||busy)return;
        const keep=product||products.find(p=>p.id===select.value);
        products=[...(keep?[keep]:[]),...page.items.filter(p=>p.id!==keep?.id)].filter(p=>skuOK(p.id));
        updateSelect(keep?.id||"");
        if(!dirty&&!product)setStatus(page.next!==null?"Escribe más para reducir resultados.":"Selecciona un producto.");
       }catch(e){if(generation===searchGeneration)setStatus(errorText(e),"error");}
      },250);
    });
    select.addEventListener("change",async()=>{
      const sku=select.value,old=product?.id||"";
      if(dirty&&!await canDiscard()){select.value=old;return;}
      setBusy(true);try{await cleanUnpublished();}finally{setBusy(false);}
      if(sku)await loadProduct(sku);else{resetEditor();setStatus("Selecciona un producto.");}
    });
    async function loadProduct(sku){
      if(!isAdmin()||busy||!dlg.open)return;
      const selected=products.find(p=>p.id===sku);if(!selected)return;
      resetEditor();const serial=++epoch;setBusy(true);setStatus("Cargando multimedia de "+selected.nombre+"…");
      try{
        const row=await C.galleryGet(sku,true);if(serial!==epoch||!dlg.open||!isAdmin())return;
        originalRow=row;product=selected;entries=safeItems(row,sku).map(x=>({...x,src:mediaURL(x.path),file:null}));
        cover=entries.some(x=>x.path===row?.cover_path&&x.type==="image")?row.cover_path:null;
        controls.hidden=false;render();
        if(row&&row.product_name!==selected.nombre)setStatus("La referencia pertenecía a otro nombre de producto. Revisa los archivos; solo se asociarán al nombre actual si guardas la galería.","error");
        else setStatus("Galería de "+selected.nombre+" · "+entries.length+" archivos.");
      }catch(e){setStatus(errorText(e),"error");}
      finally{setBusy(false);}
    }
    function render(){
      if(!product)return;
      originalBox.replaceChildren();itemsBox.replaceChildren();
      const originalSrc=photoSrc(product);
      const original=create("div","gallery-admin-original");
      if(originalSrc)original.append(image(originalSrc,"Fotografía del catálogo","gallery-admin-thumb"));
      else original.append(create("span","gallery-admin-placeholder","Sin foto"));
      const labels=create("div","gallery-admin-item-copy");labels.append(create("strong","",originalSrc?"Fotografía actual del catálogo":"Fotografía del catálogo no configurada"));
      labels.append(create("small","",cover===null?"Portada actual":"La foto original se conserva"));
      const originalBtn=btn(cover===null?"Portada elegida":"Usar como portada","secondary",()=>{cover=null;dirty=true;render();});originalBtn.dataset.unavailable=String(cover===null||!originalSrc);originalBtn.disabled=cover===null||!originalSrc;
      original.append(labels,originalBtn);originalBox.append(original);
      entries.forEach((entry,i)=>{
        const row=create("article","gallery-admin-item");
        if(entry.type==="image")row.append(image(entry.src,"Fotografía adicional "+(i+1),"gallery-admin-thumb"));
        else row.append(create("span","gallery-admin-placeholder","▶ Video MP4"));
        const copy=create("div","gallery-admin-item-copy");
        copy.append(create("strong","",(entry.type==="image"?"Fotografía":"Video")+" "+(i+1)));
        copy.append(create("small","",entry.path===cover?"Portada elegida":entry.file?"Pendiente de guardar":"Publicado"));
        const actions=create("div","gallery-admin-item-actions");
        if(entry.type==="image"){
          const coverButton=btn(entry.path===cover?"Portada elegida":"Hacer portada","secondary",()=>{cover=entry.path;dirty=true;render();});coverButton.dataset.unavailable=String(entry.path===cover);coverButton.disabled=entry.path===cover;actions.append(coverButton);
        }else{
          const preview=btn("Ver video","secondary",()=>{
            const p=create("dialog","emilyGalleryZoom");
            const close=btn("Cerrar video ×","gallery-zoom-close",()=>p.close());
            const v=create("video","gallery-video");v.controls=true;v.playsInline=true;v.preload="none";v.src=entry.src;
            p.append(close,v);p.addEventListener("close",()=>{closeVideo(p);p.remove();},{once:true});document.body.append(p);
            try{p.showModal();}catch{p.remove();}
          });actions.append(preview);
        }
        const up=btn("↑","secondary",()=>{[entries[i-1],entries[i]]=[entries[i],entries[i-1]];dirty=true;render();});up.disabled=i===0;up.dataset.unavailable=String(i===0);up.setAttribute("aria-label","Subir archivo "+(i+1));
        const down=btn("↓","secondary",()=>{[entries[i+1],entries[i]]=[entries[i],entries[i+1]];dirty=true;render();});down.disabled=i===entries.length-1;down.dataset.unavailable=String(i===entries.length-1);down.setAttribute("aria-label","Bajar archivo "+(i+1));
        const remove=btn("Quitar","secondary gallery-remove",async()=>{
          if(busy)return;
          if(entry.file&&entry.uploaded){setBusy(true);try{await C.galleryDelete([entry.path]);}catch(e){setStatus(errorText(e),"error");return;}finally{setBusy(false);}}
          if(entry.file&&entry.src){URL.revokeObjectURL(entry.src);disposedURLs.delete(entry.src);}
          entries.splice(i,1);if(cover===entry.path)cover=originalSrc?null:entries.find(x=>x.type==="image")?.path||null;
          dirty=true;render();setStatus("Archivo retirado del borrador. Guarda la galería para publicar el cambio.");
        });
        actions.append(up,down,remove);
        row.append(copy,actions);itemsBox.append(row);
      });
      if(!entries.length)itemsBox.append(create("p","gallery-empty","Todavía no hay archivos adicionales."));
      save.disabled=busy||!product;
    }
    async function compress(file){
      const src=URL.createObjectURL(file);
      try{
        const im=await new Promise((resolve,reject)=>{const x=new Image();x.onload=()=>resolve(x);x.onerror=()=>reject(Error("No se pudo abrir "+file.name+". En iPhone, exporta la imagen como JPG si es HEIC."));x.src=src;});
        const max=1600,scale=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("No se pudo comprimir la fotografía.");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
        for(const quality of [.84,.70,.55,.38]){
          const jpg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(jpg&&jpg.size<=750000)return jpg;
        }
        throw Error("La fotografía es demasiado grande después de comprimirla. Elige una imagen más pequeña.");
      }finally{URL.revokeObjectURL(src);}
    }
    files.addEventListener("change",async()=>{
      if(!isAdmin()||!product||busy){files.value="";return;}const chosen=[...files.files];files.value="";if(!chosen.length)return;
      setBusy(true);const failures=[];let added=0;
      try{
        for(const file of chosen){
          const isVideo=file.type==="video/mp4"||/\.mp4$/i.test(file.name);
          const type=isVideo?"video":"image";
          try{
            if(isVideo?entries.filter(x=>x.type==="video").length>=2:entries.filter(x=>x.type==="image").length>=8)throw Error("Máximo 8 fotos y 2 videos.");
            if(!isVideo&&!file.type.startsWith("image/")&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))throw Error("Usa una fotografía o un video MP4.");
            if(isVideo&&(file.size<1||file.size>10485760))throw Error("Video MP4 máximo 10 MB.");
            if(!isVideo&&file.size>25000000)throw Error("Fotografía demasiado grande (máximo 25 MB antes de comprimir).");
            const blob=isVideo?new Blob([file],{type:"video/mp4"}):await compress(file);
            const path=product.id+"/"+crypto.randomUUID()+(isVideo?".mp4":".jpg");
            const src=URL.createObjectURL(blob);disposedURLs.add(src);entries.push({type,path,src,file:blob,uploaded:false});added++;
            if(!photoSrc(product)&&cover===null&&type==="image")cover=path;
          }catch(e){failures.push(file.name+": "+errorText(e));}
        }
        if(added){dirty=true;render();}
        setStatus((added?added+" archivo(s) añadidos al borrador. ":"")+(failures.length?failures.join(" · "):"Guarda la galería para publicarlos."),failures.length?"error":"");
      }finally{setBusy(false);}
    });
    save.addEventListener("click",async()=>{
      if(!product||busy||!isAdmin())return;
      if(originalRow&&originalRow.product_name!==product.nombre){
        const allowed=window.EMILY_MOBILE?.confirm?await window.EMILY_MOBILE.confirm("¿Asociar esta galería al producto actual "+product.nombre+"?"):window.confirm("¿Asociar esta galería al producto actual?");
        if(!allowed)return;
      }
      setBusy(true);
      try{
        const upload=entries.filter(e=>e.file&&!e.uploaded);
        for(let i=0;i<upload.length;i++){const entry=upload[i];setStatus("Subiendo archivo "+(i+1)+" de "+upload.length+"…");await C.galleryUpload(entry.path,entry.file);entry.uploaded=true;}
        const payload={p_sku:product.id,p_product_name:product.nombre,p_version:originalRow?.version||0,p_items:entries.map(({path,type})=>({path,type})),p_cover:cover};
        setStatus("Publicando galería…");
        const next=await C.gallerySave(payload);
        if(!next||next.sku!==product.id||next.version<=payload.p_version)throw Error("No se pudo verificar el guardado. Reabre la galería antes de reintentar.");
        const paths=new Set(entries.map(e=>e.path));const removed=safeItems(originalRow,product.id).map(e=>e.path).filter(p=>!paths.has(p));
        originalRow=next;releaseObjectURLs();entries=safeItems(next,product.id).map(e=>({...e,src:mediaURL(e.path),file:null}));cover=next.cover_path;dirty=false;render();
        let warning="";
        try{await C.galleryDelete(removed);}catch{warning=" Los archivos retirados ya no aparecen; falta liberar su almacenamiento.";}
        setStatus("Galería guardada y publicada correctamente. Los clientes la verán al volver a abrir el producto o recargar."+warning,"success");
      }catch(e){setStatus(errorText(e)+" Los cambios del borrador se conservan.","error");}
      finally{setBusy(false);}
    });
  }

  if($("adminMain"))initAdmin();else initPublic();
})();
