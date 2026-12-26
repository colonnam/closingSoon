import {prefs,favorites as favoriteList,recent as history,remember,applyTheme,step,coordinates} from './core/storage.js'
import {navigate,navigation as initNavigation} from './core/navigation.js'
import {formatClock} from './schedule.js'
import {share,toast,escape as esc} from './ui.js'
import {initPlaces,homeView,favoritesView,addressResults,rank,updateShop,searchOrigin,setCenter,lookup} from './views/places.js'
import {settingsView} from './views/settings.js'
import {clearView,renderPlanner,addSteps,openPlan,importTrip,pulse} from './planner/runner.js'
import {editStep} from './planner/controls.js'
import {$,active,choice,close,load,modal,save} from './ui.js'
import {example} from './example.js'
import {clock,minute,schedule} from './schedule.js'
import {paint,duration} from './progress.js'
import {search,nearby} from './search.js'
import {locate} from './geolocation.js'
import {hoursSource,osmPlaceURL,shopWebsite} from './hours-source.js'
import {suggestions} from './suggestions.js'
import {navigation,route} from './routing.js'
import {draw} from './map.js'
import {editor} from './editor.js'

let store,plan,start,mode=prefs.mode,journeys=[],generation=0,dayKey
const modes=[...$('modes').children]
formatClock(prefs.format==='12')
$('theme').onclick=()=>{
  prefs.theme=document.documentElement.classList.contains('dark')?'light':'dark'
  save('prefs',prefs)
  applyTheme()
  formatClock(prefs.format==='12')
}
function setWanted(value){
  if(!$('wanted').querySelector('[value="'+Number(value)+'"]'))$('wanted').add(new Option(Number(value)+' min',Number(value)))
  $('wanted').value=value
}

const same=p=>p.lat===store.lat && p.lon===store.lon && p.name===store.name
const now=()=>Date.now()

function parse(p){
  if(p.hours) try{return schedule(p,now())}catch{}
}

function tick(){
  const time=now()
  pulse()
  $('time').textContent=clock(time,Intl.DateTimeFormat().resolvedOptions().timeZone)
  if(!store||$('shop').hidden)return
  const key=new Date(time).toLocaleDateString('fr-FR',{timeZone:store.zone})
  if(key!==dayKey){
    plan=parse(store)
    dayKey=key
  }
  paint(plan,store.zone,time,journeys[mode])
}

function favorite(){
  const on=favoriteList.some(same)
  $('favorite').setAttribute('aria-pressed',on)
  $('favorite').setAttribute('aria-label',on?'Retirer des favoris':'Ajouter aux favoris')
}

function show(p){
  store=p
  $('shopMeta').textContent=hoursSource(p)
  const sourceLink=$('osmHours')
  sourceLink.hidden=!osmPlaceURL(p)
  if(!sourceLink.hidden)sourceLink.href=osmPlaceURL(p)
  const website=$('shopWebsite')
  website.hidden=!shopWebsite(p)
  if(!website.hidden)website.href=shopWebsite(p)
  $('changeHours').hidden=!p.hours
  $('syncStore').hidden=p.demo||p.lat==null||!!p.manual
  $('defaultsStore').textContent='Visite · '+(p.duration??prefs.visit)+' min · Priorité '+(p.priority??prefs.priority)+'/10'
  setWanted(p.duration??prefs.visit)
  save('current',p)
  dayKey=null
  $('store').textContent=p.name
  $('address').textContent=p.label
  $('source').textContent=hoursSource(p)
  $('hours').childNodes[1].textContent=p.hours&&parse(p)?'Voir les horaires':'Saisir les horaires'
  $('addShop').hidden=p.demo||!coordinates(p)
  $('shareShop').hidden=p.demo||!coordinates(p)
  if(!p.demo){
    const recent=history.findIndex(same)
    if(recent>=0) history.splice(recent,1)
    history.unshift(p)
    history.splice(8)
    save('history',history)
    const index=favoriteList.findIndex(same)
    if(index>=0){
      favoriteList[index]=p
      save('favorites',favoriteList)
    }
  }
  favorite()
  tick()
}

function pick(p){
  close()
  const saved=[...favoriteList,...history].find(item=>item.lat===p.lat&&item.lon===p.lon&&item.name===p.name)
  if(saved){
    const preferences=Object.fromEntries(['priority','duration','min','max','auto'].filter(key=>saved[key]!=null).map(key=>[key,saved[key]]))
    p={...p,...preferences}
    if(saved.manual)p={...p,hours:saved.hours,manual:saved.manual,zone:saved.zone,fetched:saved.fetched}
  }
  mode=prefs.mode
  $('query').value=''
  start=p.demo?{demo:true,lat:48.8555,lon:2.36555,name:'Place des Vosges, Paris'}:undefined
  journeys=[]
  show(p)
  navigate('shop')
  calculate()
}

