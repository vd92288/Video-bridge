const VERSION='1.5.102';
const CACHE='video-bridge-shell-v'+VERSION;
const ASSETS=['/','/style.css?v=1.5.102','/app.js?v=1.5.102','/watch-entry.js?v=1.5.102','/usgs-link.js?v=1.5.102','/public-embed.js?v=1.5.102','/frame-core.js?v=1.5.102','/youtube-evidence.js?v=1.5.102','/youtube-source.js?v=1.5.102','/review-state.js?v=1.5.102','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(ASSETS.map(asset=>new Request(asset,{cache:'reload'})));
 // A deployment can change while the worker is installing. Never activate
 // an offline shell whose document belongs to a different page build.
 const home=await cache.match('/');
 if(!home||!(await home.text()).includes('data-page-build="'+VERSION+'"'))throw Error('Offline shell build mismatch; retry on next visit.');
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('video-bridge-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/review/'))return;
 // Load the current HTML online; only fall back to the cached version when offline.
 if(request.mode==='navigate'&&url.pathname==='/'){
  event.respondWith(fetch(request,{cache:'no-cache'}).catch(async()=>{
   const home=await (await caches.open(CACHE)).match('/');
   return home||Response.error();
  }));
  return;
 }
 // Never use an asset cached under a different version or unversioned URL.
 if(!ASSETS.includes(url.pathname+url.search))return;
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).then(cached=>cached||fetch(request)));
});
