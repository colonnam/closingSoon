const version='closingsoon-v2.0.11'
const files=['./','index.html','vendor/app.js','vendor/worker.js','vendor/leaflet.js','vendor/leaflet.css','css/main.css','css/mobile.css','assets/dm-sans.woff2','assets/space-grotesk.woff2','assets/logo.svg','manifest.webmanifest','assets/icon-192.png','assets/icon-512.png']
const urls=files.map(file=>new URL(file,self.registration.scope).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith('closingsoon-')&&name!==version)await caches.delete(name)
    }
    await clients.claim()
  })())
})
self.addEventListener('message',e=>{
  if(e.data==='update')self.skipWaiting()
})
self.addEventListener('fetch',event=>{
  const u=new URL(event.request.url)
  u.hash=''
  u.search=''
  if(event.request.method!=='GET'||!urls.includes(u.href))return
  event.respondWith(caches.open(version).then(async cache=>{
    const saved=await cache.match(u.href)
    return saved||fetch(event.request)
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const tabs=await clients.matchAll({type:'window'})
    if(tabs.length){
      await tabs[0].focus()
      tabs[0].postMessage('planner')
    }else await clients.openWindow(new URL('./#planner',self.registration.scope).href)
  })())
})