$('demo').onclick=()=>{
  const finish=new Date()
  finish.setSeconds(0,0)
  finish.setMinutes(finish.getMinutes()+138)
  pick({...example,hours:clock(finish-10*60*minute,example.zone,true)+'-'+clock(finish,example.zone,true)})
}
$('favorite').onclick=()=>{
  const index=favoriteList.findIndex(same)
  if(index<0) favoriteList.push(store)
  else favoriteList.splice(index,1)
  save('favorites',favoriteList)
  favorite()
}
$('saved').onclick=()=>navigate('favorites')
$('back').onclick=()=>navigate('home')
$('hours').onclick=()=>editor(store,plan,p=>{
  schedule(p,now())
  show(p)
})
$('changeHours').onclick=()=>{$('hours').click();$('edit').click()}
$('defaultsStore').onclick=()=>editStep(step(store),p=>show(p))
$('syncStore').onclick=async e=>{
  const button=e.currentTarget
  const p=store
  button.disabled=true
  try{
    const fresh=await updateShop(p)
    if(store===p)show(fresh)
    toast('Horaires à jour')
  }catch(e){toast(e.message)}
  finally{button.disabled=false}
}
$('shareShop').onclick=()=>share(store.name,{store})
$('addShop').onclick=()=>addSteps([store])

async function results(query,departure=false){
  modal(departure?'Choisis ton départ':'Choisis un magasin','<div id="results"></div>'+(departure?'':'<div id="zoneTools"><small id="zoneInfo" role="status"></small><div class="pair"><button id="nearGPS" class="secondary">Ma position</button><button id="nearCity" class="secondary">Choisir une ville</button></div></div>'))
  const box=$('results'),panel=departure?box:$('zoneTools')
  if(!departure){
    box.before(panel)
    const info=$('zoneInfo')
    const retry=point=>{if(point){setCenter(point);results(query)}}
    $('nearCity').onclick=()=>lookup('Ville ou adresse',retry,true)
    $('nearGPS').onclick=async e=>{
      const btn=e.currentTarget
      btn.disabled=true
      info.textContent='Localisation en cours…'
      try{
        const point=await locate()
        if(active(panel))retry(point)
      }catch(error){info.textContent=error.message;btn.disabled=false}
    }
  }
  box.textContent='Recherche en cours…'
  try{
    const origin=departure?null:await searchOrigin()
    if(!active(panel))return
    if(!departure)$('zoneInfo').textContent=origin?'Distance à vol d’oiseau depuis '+(origin.name||'ma position'):'Choisis un point pour voir les plus proches en premier.'
    const rows=rank(await search(query,origin),origin)
    if(!active(panel))return
    box.textContent=rows.length?'':'Aucun résultat. Essaie avec la rue et la ville.'
    for(const p of rows){
      const row=document.createElement('div')
      row.className='searchResult'
      choice(row,p.name,p.sub,()=>{
        if(departure){
          close()
          start={name:p.name,lat:p.lat,lon:p.lon}
          calculate()
        }else if(p.business) pick(p)
        else addressResults(p,pick)
      })
      if(!departure && p.business && coordinates(p)){
        const add=document.createElement('button')
        add.className='mini'
        add.type='button'
        add.textContent='+'
        add.setAttribute('aria-label','Ajouter '+p.name+' au parcours')
        add.onclick=()=>{close();addSteps([p])}
        row.append(add)
      }
      box.append(row)
    }
  }catch(e){box.textContent=e.message}
  if(!active(panel))return
  if(!departure) choice(box,'Saisir les horaires manuellement','Sans itinéraire',()=>{
    pick({name:query,label:'Adresse à préciser',zone:Intl.DateTimeFormat().resolvedOptions().timeZone})
    $('hours').click()
    $('edit').click()
  })
  else choice(box,'Modifier le départ','Adresse ou géolocalisation',chooseOrigin)
}
$('searchBox').onsubmit=e=>{
  e.preventDefault()
  const value=$('query').value.trim()
  if(value.length>=3) results(value)
  else $('query').focus()
}
suggestions($('query'),$('searchBox'),searchOrigin)

function chooseOrigin(){
  modal('Point de départ',`<form id="manual"><input type="search" required minlength="3" placeholder="Adresse de départ" aria-label="Adresse de départ"><button class="primary">Rechercher</button></form>
    <p>Ton navigateur peut partager ta position pour ce trajet. Les coordonnées de départ et d’arrivée sont transmises à OSRM, qui journalise les requêtes. Les adresses saisies sont envoyées à Nominatim.</p>
    <button class="primary" id="gps"><i data-icon="LocateFixed"></i>Utiliser ma position</button><p id="gpsError" role="status"></p>`)
  $('manual').onsubmit=e=>{
    e.preventDefault()
    results(e.target.elements[0].value,true)
  }
  $('gps').onclick=async e=>{
    const button=e.currentTarget
    button.disabled=true
    const err=$('gpsError')
    err.textContent='Localisation en cours…'
    try{
      const coords=await locate()
      if(!button.isConnected || !document.querySelector('dialog').open) return
      setCenter(coords)
      start=coords
      close()
      calculate()
    }catch(error){
      err.textContent=error.message+' Tu peux saisir ton adresse.'
      button.disabled=false
    }
  }
}
$('origin').onclick=chooseOrigin
$('refresh').onclick=()=>{
  if(start?.accuracy!=null || !start) chooseOrigin()
  else calculate()
}

