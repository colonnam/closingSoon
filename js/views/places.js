import {$,active,choice,close,decorate,escape as esc,modal,toast,save,load} from '../ui.js'
import {favorites,recent,plans,prefs,coordinates,match,key,remember} from '../core/storage.js'
import {navigate} from '../core/navigation.js'
import {schedule,status,minute,clock} from '../schedule.js'
import {nearby,search,unique,distance,refreshHours} from '../search.js'
import {locate} from '../geolocation.js'
import {editor} from '../editor.js'
import {duration} from '../progress.js'
import {matrixFor} from '../planner/matrix.js'
import {suggestions} from '../suggestions.js'

const categories={all:'Tous les lieux',supermarket:'Supermarchés et épiceries',restaurant:'Restaurants',bar:'Bars et cafés',bakery:'Boulangeries',pharmacy:'Pharmacies',food:'Alimentation',clothes:'Shopping',sport:'Sport',diy:'Bricolage',services:'Services'}
const names={supermarket:'Supermarché',convenience:'Épicerie',pharmacy:'Pharmacie',bakery:'Boulangerie',clothes:'Vêtements',sports:'Sport',restaurant:'Restaurant',bar:'Bar',pub:'Pub',cafe:'Café',bank:'Banque',shoes:'Chaussures',fast_food:'Restauration rapide',bicycle:'Cycles',doityourself:'Bricolage'}
const mapIcons={supermarket:'🛒',convenience:'🛒',restaurant:'🍽️',fast_food:'🍔',bar:'🍺',pub:'🍺',cafe:'☕',bakery:'🥖',pastry:'🥐',pharmacy:'💊',chemist:'💊',clothes:'👕',shoes:'👟',sports:'⚽',bicycle:'🚲',bank:'🏦',post_office:'✉️',doityourself:'🔧'}
const options=(items,selected)=>Object.entries(items).map(([v,name])=>'<option value="'+esc(v)+'" '+(String(selected)===v?'selected':'')+'>'+esc(name)+'</option>').join('')
const distances=n=>n<1000?n+' m':(n/1000).toFixed(1).replace('.',',')+' km'
let center,actions,leaf,sort='custom',nearMode=false
const selections=new Set()
const schedules=new Map()

function details(p){
  let plan,state
  const now=Date.now()
  if(p.hours){
    const id=key(p)+p.hours+p.zone
    const saved=schedules.get(id)
    try{
      plan=saved && now-saved.at<3600000?saved.plan:schedule(p,now)
      if(!saved || plan!==saved.plan)schedules.set(id,{plan,at:now})
      state=status(plan,now)
    }catch{}
  }
  const meters=center&&coordinates(p)?distance(center,p):p.meters
  const estimate=meters==null?null:Math.ceil(meters*1.3/[75,230,450][prefs.mode])
  let caption='Horaires à vérifier'
  if(state?.remaining)caption='Ferme à '+clock(state.end,p.zone)+' · '+duration(state.remaining)
  else if(state?.continuous)caption='Ouvert 24 h/24'
  else if(state?.next)caption='Fermé · ouvre dans '+duration(state.next-now)
  else if(state)caption='Fermé'
  const reachable=state?.open && estimate!=null && (state.continuous||state.remaining>=(estimate+prefs.safety+prefs.visit)*minute)
  return {p,state,caption,meters,reachable}
}

