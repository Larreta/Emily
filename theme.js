"use strict";
// Apariencia independiente del inventario. Solo se admiten colores hexadecimales.
window.EMILY_THEME=(()=>{
  const palettes={
    "Vino y champagne":{primary:"#761D47",header:"#42152E",hero:"#651937",accent:"#E9C995",background:"#FFF9F6",surface:"#FFFFFF",text:"#30232A"},
    "Azul noche y oro":{primary:"#174778",header:"#11243C",hero:"#193A5A",accent:"#EBCB8D",background:"#F6F8FC",surface:"#FFFFFF",text:"#202E42"},
    "Esmeralda elegante":{primary:"#18664F",header:"#123E35",hero:"#155644",accent:"#EBD3A6",background:"#F5FAF7",surface:"#FFFFFF",text:"#233831"},
    "Rosa sofisticado":{primary:"#9F3962",header:"#652548",hero:"#8C315A",accent:"#F3C9CF",background:"#FFF7FA",surface:"#FFFFFF",text:"#382731"},
    "Negro y oro":{primary:"#5A4327",header:"#181719",hero:"#242124",accent:"#EDCA83",background:"#FAF7EF",surface:"#FFFFFF",text:"#302B24"},
    "Azul petróleo y cobre":{primary:"#176B73",header:"#123D45",hero:"#20545D",accent:"#E9AD83",background:"#F4F9F8",surface:"#FFFFFF",text:"#243B40"},
    "Verde salvia y arena":{primary:"#57715C",header:"#344D40",hero:"#496954",accent:"#E7D6B7",background:"#F5F7F1",surface:"#FFFFFF",text:"#2F3C34"},
    "Terracota y crema":{primary:"#A34D35",header:"#633226",hero:"#8E452F",accent:"#F2CDA8",background:"#FCF5EF",surface:"#FFFDF9",text:"#433028"},
    "Grafito y platino":{primary:"#424E5A",header:"#222A33",hero:"#323B46",accent:"#D3DEEA",background:"#F4F6F8",surface:"#FFFFFF",text:"#26313D"},
    "Lavanda y plata":{primary:"#7061A2",header:"#40365E",hero:"#584A86",accent:"#DDD9F2",background:"#F8F6FC",surface:"#FFFFFF",text:"#342C48"},
    "Azul real y perla":{primary:"#2654A8",header:"#1D345D",hero:"#244785",accent:"#F2E8D0",background:"#F5F7FC",surface:"#FFFFFF",text:"#25344D"},
    "Nude y cacao":{primary:"#966455",header:"#5B3B34",hero:"#7F5145",accent:"#F0D8C8",background:"#FBF6F1",surface:"#FFFCFA",text:"#3C2925"},
    "Carbón y turquesa":{primary:"#147D78",header:"#203332",hero:"#284B48",accent:"#8DE0D6",background:"#F3F9F8",surface:"#FFFFFF",text:"#213735"},
    "Ciruela y cobre rosado":{primary:"#7E4173",header:"#492742",hero:"#673A60",accent:"#E9BFAB",background:"#FBF5F9",surface:"#FFFFFF",text:"#3E2B3D"},
    "Nogal y marfil":{primary:"#745339",header:"#46362B",hero:"#634B39",accent:"#E5CFAD",background:"#F8F5EE",surface:"#FFFDF8",text:"#3C3127"},
    "Coral y marfil":{primary:"#B24F47",header:"#6D3337",hero:"#9A4848",accent:"#F8D6BF",background:"#FFF7F2",surface:"#FFFFFF",text:"#452E30"},
    "Oliva y champán":{primary:"#68713C",header:"#3D482C",hero:"#505D37",accent:"#E8D5AB",background:"#F7F8F0",surface:"#FFFFFF",text:"#363C2C"}
  };
  // Colecciones de boutique: fondos claros para destacar la fotografía,
  // cabeceras profundas y acentos metálicos o minerales.
  const originalNames=Object.keys(palettes);
  const collections={
    "Neutros luminosos":{
      "Marfil y champán suave":{primary:"#80603C",header:"#E9DCC3",hero:"#F2E7D4",accent:"#D9BD88",background:"#FCFAF5",surface:"#FFFFFF",text:"#493A2B"},
      "Lino y avena":{primary:"#74644E",header:"#E5DCCB",hero:"#EEE7D9",accent:"#D3BA98",background:"#FBF9F4",surface:"#FFFEFB",text:"#40382D"},
      "Beige perla y taupe":{primary:"#806C62",header:"#E4D8D0",hero:"#F0E6DF",accent:"#D5C0B3",background:"#FBF8F5",surface:"#FFFFFF",text:"#463A35"},
      "Arena y blanco cálido":{primary:"#86643D",header:"#EEDBC0",hero:"#F8EDDB",accent:"#DCC49D",background:"#FFFCF6",surface:"#FFFFFF",text:"#483827"},
      "Porcelana y gris paloma":{primary:"#61676B",header:"#DBDFE0",hero:"#EDF0F0",accent:"#C8D0D0",background:"#F8FAFA",surface:"#FFFFFF",text:"#323B40"},
      "Mantequilla y miel":{primary:"#82652E",header:"#F3E1A8",hero:"#FFF2C9",accent:"#E7C97C",background:"#FFFCF1",surface:"#FFFFFF",text:"#483B24"},
      "Crema y rosa arena":{primary:"#8C6459",header:"#EBD3C9",hero:"#F7E8DE",accent:"#E0B8A9",background:"#FFF9F5",surface:"#FFFFFF",text:"#473632"},
      "Almendra y café con leche":{primary:"#795B47",header:"#E7CDB7",hero:"#F4E3D4",accent:"#D6B497",background:"#FBF7F2",surface:"#FFFEFC",text:"#44352C"}
    },
    "Pasteles de boutique":{
      "Rosa cuarzo y marfil":{primary:"#95647A",header:"#EACDDB",hero:"#F7E3EA",accent:"#E0B2C9",background:"#FFF8FA",surface:"#FFFFFF",text:"#493341"},
      "Rosa té y champán":{primary:"#986B66",header:"#F1D2CF",hero:"#FBE5E1",accent:"#E8D2AE",background:"#FFF9F6",surface:"#FFFFFF",text:"#4A3634"},
      "Melocotón y crema":{primary:"#9C5E43",header:"#F5D5BF",hero:"#FCE8D6",accent:"#EDBC9D",background:"#FFF9F2",surface:"#FFFFFF",text:"#4B342A"},
      "Malva y perla":{primary:"#866782",header:"#E7D5E4",hero:"#F3E8F1",accent:"#D7C1D6",background:"#FCF8FC",surface:"#FFFFFF",text:"#433547"},
      "Lavanda y niebla":{primary:"#756598",header:"#DBD2F0",hero:"#EEE9FA",accent:"#C9BDE7",background:"#FAF8FF",surface:"#FFFFFF",text:"#3D3451"},
      "Azul bebé y blanco perla":{primary:"#557C9D",header:"#CDE2F1",hero:"#E4F1FA",accent:"#B9D5E9",background:"#F7FBFF",surface:"#FFFFFF",text:"#314559"},
      "Menta y crema":{primary:"#4F7F6C",header:"#CDE8DB",hero:"#E4F4EA",accent:"#B8DCC5",background:"#F7FCF9",surface:"#FFFFFF",text:"#30463D"},
      "Pistacho y vainilla":{primary:"#6D7B45",header:"#DDE8C3",hero:"#F0F4DA",accent:"#E7D9A7",background:"#FCFDF4",surface:"#FFFFFF",text:"#3B4430"}
    },
    "Minerales suaves":{
      "Celeste humo y plata":{primary:"#607B91",header:"#D1DEE8",hero:"#E8EFF5",accent:"#BCCAD7",background:"#F7FAFC",surface:"#FFFFFF",text:"#364651"},
      "Aguamarina y nácar":{primary:"#478188",header:"#CEE8E7",hero:"#E5F4F2",accent:"#B4D9D8",background:"#F5FBFA",surface:"#FFFFFF",text:"#31494B"},
      "Salvia clara y arena":{primary:"#64795A",header:"#DDE5D5",hero:"#EEF2E7",accent:"#D9C9A8",background:"#FAFBF6",surface:"#FFFFFF",text:"#384336"},
      "Eucalipto suave y porcelana":{primary:"#59766F",header:"#D1E1DA",hero:"#E7F1EC",accent:"#B9CFC4",background:"#F8FBF9",surface:"#FFFFFF",text:"#35443F"},
      "Verde agua y lila":{primary:"#587D78",header:"#CDE6E0",hero:"#E4F2EC",accent:"#DCCBE9",background:"#F8FCFA",surface:"#FFFFFF",text:"#354541"},
      "Gris perla y azul nube":{primary:"#64768B",header:"#DCE2EA",hero:"#EDF2F8",accent:"#CAD7E5",background:"#F8FAFD",surface:"#FFFFFF",text:"#394455"},
      "Coral suave y lino":{primary:"#A06456",header:"#EFD1C3",hero:"#FAE9E0",accent:"#E6B7A5",background:"#FFF9F5",surface:"#FFFFFF",text:"#473731"},
      "Limón suave y marfil":{primary:"#788045",header:"#E6EBC4",hero:"#F6F7DE",accent:"#D8DEA3",background:"#FDFDF5",surface:"#FFFFFF",text:"#41452F"}
    },
    "Alta costura":{
      "Ónix editorial y marfil":{primary:"#272523",header:"#171615",hero:"#2E2B29",accent:"#E8DCC5",background:"#F8F6F0",surface:"#FFFFFF",text:"#292724"},
      "Champán y espresso":{primary:"#6D4A35",header:"#34251E",hero:"#51392C",accent:"#F0DAB4",background:"#FBF7EF",surface:"#FFFDF9",text:"#342B25"},
      "Marfil y bronce":{primary:"#8A6239",header:"#514032",hero:"#6A513B",accent:"#E9CD9E",background:"#F7F3EB",surface:"#FFFEFA",text:"#3C3229"},
      "Rosa empolvado y oro":{primary:"#81534F",header:"#4B302F",hero:"#694542",accent:"#E9C4AB",background:"#FCF5F1",surface:"#FFFCFA",text:"#392C2B"},
      "Merlot y oro viejo":{primary:"#5E263B",header:"#351A27",hero:"#4E2334",accent:"#C9A66E",background:"#FAF6F2",surface:"#FFFCFA",text:"#39292E"},
      "Coñac y lino":{primary:"#854B2B",header:"#4E2D20",hero:"#70432D",accent:"#E7C7A4",background:"#FAF5EB",surface:"#FFFDF7",text:"#392B24"}
    },
    "Piedras preciosas":{
      "Zafiro y platino":{primary:"#253F6D",header:"#111E37",hero:"#1B3156",accent:"#CEDBE6",background:"#F3F6FA",surface:"#FFFFFF",text:"#202B3E"},
      "Malaquita y oro":{primary:"#185443",header:"#0D332A",hero:"#174537",accent:"#D4B77E",background:"#F3F7F1",surface:"#FEFFFB",text:"#263B31"},
      "Amatista y perla":{primary:"#634B79",header:"#372A47",hero:"#4D3B62",accent:"#E7DDE9",background:"#F8F5FA",surface:"#FFFFFF",text:"#342B40"},
      "Rubí y porcelana":{primary:"#903347",header:"#4E1E2C",hero:"#742A3D",accent:"#F1DCCD",background:"#FCF5F4",surface:"#FFFFFF",text:"#3B2A31"},
      "Jade imperial y champán":{primary:"#426D58",header:"#244233",hero:"#365746",accent:"#ECDDBA",background:"#F4F8F3",surface:"#FDFFFC",text:"#273A30"},
      "Granate y cobre":{primary:"#74382F",header:"#49231F",hero:"#61332C",accent:"#D9A17F",background:"#FAF3EE",surface:"#FFFCF9",text:"#3E2F2A"}
    },
    "Minimalismo contemporáneo":{
      "Índigo y porcelana":{primary:"#45466F",header:"#282B47",hero:"#373B5F",accent:"#E2DEEE",background:"#F6F6FB",surface:"#FFFFFF",text:"#2C3043"},
      "Pizarra y hielo":{primary:"#3E626D",header:"#213A43",hero:"#304D58",accent:"#D3E5EB",background:"#F2F7F9",surface:"#FFFFFF",text:"#273940"},
      "Azul fiordo y nácar":{primary:"#496A83",header:"#293F54",hero:"#3A5068",accent:"#ECE4D7",background:"#F4F6F8",surface:"#FEFEFF",text:"#283644"},
      "Cobalto y acero":{primary:"#244C91",header:"#1A2B50",hero:"#2D4170",accent:"#C9D9EE",background:"#F3F6FD",surface:"#FFFFFF",text:"#233550"},
      "Titanio y ámbar":{primary:"#505451",header:"#2B302F",hero:"#3C403D",accent:"#DDBA7C",background:"#F5F5F0",surface:"#FDFDFB",text:"#2E3431"},
      "Petróleo y perla":{primary:"#245B67",header:"#15363D",hero:"#214651",accent:"#E1E6DF",background:"#F2F7F7",surface:"#FFFFFF",text:"#26383C"}
    },
    "Naturaleza premium":{
      "Bosque y latón":{primary:"#3C553C",header:"#213524",hero:"#30442E",accent:"#D5BC82",background:"#F5F6EE",surface:"#FEFFF9",text:"#303B2E"},
      "Eucalipto y lino":{primary:"#58736C",header:"#344D47",hero:"#48635B",accent:"#E1D8C3",background:"#F4F7F4",surface:"#FDFFFC",text:"#30413A"},
      "Musgo y travertino":{primary:"#616637",header:"#383E27",hero:"#4D5332",accent:"#DECBA9",background:"#F6F5EB",surface:"#FFFDF7",text:"#373B29"},
      "Arcilla y nácar":{primary:"#945F4A",header:"#563C32",hero:"#7C5141",accent:"#EED8C7",background:"#FBF4EE",surface:"#FFFCF8",text:"#432E29"},
      "Arena mediterránea y oliva":{primary:"#746649",header:"#463E2D",hero:"#5D563F",accent:"#E8D9AF",background:"#FAF8EE",surface:"#FFFDF9",text:"#3C3529"}
    }
  };
  for(const group of Object.values(collections))Object.assign(palettes,group);
  const groups=[...Object.entries(collections).map(([name,group])=>[name,Object.keys(group)]),["Clásicas de Emily",originalNames]];
  const labels={primary:"Botones y enlaces",header:"Cabecera y pie de página",hero:"Portada principal",accent:"Detalles y acentos",background:"Fondo general",surface:"Tarjetas y formularios",text:"Texto general"};
  const keys=Object.keys(labels),defaults=palettes["Vino y champagne"];
  const $=id=>document.getElementById(id);
  const validColor=x=>typeof x==="string"&&/^#[0-9a-f]{6}$/i.test(x);
  function normalize(data){return Object.fromEntries(keys.map(key=>[key,validColor(data?.[key])?data[key].toUpperCase():defaults[key]]));}
  const channels=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
  const luminance=x=>channels(x).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);
  const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
  const readable=(prefer,bg)=>contrast(prefer,bg)>=4.5?prefer:contrast("#000000",bg)>=contrast("#FFFFFF",bg)?"#000000":"#FFFFFF";
  const mix=(a,b,t)=>"#"+channels(a).map((v,i)=>Math.round(v*(1-t)+channels(b)[i]*t).toString(16).padStart(2,"0")).join("").toUpperCase();
  function muted(text,bg){for(let t=.35;t>=0;t-=.05){const c=mix(text,bg,t);if(contrast(c,bg)>=4.5)return c;}return text;}
  function controlBorder(text,bg){for(let t=.45;t<=1;t+=.05){const c=mix(bg,text,t);if(contrast(c,bg)>=3)return c;}return text;}
  function tokens(data){
    const t=normalize(data),bgText=readable(t.text,t.background),cardText=readable(t.text,t.surface),tint=mix(t.surface,t.primary,.08),tintText=readable(t.text,tint);
    const pale=luminance(t.header)>.45&&luminance(t.hero)>.45;
    const onColor=bg=>readable(pale&&contrast("#FFFFFF",bg)<4.5?t.text:"#FFFFFF",bg);
    const accentOn=bg=>readable(pale&&contrast(t.accent,bg)<4.5?t.text:t.accent,bg);
    return {...t,"on-primary":onColor(t.primary),"on-header":onColor(t.header),"on-hero":onColor(t.hero),"on-accent":readable(t.text,t.accent),
      "on-bg":bgText,"on-surface":cardText,"muted":muted(bgText,t.background),"muted-surface":muted(cardText,t.surface),
      "brand-bg":readable(t.primary,t.background),"brand-surface":readable(t.primary,t.surface),"accent-header":accentOn(t.header),"accent-hero":accentOn(t.hero),
      "border":mix(t.surface,cardText,.18),"control-border":controlBorder(cardText,t.surface),"tint":tint,"on-tint":tintText,"brand-tint":readable(t.primary,tint),"muted-tint":muted(tintText,tint),"warning-surface":readable("#925614",t.surface),"danger-surface":readable("#A52F2F",t.surface),"hover":mix(t.primary,readable("#FFFFFF",t.primary),.12)};
  }
  function apply(data,target=document.documentElement){
    const vars=tokens(data);
    for(const [key,value] of Object.entries(vars))target.style.setProperty("--theme-"+key,value);
    if(target===document.documentElement){
      const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=vars.header;
    }
    return normalize(data);
  }
  // Cache únicamente de una paleta confirmada por el servidor; nunca de una vista previa.
  const cloud=window.EMILY_CLOUD;
  const online=Boolean(cloud?.configured&&typeof cloud.readTheme==="function");
  const cacheKey="emily-theme-publicada-v2:"+String(window.TIENDA?.supabase?.url||"local");
  function readCache(){
    try {
      const record=JSON.parse(localStorage.getItem(cacheKey)||"null");
      if(record&&Number.isSafeInteger(record.version)&&record.version>=0&&keys.every(k=>validColor(record.theme?.[k])))return {theme:normalize(record.theme),version:record.version};
    } catch {}
    return null;
  }
  function remember(){
    try{localStorage.setItem(cacheKey,JSON.stringify({theme:saved,version}));}catch{}
  }
  const cached=readCache();
  let saved=cached?.theme||normalize(online?palettes["Grafito y platino"]:null),version=cached?.version??0,available=false,loadPromise=null,loading=false;
  function finishBoot(){window.EMILY_THEME_BOOT?.finish();document.documentElement.classList?.remove("theme-loading");}
  async function readWithDeadline(){
    let timer;
    try{return await Promise.race([cloud.readTheme(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Tiempo de espera de apariencia agotado.")),5000);})]);}
    finally{clearTimeout(timer);}
  }
  function load(retry=false){
    if(loadPromise&&(loading||!retry||available||!online))return loadPromise;
    loading=true;
    loadPromise=(async()=>{
      if(online){
        try{const data=await readWithDeadline();version=data.version;saved=normalize(data.data);available=true;remember();}
        catch{available=false;}
      }
      // La página se revela solo después de aplicar todos los colores. Una respuesta
      // tardía no puede cambiar el tema una vez vencido el plazo.
      apply(saved);finishBoot();loading=false;
      return {theme:{...saved},version,available};
    })();
    return loadPromise;
  }
  load();
  const openButton=$("appearanceOpen"),dialog=$("appearanceDialog");
  if(openButton&&dialog){
    let draft={...saved},busy=false;
    const controls=$("themeColors"),select=$("themePreset"),form=$("themeForm"),saveButton=$("themeSave");
    select.innerHTML='<option value="">Personalizada</option>'+groups.map(([group,names])=>'<optgroup label="'+group+'">'+names.map(n=>'<option>'+n+'</option>').join("")+'</optgroup>').join("");
    const gallery=$("themePaletteGrid");
    if(gallery){
      gallery.innerHTML=groups.map(([group,names])=>'<h3 class="palette-group-title">'+group+'</h3>'+names.map(name=>{const p=palettes[name];return '<button type="button" class="palette-tile" data-palette="'+name+'" aria-pressed="false"><span class="palette-stripes">'+[p.header,p.primary,p.accent,p.background].map(c=>'<span style="background:'+c+'"></span>').join("")+'</span><span class="palette-title">'+name+'</span></button>';}).join("")).join("");
      gallery.addEventListener("click",e=>{const name=e.target.closest?.("button[data-palette]")?.dataset.palette;if(!busy&&palettes[name]){draft=normalize(palettes[name]);render();}});
    }
    controls.innerHTML=keys.map(k=>'<label class="theme-color"><span>'+labels[k]+'</span><span class="theme-color-value"><input type="color" id="theme-'+k+'" aria-label="'+labels[k]+'"><output id="hex-'+k+'"></output></span></label>').join("");
    const status=(msg,kind="")=>{$("themeStatus").textContent=msg;$("themeStatus").className="status "+kind;};
    function match(){return Object.keys(palettes).find(n=>keys.every(k=>draft[k]===palettes[n][k]))||"";}
    function render(){
      select.value=match();
      if(gallery)for(const tile of gallery.querySelectorAll("button[data-palette]"))tile.setAttribute("aria-pressed",String(tile.dataset.palette===select.value));
      for(const k of keys){const input=$("theme-"+k);if(input.value.toUpperCase()!==draft[k])input.value=draft[k];$("hex-"+k).textContent=draft[k];}
      apply(draft);
      apply(draft,$("themePreview"));
      saveButton.disabled=busy||!available;
    }
    function setBusy(on){
      busy=on;saveButton.disabled=on||!available;
      for(const el of form.querySelectorAll("input,select,button"))el.disabled=on;
      saveButton.disabled=on||!available;$("closeAppearance").disabled=on;
    }
    openButton.addEventListener("click",async()=>{
      openButton.disabled=true;
      try{await load(!available);draft={...saved};render();status(available?"Personaliza la tienda y publica cuando estés conforme.":"No se pudo conectar con la apariencia online. Puedes ver una vista previa; vuelve a abrir este panel cuando recuperes la conexión.","");
        if(!dialog.open)dialog.showModal();
      }finally{openButton.disabled=false;}
    });
    select.addEventListener("change",()=>{if(palettes[select.value]){draft=normalize(palettes[select.value]);render();}});
    for(const key of keys)$("theme-"+key).addEventListener("input",e=>{if(validColor(e.target.value)){draft={...draft,[key]:e.target.value.toUpperCase()};render();}});
    $("themeReset").addEventListener("click",()=>{draft=normalize(null);render();status("Paleta original restaurada en la vista previa.");});
    function close(){if(!busy){apply(saved);dialog.close();}}
    $("closeAppearance").addEventListener("click",close);$("themeCancel").addEventListener("click",close);
    dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();else apply(saved);});
    dialog.addEventListener("close",()=>apply(saved));
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(busy||!available)return;
      setBusy(true);status("Publicando la apariencia…");
      try{
        const next=await cloud.saveTheme({data:normalize(draft),version});
        version=next;saved=normalize(draft);remember();apply(saved);
        status("Apariencia publicada. Los clientes la verán al volver a cargar la tienda.","success");
      }catch(err){status("No se guardaron los cambios: "+err.message,"error");}
      finally{setBusy(false);}
    });
  }
  return {palettes,normalize,tokens,apply,load,contrast};
})();