function displayRoute(){
  const selected=journeys[mode]
  const valid=selected?.geometry?selected:null
  const destination=store.lat!=null
  $('origin').disabled=!destination
  $('refresh').disabled=!destination
  $('start').textContent=!destination?'Recherche une adresse pour le trajet':!start?'Choisir mon départ':start.demo?'Place des Vosges · Exemple':start.name || 'Ma position (± '+start.accuracy+' m)'
  $('error').textContent=selected?.error || (start && !valid?'Calcul du trajet…':'')
  modes.forEach((button,index)=>{
    const data=journeys[index]
    button.setAttribute('aria-pressed',index===mode)
    button.querySelector('b').textContent=data?.geometry?duration(data.duration*1000):data?.error||!start?'—':'…'
  })
  $('mapBox').hidden=!destination
  $('go').hidden=!destination
  if(destination){
    $('go').href=navigation(start||{},store,mode)
    draw(store,start,valid?.geometry)
  }
  $('distance')?.remove()
  if(valid){
    const label=document.createElement('span')
    label.id='distance'
    label.textContent=valid.distance>=1000?(valid.distance/1000).toFixed(2).replace('.',',')+' km':Math.round(valid.distance)+' m'
    $('mapBox').append(label)
  }
  tick()
}

async function calculate(){
  const id=++generation
  journeys=[]
  displayRoute()
  if(!start) return
  const order=[mode,...[0,1,2].filter(i=>i!==mode)]
  for(const index of order){
    try{
      const data=await route(start,store,index)
      if(id!==generation) return
      journeys[index]=data
    }catch(e){
      if(id!==generation) return
      journeys[index]={error:e.message}
    }
    displayRoute()
  }
}
modes.forEach((button,i)=>button.onclick=()=>{
  mode=i
  displayRoute()
})
$('wanted').onchange=tick
$('help').onclick=()=>modal('Aide et confidentialité',`
<p>Recherche un commerce avec sa ville ou une adresse. Vérifie les horaires auprès du magasin les jours fériés. Le compteur suit le créneau en cours, y compris les pauses. Les heures sont locales au magasin.</p>
<p>L’exemple utilise des horaires fictifs et des tracés OSRM enregistrés. Les trajets réels sont estimés par OSRM sans trafic en direct. Recalcule après un déplacement.</p>
<p>Photon reçoit les suggestions saisies et une position approximative si disponible. Nominatim reçoit les recherches et, pour le tri local, une zone approximative autour du point de référence. Overpass reçoit les coordonnées des adresses explorées, OpenStreetMap les zones visibles et OSRM les points du trajet. Google Maps s’ouvre sur demande. <a href="https://routing.openstreetmap.de/about.html">Données de routage</a></p>
<p>Les favoris, recherches, adresses et parcours restent sur cet appareil. Le suivi enregistre le départ et les positions que tu actualises. Les liens partagés contiennent les adresses choisies. Tu peux effacer ou exporter ces données dans les réglages.</p>
<a href="https://github.com/colonnam/closingSoon">Code et licences</a>`)
initPlaces({pick,add:addSteps,open:openPlan})
function shared(){
  if(!location.hash.startsWith('#share='))return
  try{
    const content=JSON.parse(decodeURIComponent(location.hash.slice(7)))
    window.history.replaceState(null,'',location.pathname+'#home')
    if(content.plan)return importTrip(content.plan)
    const p=content.store
    if(!p||typeof p.name!=='string'||!coordinates(p))throw Error('Magasin invalide')
    new Intl.DateTimeFormat('fr',{timeZone:p.zone})
    pick(p)
  }catch(e){toast('Lien invalide · '+e.message)}
}
initNavigation(page=>{
  clearView()
  if(page==='home')homeView()
  if(page==='favorites')favoritesView()
  if(page==='settings')settingsView()
  if(page==='planner')renderPlanner()
  if(page==='shop'){
    if(!store){
      const last=load('current',null)
      if(!last)return navigate('home')
      return pick(last)
    }
    tick()
    requestAnimationFrame(displayRoute)
  }
  shared()
})
for(const event of ['offline','online']){
  window.addEventListener(event,()=>{
    toast(navigator.onLine?'Connexion rétablie':'Hors connexion · données enregistrées')
    if(!navigator.onLine || !store || $('shop').hidden || !start)return
    if(journeys.some(j=>j?.error))calculate()
  })
}
setInterval(tick,1000)
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message',event=>{
    if(event.data==='planner')navigate('planner')
  })
  let reloading=false
  let hadController=Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(hadController && !reloading){reloading=true;location.reload()}
    hadController=true
  })
  navigator.serviceWorker.register('./sw.js').then(registration=>{
    function offer(){
      if(registration.waiting && navigator.serviceWorker.controller){
        const banner=document.querySelector('#updateNotice')
        banner.hidden=false
        banner.querySelector('button').onclick=()=>registration.waiting.postMessage('update')
      }
    }
    offer()
    registration.addEventListener('updatefound',()=>{
      registration.installing?.addEventListener('statechange',offer)
    })
  }).catch(()=>{})
}