function cards(box,rows,select=false,callback=actions.pick){
  box.replaceChildren()
  rows.forEach(({p,state,caption,meters},i)=>{
    const row=document.createElement('article')
    row.className='shopRow'
    const metadata=[names[p.category]||'Commerce',meters==null?'':distances(meters),p.label].filter(Boolean).join(' · ')
    row.innerHTML=`<button class="shopLink"><strong>${esc(p.name)}</strong>
      <small>${esc(metadata)}</small>
      <span class="meter"><i style="width:${Math.floor((state?.fraction||0)*100)}%"></i></span>
      <span class="signal ${!state?.open?'gray':state.remaining<15*minute?'red':state.remaining<60*minute?'orange':'green'}">${esc(caption)}</span>
      ${p.fetched && Date.now()-p.fetched>86400000?'<small>Horaires à actualiser</small>':''}</button>
      <div class="tools"><button aria-label="Ajouter ${esc(p.name)} au parcours" class="mini"><i data-icon="Plus"></i></button></div>`
    row.querySelector('button').onclick=()=>callback(p)
    const tools=row.lastElementChild
    tools.firstElementChild.onclick=()=>actions.add([p])
    if(select){
      const check=document.createElement('input')
      check.type='checkbox'
      check.setAttribute('aria-label','Sélectionner '+p.name)
      check.checked=selections.has(key(p))
      check.onchange=()=>{
        if(check.checked)selections.add(key(p))
        else selections.delete(key(p))
        $('selection').textContent='Créer un parcours ('+selections.size+')'
        $('selection').disabled=!selections.size
        $('compare').disabled=!selections.size
      }
      tools.prepend(check)
      if(sort==='custom'){
        for(const [delta,icon] of [[-1,'ArrowUp'],[1,'ArrowDown']]){
          const swap=document.createElement('button')
          swap.disabled=!favorites[i+delta]
          swap.setAttribute('aria-label',(delta<0?'Monter ':'Descendre ')+p.name)
          swap.innerHTML='<i data-icon="'+icon+'"></i>'
          swap.onclick=()=>{
            favorites.splice(i,1)
            favorites.splice(i+delta,0,p)
            save('favorites',favorites)
            favoritesView()
          }
          tools.append(swap)
        }
      }
    }
    box.append(row)
  })
  decorate(box)
}

export async function searchOrigin(){
  if(center||prefs.home)return center||prefs.home
  try{
    const permission=await navigator.permissions.query({name:'geolocation'})
    if(permission.state==='granted'){
      const point=await Promise.race([locate(),new Promise(resolve=>setTimeout(resolve,1500))])
      if(point && !center)center=point
    }
  }catch{}
  return center
}

function searchRows(rows,origin){
  const found=unique(rows)
  if(origin)found.sort((a,b)=>distance(origin,a)-distance(origin,b))
  return found
}
export function lookup(title,callback,addressOnly=false,departure=null){
  const box=modal(title,`<form id="lookup"><input type="search" aria-label="Nom ou adresse" minlength="3" required placeholder="Nom ou adresse, ville"><button class="primary">Chercher</button></form>
    <div id="options"></div><div id="matches"></div>`)
  const list=$('matches')
  if(!addressOnly){
    choice($('options'),'Choisir sur la carte','Ajouter une adresse et ses horaires',()=>pointPicker(callback))
    choice($('options'),'Autour de moi','Commerces proches avec autorisation',()=>explore(callback))
    favorites.forEach(p=>choice($('options'),p.name,p.label,()=>{close();callback(p)}))
  }
  $('lookup').onsubmit=async e=>{
    e.preventDefault()
    const value=e.target.elements[0].value.trim()
    $('options').hidden=true
    list.textContent='Recherche en cours…'
    const form=e.target
    const submit=form.querySelector('button')
    submit.disabled=true
    try{
      const origin=addressOnly?null:departure||await searchOrigin()
      const data=await search(value,origin)
      if(!box.contains(list))return
      list.textContent=data.length?'':'Aucun résultat. Précise la ville.'
      for(const p of searchRows(data,origin)){
        choice(list,p.name,(origin?distances(distance(origin,p))+' · ':'')+p.full,()=>{
          if(addressOnly||p.business){close();callback(p)}
          else addressResults(p,callback)
        })
      }
    }catch(err){list.textContent=err.message}
    finally{submit.disabled=false}
  }
  suggestions($('lookup').elements[0],$('lookup'),async()=>addressOnly?null:departure||await searchOrigin())
  $('lookup').elements[0].focus()
}

