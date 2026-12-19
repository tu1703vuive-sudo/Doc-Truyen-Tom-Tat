const CACHE="novelreader-v1.0.0";
const ASSETS=["./","./index.html","./style.css","./app.js","./db-worker.js","./db-reader.js","./manifest.webmanifest","./vendor/sql-wasm.js","./vendor/sql-wasm.wasm","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("novelreader-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;
  if(e.request.mode==="navigate"){e.respondWith(fetch(e.request).catch(async()=>await caches.match("./index.html")||Response.error()));return}
  if(!ASSETS.some(p=>new URL(p,self.registration.scope).href===e.request.url))return;
  e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request)));
});
