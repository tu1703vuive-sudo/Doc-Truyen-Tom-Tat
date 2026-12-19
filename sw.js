const PREFIX="novelreader-"+self.registration.scope+"-";
const CACHE=PREFIX+"v4.1.0";
const ASSETS=["./","./index.html","./style.css?v=4","./app.js?v=4.1","./catalog.js?v=4.1","./update.js?v=4.1","./db-worker.js?v=4","./db-reader.js?v=4","./manifest.webmanifest","./vendor/fflate.js","./vendor/sql-wasm.js","./vendor/sql-wasm.wasm","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;
  // Catalog and database files use the network; parsed DBs are saved to IndexedDB.
  if(e.request.mode==="navigate"){
    e.respondWith(fetch(e.request,{cache:"no-store"}).catch(async()=>{const c=await caches.open(CACHE);return await c.match("./index.html")||Response.error()}));return;
  }
  if(!ASSETS.some(p=>new URL(p,self.registration.scope).href===e.request.url))return;
  e.respondWith(caches.open(CACHE).then(async c=>await c.match(e.request)||fetch(e.request)));
});