export async function addressResults(p,callback){
  modal('Commerces à proximité','<div id="near"></div><div id="direct"></div>')
  const box=$('near')
  choice($('direct'),'Utiliser cette adresse',p.full,()=>{close();callback(p)})
  box.textContent='Recherche dans un rayon de 250 m…'
  try{
    const rows=await nearby(p)
    if(!active(box))return
    box.textContent=rows.length?'':'Aucun magasin trouvé.'
    for(const shop of rows)choice(box,shop.name,shop.label+' · '+details(shop).caption,()=>{close();callback(shop)})
  }catch(error){box.textContent=error.message}
}

function pointPicker(callback){
  modal('Placer un magasin',`<form id="pointForm"><input aria-label="Nom du magasin" required placeholder="Nom du magasin"><div id="picker"></div><button class="primary">Utiliser le centre de la carte</button></form>`)
  const node=$('picker')
  const map=L.map(node).setView(center||prefs.home||favorites.find(coordinates)||[48.8566,2.3522],14)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map)
  const pin=L.circleMarker(map.getCenter(),{color:'#6941ed',fillOpacity:1}).addTo(map)
  map.on('move',()=>pin.setLatLng(map.getCenter()))
  $('pointForm').onsubmit=async e=>{
    e.preventDefault()
    const {lat,lng}=map.getCenter()
    const name=e.target.elements[0].value
    const {default:zone}=await import('@photostructure/tz-lookup')
    map.remove()
    close()
    callback({name,label:'Point choisi sur la carte',lat,lon:lng,zone:zone(lat,lng),hours:''})
  }
}

export function explore(callback=actions.pick){
  modal('Autour de moi',`<div id="explore">
  <p>Overpass reçoit le centre de la recherche. Autorise la localisation ou choisis une adresse.</p>
  <div class="pair"><button id="loc" class="primary">Ma position</button><button id="area" class="secondary">Adresse</button></div>
  <div class="pair"><label>Catégorie<select id="category">${options(categories,'all')}</select></label>
  <label>Rayon<select id="radius">${options({250:'250 m',500:'500 m',1000:'1 km',2000:'2 km',5000:'5 km'},prefs.radius*1000)}</select></label></div>
  <button id="scan" class="secondary" hidden>Actualiser la zone</button>
  <label class="check"><input type="checkbox" id="openOnly">Ouvert maintenant</label>
  <label class="check"><input type="checkbox" id="inTime">Accessible avant fermeture</label>
  <small>Estimation par distance à vol d’oiseau majorée de 30 %, avec ta durée et ta marge habituelles. Vérifie le trajet sur la fiche.</small>
  <button class="link" id="viewMap">Voir la carte</button><div id="nearMessage" role="status"></div><div id="nearRows"></div>
  </div>`)
  const box=$('explore')
  const list=$('nearRows'),message=$('nearMessage')
  let rows=[],map,local=center,requestId=0
  const select=p=>{close();callback(p)}
  function show(){
    map?.remove()
    map=null
    list.replaceChildren()
    const shown=rows.map(details).filter(s=>(!$('openOnly').checked||s.state?.open)&&(!$('inTime').checked||s.reachable))
    message.textContent=rows.length&&!shown.length?'Aucun commerce ne correspond aux filtres.':''
    $('viewMap').textContent=nearMode?'Voir la liste':'Voir la carte'
    if(!nearMode)return cards(list,shown,false,select)
    const div=document.createElement('div')
    div.id='picker'
    list.append(div)
    map=L.map(div).setView(local||prefs.home||[48.86,2.35],15)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map)
    for(const {p,caption} of shown){
      const btn=document.createElement('button')
      btn.textContent=p.name+' · '+caption
      btn.onclick=()=>select(p)
      const icon=L.divIcon({className:'placePin',html:'<span aria-hidden="true">'+(mapIcons[p.category]||'🏪')+'</span>',iconSize:[38,38],iconAnchor:[19,19]})
      L.marker(p,{icon,title:p.name+' · '+(names[p.category]||p.category||'Commerce')}).bindPopup(btn).addTo(map)
    }
    if(shown.length>1)map.fitBounds(shown.map(x=>x.p),{padding:[26,26]})
  }
  async function run(origin){
    if(!active(box))return
    const request=++requestId
    const button=$('scan')
    local=center=origin
    button.hidden=false
    button.disabled=true
    message.textContent='Recherche en cours…'
    rows=[]
    map?.remove()
    map=null
    list.replaceChildren()
    try{
      const results=await nearby(origin,+$('radius').value,$('category').value)
      if(!active(box)||request!==requestId)return
      rows=results
      show()
      if(!rows.length)message.textContent='Aucun résultat. Élargis la zone.'
    }catch(e){if(active(box)&&request===requestId)message.textContent=e.message}
    finally{if(request===requestId)button.disabled=false}
  }
  $('loc').onclick=async()=>{
    message.textContent='Localisation en cours…'
    try{await run(await locate())}catch(e){message.textContent=e.message}
  }
  $('area').onclick=()=>lookup('Centre de la recherche',p=>{center=p;explore(callback)},true)
  $('scan').onclick=()=>run(local)
  $('category').onchange=$('radius').onchange=()=>{if(local)run(local)}
  $('openOnly').onchange=$('inTime').onchange=show
  $('viewMap').onclick=()=>{nearMode=!nearMode;show()}
  if(local)run(local)
}

