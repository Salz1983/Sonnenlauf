// Bei Änderungen an der App die Versionsnummer erhöhen
const V='sonne-v3';
const FILES=['./','index.html','app.js','manifest.webmanifest','icon.png','cities.json','img/night.jpg',...Array.from({length:12},(_,i)=>`img/day-${String(i+1).padStart(2,'0')}.jpg`)];
self.oninstall=e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()));
self.onfetch=e=>{if(new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))};
