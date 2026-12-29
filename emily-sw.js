'use strict';
// Keep all API, inventory, auth and customer order requests on the live network.
// No cache or background sync is used. Only show an offline notice on failed navigation.
self.addEventListener('install', event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request, {cache: 'no-store'}).catch(() => new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F4F6F8"><title>Emily · Sin conexión</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F4F6F8;color:#374958;font:16px/1.6 system-ui,sans-serif}main{max-width:30rem;padding:2rem}h1{font:2.6rem Georgia,serif;margin:0}a{display:inline-block;padding:.75rem 1rem;background:#374958;color:#fff;border-radius:6px;text-decoration:none}</style><main><h1>Emily</h1><h2>Sin conexión</h2><p>Conéctate a internet para consultar el catálogo actualizado o registrar operaciones. Esta pantalla no permite registrar ventas ni pedidos.</p><a href="">Reintentar</a></main></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