export function favoritesView(){
  const box=$('favorites')
  box.innerHTML=`<div class="between"><h1>Mes favoris</h1><button id="findFav"><i data-icon="Search"></i>Rechercher</button></div>
  <div class="pair"><label>Trier par<select id="sort">${options({custom:'Mon ordre',closing:'Fermeture',distance:'Distance'},sort)}</select></label>
  <button class="primary" id="selection" ${selections.size?'':'disabled'}>Créer un parcours (${selections.size})</button></div><button id="compare" class="secondary" ${selections.size?'':'disabled'}>Comparer la sélection</button><div id="favoriteRows"></div>`
  $('findFav').onclick=()=>lookup('Trouver un magasin',actions.pick)
  $('sort').onchange=async e=>{
    sort=e.target.value
    if(sort==='distance'&&!center){
      try{center=await locate()}catch(e){toast(e.message);sort='custom'}
    }
    favoritesView()
  }
  $('compare').onclick=async()=>{
    const chosen=favorites.filter(p=>selections.has(key(p))&&coordinates(p))
    if(!chosen.length)return toast('Sélectionne des magasins avec une adresse.')
    const content=modal('Comparer les magasins','<p>Autorise ta position pour comparer les trajets. Les temps restent indicatifs.</p><div id="comparison">Localisation en cours…</div>')
    const list=$('comparison')
    try{
      const origin=await locate()
      if(!content.contains(list))return
      center=origin
      list.textContent='Calcul des trajets…'
      const {matrix}=await matrixFor([...chosen,origin],prefs.mode,new AbortController().signal,()=>{})
      if(!content.contains(list))return
      list.replaceChildren()
      const now=Date.now()
      const rows=chosen.map((p,i)=>{
        const travel=matrix[chosen.length][i]
        const data=details(p)
        const remaining=data.state?.remaining
        const available=Number.isFinite(travel)&&remaining!=null?remaining-travel-prefs.safety*minute:null
        return {p,travel,available,data}
      }).sort((a,b)=>(b.available??-Infinity)-(a.available??-Infinity))
      for(const row of rows){
        const travel=Number.isFinite(row.travel)?duration(row.travel):'Trajet indisponible'
        const available=row.available==null?row.data.caption:row.available<=0?'Arrivée trop tardive':duration(row.available)+' sur place'
        choice(list,row.p.name,travel+' · '+available,()=>{close();actions.pick(row.p)})
      }
    }catch(error){list.textContent=error.message}
  }
  $('selection').onclick=()=>{
    actions.add(favorites.filter(p=>selections.has(key(p))))
    selections.clear()
  }
  const rows=favorites.map(details)
  if(sort==='closing')rows.sort((a,b)=>(a.state?.remaining??Infinity)-(b.state?.remaining??Infinity))
  if(sort==='distance')rows.sort((a,b)=>(a.meters??Infinity)-(b.meters??Infinity))
  if(!rows.length)$('favoriteRows').textContent='Ouvre la fiche d’un magasin et touche le cœur pour le retrouver ici.'
  cards($('favoriteRows'),rows,true)
  if(!rows.length)$('favoriteRows').textContent='Touche le cœur sur une fiche pour enregistrer un magasin.'
  decorate(box)
}

