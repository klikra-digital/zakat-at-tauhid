const V='zakat-v6',STATIC=V+'-static',RUN=V+'-run';
const A=['./','index.html','manifest.webmanifest','harga.json','assets/logo.png','assets/masjid.jpg','assets/icon-192.png','assets/icon-512.png'];
const EXT=['api.alquran.cloud','fonts.googleapis.com','fonts.gstatic.com'];
const isPrice=u=>u.origin===location.origin&&u.pathname.endsWith('/harga.json');
self.addEventListener('install',e=>e.waitUntil(caches.open(STATIC).then(c=>Promise.allSettled(A.map(u=>c.add(u))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(!k.startsWith(V))await caches.delete(k);
 await self.clients.claim()})()));
async function refreshPrice(){try{const r=await fetch('harga.json',{cache:'no-store'});if(!r.ok)return;
 await (await caches.open(STATIC)).put('harga.json',r.clone());
 (await self.clients.matchAll()).forEach(c=>c.postMessage({type:'harga'}))}catch(e){}}
self.addEventListener('periodicsync',e=>{if(e.tag==='harga')e.waitUntil(refreshPrice())});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting();if(e.data==='refresh-harga')e.waitUntil(refreshPrice())});
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);
 if(q.method!=='GET')return;
 if(u.origin!==location.origin&&!EXT.includes(u.hostname))return;
 // Harga: jaringan dulu (selalu segar), cadangan dari cache saat offline
 if(isPrice(u)){e.respondWith(fetch(q,{cache:'no-store'}).then(r=>{const cp=r.clone();caches.open(STATIC).then(c=>c.put('harga.json',cp));return r}).catch(()=>caches.match('harga.json')));return}
 // Halaman: jaringan dulu, jatuh ke cache lalu index.html
 if(q.mode==='navigate'){e.respondWith(fetch(q).then(r=>{const cp=r.clone();caches.open(STATIC).then(c=>c.put('index.html',cp));return r}).catch(()=>caches.match('index.html')));return}
 // Al-Qur'an, font, aset: cache dulu + perbarui di belakang
 e.respondWith(caches.match(q).then(m=>{
  const n=fetch(q).then(r=>{if(r&&(r.ok||r.type==='opaque'))caches.open(u.origin===location.origin?STATIC:RUN).then(c=>c.put(q,r.clone()));return r}).catch(()=>m||Response.error());
  return m||n}))});
