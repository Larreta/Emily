'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('cloud.js','utf8');
function app({path='/admin',origin='https://emily-cor.pages.dev',mode='ok'}={}){
  const calls=[],widgets=[],removed=[];
  const makeElement=()=>({style:{},append(){},remove(){},setAttribute(){},focus(){},addEventListener(){}});
  const document={createElement:makeElement,body:makeElement(),head:makeElement()};
  const turnstile={ready:cb=>cb(),render(mount,opts){const id=widgets.length;widgets.push(opts);queueMicrotask(()=>{if(mode==='error')opts['error-callback']();else opts.callback(mode==='invalid'?'':'fake-token-'+id);});return id;},remove:id=>removed.push(id)};
  const window={TIENDA:{urlTiendaPublica:'https://emily-cor.pages.dev/',supabase:{url:'https://mock.supabase.co',publicKey:'sb_publishable_mock'}},turnstile};
  const fetch=async(url,opts)=>{
    const p=new URL(url).pathname;
    const body=opts.body===undefined?null:JSON.parse(opts.body);calls.push({p,body});
    const data=p.includes('/emily_my_role')?'admin':p.includes('/token')||p.includes('/verify')?{access_token:'fake-session',user:{id:'fake-user',email:'test@example.invalid'},expires_in:3600}:p.includes('/emily_catalog_meta_v1')?{total:38}:{};
    return {ok:true,status:200,json:async()=>data};
  };
  vm.runInNewContext(source,{window,document,location:{origin,pathname:path,protocol:origin.startsWith('https:')?'https:':'file:'},URL,AbortController,setTimeout,clearTimeout,fetch,console});
  return {cloud:window.EMILY_CLOUD,calls,widgets,removed};
}
test('inicio de sesión: token nuevo, autorización de rol y limpieza',async()=>{
  const a=app();const account=await a.cloud.signIn('test@example.invalid','no-real-password');
  assert.equal(account.role,'admin');assert.equal(a.calls[0].body.gotrue_meta_security.captcha_token,'fake-token-0');
  assert.equal(a.calls[1].p,'/rest/v1/rpc/emily_my_role');assert.deepEqual(a.removed,[0]);
  await a.cloud.signIn('test@example.invalid','no-real-password');assert.equal(a.calls[2].body.gotrue_meta_security.captcha_token,'fake-token-1');
});
test('recuperación: solicitud y verificación usan tokens independientes',async()=>{
  const a=app({path:'/recuperar'});await a.cloud.sendRecovery('test@example.invalid');await a.cloud.verifyRecovery('test@example.invalid','123456');
  assert.equal(a.calls[0].p,'/auth/v1/recover');assert.equal(a.calls[0].body.gotrue_meta_security.captcha_token,'fake-token-0');
  assert.equal(a.calls[1].p,'/auth/v1/verify');assert.equal(a.calls[1].body.gotrue_meta_security.captcha_token,'fake-token-1');
});
test('invitación: se conserva la información y se adjunta CAPTCHA',async()=>{
  const a=app({path:'/activar-empleado'});const body=await a.cloud.protectAuth({email:'test@example.invalid',token:'123456',type:'invite'});
  assert.equal(body.type,'invite');assert.equal(body.token,'123456');assert.equal(body.gotrue_meta_security.captcha_token,'fake-token-0');assert.equal(a.calls.length,0);
});
test('error o token vacío: no se envían credenciales',async()=>{
  for(const mode of ['error','invalid']){const a=app({mode});await assert.rejects(a.cloud.signIn('test@example.invalid','no-real-password'),/verificación de seguridad/);assert.equal(a.calls.length,0);assert.deepEqual(a.removed,[0]);}
});
test('un dominio de pruebas o de terceros no acepta credenciales reales',async()=>{
  const a=app({origin:'https://preview.emily-cor.pages.dev'});await assert.rejects(a.cloud.signIn('test@example.invalid','no-real-password'),/página oficial/);assert.equal(a.calls.length,0);assert.equal(a.widgets.length,0);
});
test('la tienda pública sigue consultando el catálogo sin CAPTCHA',async()=>{
  const a=app({path:'/tienda'});const result=await a.cloud.catalogMeta();assert.equal(result.total,38);assert.equal(a.widgets.length,0);assert.equal(a.calls.length,1);assert.equal(a.calls[0].p,'/rest/v1/rpc/emily_catalog_meta_v1');
});

// Verify the exact production renderer using an inert DOM model; no real product or stock is modified.
function inventoryRender(product,split){
  const source=fs.readFileSync('inventario.js','utf8');new vm.Script(source);
  const start=source.indexOf(' // Build inventory rows with DOM nodes:');
  const end=source.indexOf(' document.querySelectorAll(".product-row")',start);
  assert.ok(start>=0&&end>start);
  const createElement=tag=>({tag,attrs:{},children:[],className:'',append(...v){this.children.push(...v)},setAttribute(n,v){this.attrs[n]=v;}});
  const target={children:[],replaceChildren(...children){this.children=children;}};
  const choices=[{talla:'M',color:'Azul'},{talla:'L',color:'Rojo'}];
  vm.runInNewContext(source.slice(start,end),{document:{createElement},$:(id)=>{assert.equal(id,'catalog-list');return target},filtered:product?[product]:[],adminLimit:24,S:{total:()=>4,hasVariants:()=>split},C:{choices:()=>choices},inventoryRows:()=>split?choices.map(v=>({...v,stock:2})):[{talla:'Todas',color:'Todos',stock:4}],state:()=> 'in',label:()=> 'Stock: 4',opened:new Set(product?[product.id]:[])});
  return target.children;
}
const descendants=(node)=>[node,...(node.children||[]).filter(x=>typeof x==='object').flatMap(descendants)];
test('inventario: los nombres y atributos se tratan como texto y conservan sus controles',()=>{
  const name='Producto <ejemplo> & "texto"';const p={id:'SKU-123',nombre:name,categoria:'Prendas',precio:12.5};
  const [row]=inventoryRender(p,true),nodes=descendants(row);assert.equal(row.tag,'details');assert.equal(row.open,true);assert.equal(row.attrs['data-id'],p.id);
  assert.equal(nodes.find(x=>x.tag==='strong').children[0],name);
  assert.equal(nodes.filter(x=>x.attrs['data-variant-qr']===p.id).length,2);
  assert.equal(nodes.filter(x=>x.className.startsWith('stock-input')).length,2);
  assert.equal(nodes.find(x=>x.className.startsWith('stock-input')).attrs.value,'2');
  assert.equal(nodes.find(x=>x.attrs['data-admin-edit']).attrs['data-admin-edit'],p.id);
  assert.equal(nodes.filter(x=>x.attrs['data-action']==='sale').length,2);
  assert.equal(nodes.filter(x=>x.attrs['data-action']==='restock').length,2);
});
test('inventario: stock compartido y lista vacía mantienen sus elementos',()=>{
  const [row]=inventoryRender({id:'SKU-2',nombre:'Prueba',categoria:'Prendas',precio:5},false),nodes=descendants(row);
  assert.equal(nodes.filter(x=>x.className.startsWith('stock-input')).length,1);
  assert.equal(nodes.find(x=>x.className.startsWith('stock-input')).attrs.value,'4');
  assert.equal(nodes.filter(x=>x.attrs['data-variant-qr']==='SKU-2').length,2);
  assert.ok(nodes.some(x=>x.className==='shared-qr-list'));
  const [empty]=inventoryRender(null,false);assert.equal(empty.className,'empty');
});