export function homeView(){
  const page=$('home')
  const searchBox=$('searchBox')
  document.querySelector('main').prepend(searchBox)
  page.innerHTML=`<div class="welcome"><h1>Encore le temps <em>?</em></h1>
   <div id="finder"></div>
   <div class="quick"><button id="around"><i data-icon="LocateFixed"></i>Autour de moi</button>
   <button id="newTrip" class="primary"><i data-icon="Route"></i>Planifier un parcours<i data-icon="ArrowRight"></i></button></div>
   </div><div id="resume"></div>
   <div class="dash"><section><div class="between"><h2><i data-icon="Heart"></i>Mes favoris</h2><a href="#favorites">Tout voir</a></div><div id="top"></div></section>
   <section><div class="between"><h2><i data-icon="History"></i>Récents</h2><button id="clearHistory">Effacer</button></div><div id="latest"></div></section></div>
   <section id="library"></section>`
  $('finder').append($('searchBox'))
  $('around').onclick=()=>explore()
  $('newTrip').onclick=()=>navigate('planner')
  cards($('top'),favorites.slice(0,4).map(details))
  cards($('latest'),recent.slice(0,4).map(details))
  if(!favorites.length)choice($('top'),'Ajouter un favori','Recherche un commerce et touche le cœur.',()=>lookup('Ajouter un favori',p=>{
    favorites.push(p)
    save('favorites',favorites)
    actions.pick(p)
  }))
  $('clearHistory').hidden=!recent.length
  if(!recent.length)choice($('latest'),'Voir un exemple','Découvrir le compteur et le trajet à Paris',()=>$('demo').click())
  $('clearHistory').onclick=()=>{recent.length=0;save('history',[]);homeView()}
  if(plans.length){
    $('library').innerHTML='<h2>Parcours enregistrés</h2>'
    plans.forEach(p=>choice($('library'),p.name,p.stops.length+' étapes',()=>actions.open(p)))
  }
  if(load('active',null)||load('draft',null)?.stops.length)choice($('resume'),load('active',null)?'Reprendre le parcours':'Continuer le brouillon',load('draft',{}).name,()=>navigate('planner'))
  decorate(page)
}

export function initPlaces(handlers){actions=handlers}
export function rank(rows,origin){return searchRows(rows,origin).map(p=>{
  const data=details(p)
  return {...p,sub:[origin&&distances(distance(origin,p)),names[p.category],p.label,p.business&&data.caption].filter(Boolean).join(' · ')}
})}
export function setCenter(p){center=p}
export function editHours(p,callback){
  let plan
  if(p.hours)try{plan=schedule(p,Date.now())}catch{}
  editor(p,plan,updated=>{
    schedule(updated,Date.now())
    remember(updated)
    callback(updated)
  })
}
export async function updateShop(p){
  const updated=await refreshHours(p)
  schedule(updated,Date.now())
  remember(updated)
  return updated
}
