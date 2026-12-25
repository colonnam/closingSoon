import {services} from '../config.js'
import {trace} from './matrix.js'

let map
const palette=['#6941ed','#047e74','#c45015','#1265bd']
export function cleanMap(){
  map?.remove()
  map=null
}
export function showMap(box,run){
  cleanMap()
  const {draft,plan,lines}=run
  const stores=plan.rows.map(r=>draft.stops[r.index])
  const destination=draft.returnHome?draft.origin:draft.endPoint
  const points=[draft.origin,...stores]
  if(destination)points.push(destination)
  const view=map=L.map(box,{scrollWheelZoom:false,zoomControl:false})
  L.control.zoom({position:'topright'}).addTo(view)
  view.attributionControl.setPrefix(false)
  L.tileLayer(services.tiles,{attribution:'© <a href="https://osm.org/copyright">OpenStreetMap</a>'}).addTo(view)
  const marks=[]
  function pin(place,label,skipped=false){
    const icon=L.divIcon({className:skipped?'numberPin skipped':'numberPin',html:String(label),iconSize:[32,32]})
    const marker=L.marker(place,{icon,title:place.name}).addTo(view)
    marker.bindTooltip(document.createTextNode(place.name))
    marker.on('click',()=>document.getElementById('leg'+label)?.scrollIntoView({block:'center'}))
    return marker
  }
  for(const item of plan.excluded)pin(draft.stops[item.index],'×',true)
  pin(draft.origin,draft.returnHome?'D/A':'D')
  stores.forEach((s,i)=>marks.push(pin(s,i+1)))
  if(destination&&!draft.returnHome)pin(destination,'A')
  function full(){
    view.invalidateSize({animate:false})
    view.fitBounds(L.latLngBounds(points.concat(plan.excluded.map(x=>draft.stops[x.index]))),{padding:[35,35],maxZoom:16,animate:false})
  }
  full()
  const expand=document.getElementById('bigMap')
  expand.onclick=()=>{
    box.parentElement.classList.toggle('expanded')
    full()
  }
  document.querySelectorAll('[data-zoom]').forEach((el,i)=>el.onclick=()=>{
    box.scrollIntoView({block:'center'})
    view.setView(stores[i],17)
    marks[i].openTooltip()
  })
  const strokes=[]
  function path(legs){
    strokes.forEach(line=>line.remove())
    legs.forEach((coords,i)=>{
      strokes.push(L.polyline(coords.map(([lon,lat])=>[lat,lon]),{
        color:palette[i%palette.length],weight:5,dashArray:legs===lines||run.lines===legs?null:'6 9'
      }).addTo(view))
    })
  }
  if(lines)return path(lines)
  path(points.slice(1).map((p,i)=>[[points[i].lon,points[i].lat],[p.lon,p.lat]]))
  const message=document.getElementById('pathMessage')
  message.textContent='Liaisons directes en pointillés · chargement du tracé…'
  if(!navigator.onLine)return
  trace(points,draft.mode).then(legs=>{
    if(map!==view)return
    run.lines=legs
    path(legs)
    message.textContent=''
    document.dispatchEvent(new CustomEvent('traceReady',{detail:run}))
  }).catch(()=>{message.textContent='Tracé indisponible · les pointillés relient les étapes à vol d’oiseau.'})
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && document.querySelector('.planMap.expanded'))document.getElementById('bigMap').click()
})
