import {$,active,choice,close,load,modal,save} from './ui.js'
import {example} from './example.js'
import {clock,minute,schedule} from './schedule.js'
import {paint,duration} from './progress.js'
import {search,nearby} from './search.js'
import {locate} from './geolocation.js'
import {navigation,route} from './routing.js'
import {draw} from './map.js'
import {editor} from './editor.js'

let store,plan,start,mode=0,journeys=[],generation=0,dayKey
const modes=[...$('modes').children]
const favoriteList=load('favorites',[])
const history=load('history',[])
const same=p=>p.lat===store.lat && p.lon===store.lon && p.name===store.name
const now=()=>Date.now()

function parse(p){
  if(p.hours) try{return schedule(p,now())}catch{}
}

function tick(){
  const time=now()
  const key=new Date(time).toLocaleDateString('fr-FR',{timeZone:store.zone})
  if(key!==dayKey){
    plan=parse(store)
    dayKey=key
  }
  $('time').textContent=clock(time,Intl.DateTimeFormat().resolvedOptions().timeZone)
  paint(plan,store.zone,time,journeys[mode])
}

function favorite(){
  const on=favoriteList.some(same)
  $('favorite').setAttribute('aria-pressed',on)
  $('favorite').setAttribute('aria-label',on?'Retirer des favoris':'Ajouter aux favoris')
}

function show(p){
  store=p
  dayKey=null
  $('store').textContent=p.name
  $('address').textContent=p.label
  $('source').textContent=p.demo?'Exemple interactif':p.manual?'Horaires saisis':p.lat==null?'Saisie manuelle':'OpenStreetMap'
  $('hours').childNodes[1].textContent=p.hours&&parse(p)?'Voir les horaires':'Saisir les horaires'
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
  $('query').value=''
  start=p.demo?{demo:true,lat:48.8555,lon:2.36555,name:'Place des Vosges, Paris'}:undefined
  journeys=[]
  show(p)
  calculate()
}

$('demo').onclick=()=>{
  const finish=new Date()
  finish.setSeconds(0,0)
  finish.setMinutes(finish.getMinutes()+138)
  pick({...example,hours:clock(finish-10*60*minute,example.zone)+'-'+clock(finish,example.zone)})
}
$('favorite').onclick=()=>{
  const index=favoriteList.findIndex(same)
  if(index<0) favoriteList.push(store)
  else favoriteList.splice(index,1)
  save('favorites',favoriteList)
  favorite()
}
$('saved').onclick=()=>{
  const box=modal('Mes favoris')
  if(!favoriteList.length) box.textContent='Utilise le cœur à côté du magasin pour le retrouver ici.'
  favoriteList.forEach(p=>choice(box,p.name,p.label,()=>pick(p)))
  if(history.length){
    box.insertAdjacentHTML('beforeend','<div class="between"><h3>Recherches récentes</h3><button id="clear">Effacer</button></div>')
    $('clear').onclick=()=>{
      history.length=0
      save('history',[])
      $('saved').click()
    }
    history.forEach(p=>choice(box,p.name,p.label,()=>pick(p)))
  }
}
$('hours').onclick=()=>editor(store,plan,p=>{
  schedule(p,now())
  show(p)
})

async function listNearby(p){
  modal('Commerces à proximité','<div id="near"></div><div id="direct"></div>')
  const box=$('near')
  box.textContent='Recherche dans un rayon de 250 m…'
  choice($('direct'),'Utiliser cette adresse',p.full,()=>pick(p))
  try{
    const rows=await nearby(p)
    if(!active(box)) return
    box.textContent=rows.length?'':'Aucun commerce trouvé à proximité.'
    rows.forEach(shop=>choice(box,shop.name,shop.label+(shop.hours?' · Horaires disponibles':''),()=>pick(shop)))
  }catch(e){box.textContent=e.message}
}

async function results(query,departure=false){
  modal(departure?'Choisis ton départ':'Choisis un magasin','<div id="results"></div>')
  const box=$('results')
  box.textContent='Recherche en cours…'
  try{
    const rows=await search(query)
    if(!active(box)) return
    box.textContent=rows.length?'':'Aucun résultat. Essaie avec la rue et la ville.'
    for(const p of rows){
      choice(box,p.name,p.full,()=>{
        if(departure){
          close()
          start={name:p.name,lat:p.lat,lon:p.lon}
          calculate()
        }else if(p.business) pick(p)
        else listNearby(p)
      })
    }
  }catch(e){box.textContent=e.message}
  if(!active(box)) return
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
<p>Nominatim reçoit les recherches, Overpass les coordonnées des adresses explorées, OpenStreetMap les zones visibles et OSRM les points du trajet. Google Maps s’ouvre sur demande. <a href="https://routing.openstreetmap.de/about.html">Données de routage</a></p>
<p>Favoris, derniers magasins et thème restent dans ce navigateur. La position de départ est conservée en mémoire jusqu’au changement de magasin ou au rechargement.</p>
<a href="https://github.com/colonnam/closingSoon">Code et licences</a>`)
$('demo').click()
setInterval(tick,1000)
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})
