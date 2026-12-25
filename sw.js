const cacheName='closingsoon-v1'
const files=['./','index.html','vendor/app.js','vendor/leaflet.js','vendor/leaflet.css','css/main.css','assets/dm-sans.woff2','assets/space-grotesk.woff2','assets/shop.webp','assets/logo.svg','manifest.webmanifest','assets/icon-192.png','assets/icon-512.png']
const urls=files.map(file=>new URL(file,self.registration.scope).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(urls)))
})
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim())
})
self.addEventListener('fetch',event=>{
  if(!urls.includes(event.request.url)) return
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok){
      const copy=response.clone()
      caches.open(cacheName).then(cache=>cache.put(event.request,copy))
    }
    return response
  }).catch(()=>caches.match(event.request)))
})
