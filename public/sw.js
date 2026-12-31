const CACHE='video-bridge-shell-v1.5.45';
const ASSETS=['/','/style.css?v=1.5.45','/app.js?v=1.5.45','/watch-entry.js?v=1.5.45','/public-embed.js?v=1.5.45','/frame-core.js?v=1.5.45','/youtube-evidence.js?v=1.5.45','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(asset=>new Request(asset,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('video-bridge-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/review/'))return;
 // Load the current HTML online; only fall back to the cached version when offline.
 if(request.mode==='navigate'&&url.pathname==='/'){
  event.respondWith(fetch(request,{cache:'no-cache'}).catch(()=>caches.match('/')));
  return;
 }
 // Never use an asset cached under a different version or unversioned URL.
 if(!ASSETS.includes(url.pathname+url.search))return;
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).then(cached=>cached||fetch(request)));
});
