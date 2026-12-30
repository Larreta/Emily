"use strict";
window.EMILY_SHIPPING=(()=>{
 const codes="AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
 let display;try{display=new Intl.DisplayNames(["es"],{type:"region"});}catch{}
 const names=Object.fromEntries(codes.map(code=>[code,display?.of(code)||code]));
 const entries=codes.map(code=>[code,names[code]]).sort((a,b)=>a[1].localeCompare(b[1],"es"));
 const name=code=>names[code]||"";
 function fill(select,selected="EC"){
  if(!select)return;
  select.replaceChildren(...entries.map(([code,label])=>{const option=document.createElement("option");option.value=code;option.textContent=label;return option;}));
  select.value=names[selected]?selected:"EC";
 }
 function destination(value){
  const parts=String(value||"").split(" · "),label=parts.at(-1);
  const country=parts.length>1?codes.find(c=>names[c]===label):null;
  return {country:country||"EC",city:country?parts.slice(0,-1).join(" · "):String(value||"")};
 }
 function normalizeOrder(data){
  const country=name(String(data.get("pais")||"EC"));
  const city=String(data.get("ciudad")||"").trim(),delivery=data.get("entrega");
  if(!country||!city)throw Error("Completa el país y la ciudad.");
  const cityLabel=city+" · "+country;
  if(cityLabel.length>100)throw Error("Acorta el nombre de la ciudad para guardar el destino.");
  data.set("ciudad",cityLabel);
  if(delivery==="Envío a domicilio"){
   const address=String(data.get("direccion")||"").trim(),region=String(data.get("provincia")||"").trim(),postal=String(data.get("postal")||"").trim();
   if(!address)throw Error("Completa la dirección de entrega.");
   const full=[address,region?region:"",postal?"CP "+postal:""].filter(Boolean).join(" · ");
   if(full.length>200)throw Error("Acorta la dirección o referencia de entrega.");
   data.set("direccion",full);
  }else data.set("direccion","");
  return data;
 }
 return Object.freeze({entries,name,fill,destination,normalizeOrder});
})();
