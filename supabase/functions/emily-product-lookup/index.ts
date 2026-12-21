// Emily: consulta de referencia comercial. No escribe en tablas ni cambia existencias.
// Mantener Verify JWT activado. Se verifica además la cuenta y su rol de administrador.
// Define EMILY_ALLOWED_ORIGIN with the exact HTTPS origin of the final site, no path.
const allowedOrigin = Deno.env.get("EMILY_ALLOWED_ORIGIN")?.trim() || "";
const originHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: {...originHeaders, "Content-Type": "application/json; charset=utf-8"},
});
function gtin(v: unknown): string | null {
  if(typeof v !== "string" || !/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v)) return null;
  let n=0;for(let i=v.length-2,j=0;i>=0;i--,j++)n+=Number(v[i])*(j%2===0?3:1);
  return (10-n%10)%10===Number(v.at(-1))?v:null;
}
function restricted(v:string) {
  const n=v.length===12?"0"+v:v.length===14&&v[0]==="0"?v.slice(1):v;
  return n.length===13&&/^(?:02|2[0-9])/.test(n);
}
const canonical=(v:unknown)=>gtin(v)?.padStart(14,"0");
const string=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
function https(v:unknown) {
  try{if(typeof v!=="string")return "";const url=new URL(v);return url.protocol==="https:"&&!url.username&&!url.password&&v.length<=1000?url.href:"";}catch{return "";}
}
// Basic conservative classification, without inventing a category for an unknown item.
function classify(input:string) {
 const s=input.toLowerCase();
 if(/watch|smartwatch|earbud|headphone|electronics|electronic|computer|phone|tablet|audio|cable|television|speaker|aud[ií]fono|electr[oó]nica|reloj inteligente/.test(s))return "Electrónica";
 if(/jewelry|jewellery|necklace|bracelet|earring|ring\b|joyas|bisuter|pulsera|collar|cadena/.test(s))return "Bisutería y accesorios";
 if(/shoe|sneaker|footwear|boots|sandals|calzado|zapato/.test(s))return "Calzado";
 if(/clothing|apparel|t-shirt|shirt|camiseta|camisa|dress|pants|jeans|ropa/.test(s))return "Ropa";
 if(/cosmetic|beauty|perfume|makeup|belleza|cosm[eé]tic/.test(s))return "Belleza";
 if(/toy|game|juguete/.test(s))return "Juguetes";
 if(/food|snack|grocery|beverage|comida|alimento/.test(s))return "Alimentos";
 if(/furniture|home|kitchen|hogar|mueble/.test(s))return "Hogar";
 return "";
}
Deno.serve(async(req:Request)=>{
 if(!/^https:\/\/[^\s/]+$/.test(allowedOrigin))return reply({error:"Configura EMILY_ALLOWED_ORIGIN"},503);
 const origin=req.headers.get("origin");
 if(origin&&origin!==allowedOrigin)return reply({error:"Origen no permitido"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:originHeaders});
 if(req.method!=="POST")return reply({error:"Método no permitido"},405);
 const auth=req.headers.get("authorization")||"",apikey=req.headers.get("apikey")||"";
 const base=Deno.env.get("SUPABASE_URL")?.replace(/\/$/,"");
 if(!base||!/^Bearer [A-Za-z0-9_.-]+$/.test(auth)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(apikey))return reply({error:"Sesión requerida"},401);
 try{
  const headers={Authorization:auth,apikey,Accept:"application/json"};
  const userRes=await fetch(base+"/auth/v1/user",{headers,signal:AbortSignal.timeout(5000)});
  if(!userRes.ok)return reply({error:"Sesión inválida"},401);
  const user=await userRes.json();
  if(typeof user.id!=="string"||!/^[0-9a-f-]{36}$/i.test(user.id))return reply({error:"Sesión inválida"},401);
  const roleRes=await fetch(base+"/rest/v1/emily_admins?select=user_id&user_id=eq."+encodeURIComponent(user.id)+"&limit=1",{headers,signal:AbortSignal.timeout(5000)});
  if(!roleRes.ok)return reply({error:"No autorizado"},403);
  const roles=await roleRes.json();
  if(!Array.isArray(roles)||!roles.some(x=>x.user_id===user.id))return reply({error:"No autorizado"},403);
  const raw=await req.text();if(raw.length>1024)return reply({error:"Solicitud demasiado larga"},400);
  let body;try{body=JSON.parse(raw);}catch{return reply({error:"JSON inválido"},400);}
  const codigo=gtin(body?.codigo);
  if(!codigo||restricted(codigo))return reply({status:"unsupported"});
  // Free Explorer plan for evaluation. Optional authorized paid plan credentials stay server-side.
  const secret=Deno.env.get("UPCITEMDB_USER_KEY");
  const path=secret?"/prod/v1/lookup":"/prod/trial/lookup";
  const vendorHeaders:Record<string,string>={Accept:"application/json"};
  if(secret){vendorHeaders.user_key=secret;vendorHeaders.key_type="3scale";}
  let data;
  try{
   const res=await fetch("https://api.upcitemdb.com"+path+"?upc="+encodeURIComponent(codigo),{headers:vendorHeaders,signal:AbortSignal.timeout(9000),redirect:"error"});
   if(res.status===404)return reply({status:"not_found"});
   if(res.status===429)return reply({status:"unavailable",reason:"limit"});
   if(!res.ok)return reply({status:"unavailable",reason:"provider"});
   data=await res.json();
  }catch{return reply({status:"unavailable",reason:"network"});}
  if(data?.code!=="OK"&&data?.code==="NOT_FOUND")return reply({status:"not_found"});
  if(data?.code!=="OK"||!Array.isArray(data.items))return reply({status:"unavailable",reason:"provider"});
  const matches=data.items.filter((item:Record<string,unknown>)=>[item.ean,item.upc,item.gtin].some(v=>canonical(v)===canonical(codigo))&&string(item.title,160));
  if(!matches.length)return reply({status:"not_found"});
  if(matches.length>1&&new Set(matches.map((x:Record<string,unknown>)=>string(x.title,160).toLowerCase())).size>1)return reply({status:"ambiguous"});
  const p=matches[0],title=string(p.title,160),brand=string(p.brand,80),details=string(p.description,1500),category=string(p.category,160);
  const name=brand&&!title.toLowerCase().includes(brand.toLowerCase())?string(brand+" "+title,160):title;
  const images=Array.isArray(p.images)?p.images.map(https).filter(Boolean):[];
  return reply({status:"found",product:{codigo,nombre:name,categoria:classify(category+" "+title),tipo:"",detalle:details,
    colores:string(p.color,160),tallas:string(p.size,160),imagen:images[0]||"",fuente:"UPCitemdb",enlace:"https://www.upcitemdb.com/upc/"+codigo}});
 }catch{return reply({status:"unavailable",reason:"network"});}
});
