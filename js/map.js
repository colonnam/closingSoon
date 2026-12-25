import {services} from './config.js'
const map = L.map('map',{zoomControl:false,scrollWheelZoom:false})
L.control.zoom({position:'topright'}).addTo(map)
map.attributionControl.setPrefix(false)
const tiles=L.tileLayer(services.tiles,{maxZoom:19,attribution:'© <a href="https://osm.org/copyright">OpenStreetMap</a>'}).addTo(map)
const group=L.featureGroup().addTo(map)
tiles.on('tileerror',()=>document.querySelector('#tilesError').hidden=false)
tiles.on('tileload',()=>document.querySelector('#tilesError').hidden=true)
export function draw(store,start,path){
  map.invalidateSize({animate:false})
  if(store.lat==null) return
  group.clearLayers()
  if(path){
    L.geoJSON(path,{style:{color:'#7044ed',weight:5}}).addTo(group)
  }
  if(start) L.circleMarker(start,{radius:9,weight:4,color:'white',fillColor:'#6941ee',fillOpacity:1}).addTo(group)
  const icon = L.divIcon({html:'<span class="pin">'+document.querySelector('#pin').innerHTML+'</span>',className:'destination',iconSize:[40,40],iconAnchor:[20,40]})
  L.marker(store,{icon,title:store.name}).addTo(group)
  map.fitBounds(group.getBounds(),{paddingTopLeft:[42,50],paddingBottomRight:[50,91],maxZoom:16,animate:false})
}
document.querySelector('#expand').onclick=()=>{
  const box=document.querySelector('#mapBox')
  box.classList.toggle('expanded')
  map.invalidateSize()
  map.fitBounds(group.getBounds(),{padding:[50,50],maxZoom:16})
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && document.querySelector('.expanded')) document.querySelector('#expand').click()
})
