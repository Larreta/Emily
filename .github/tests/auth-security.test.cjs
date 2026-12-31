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
