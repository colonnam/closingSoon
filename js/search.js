import lookup from '@photostructure/tz-lookup'
import {services} from './config.js'

const cache = new Map()
const queues = new Map()
export async function request(url,cacheable=false){
  const cached=cache.get(url)
  if(cached && (Date.now()-cached.time<900000 || !navigator.onLine))return cached.data
  const host = new URL(url).host
  const queue = queues.get(host) || Promise.resolve()
  const pending = queue.then(async ()=>{
    const response = await fetch(url,{signal:AbortSignal.timeout(18000),credentials:'omit'})
    if(response.status===429) throw Error('Trop de demandes. Réessaie dans une minute.')
    if(!response.ok) throw Error('Service indisponible. Réessaie dans quelques instants.')
    const data = await response.json()
    if(cacheable){
      if(cache.size>70)cache.delete(cache.keys().next().value)
      cache.set(url,{time:Date.now(),data})
    }
    return data
  })
  queues.set(host,pending.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,1100))))
  try {return await pending}
  catch(error){
    if(!navigator.onLine) throw Error('Connexion interrompue. Vérifie ton réseau.')
    if(error.name==='TypeError'||error.name==='TimeoutError') throw Error('Service inaccessible. Réessaie plus tard.')
    throw error
  }
}

function place(name,label,lat,lon,tags,address){
  const raw=tags?.website||tags?.['contact:website']||''
  let website=''
  try{
    const url=new URL(raw)
    if(['https:','http:'].includes(url.protocol))website=url.href
  }catch{}
  return {name,label,lat,lon,address,website,fetched:Date.now(),category:tags?.shop||tags?.amenity||'',zone:lookup(lat,lon),hours:tags?.opening_hours || '',business:!!(tags?.shop || tags?.amenity || tags?.opening_hours)}
}

export async function search(query,center){
  const params = new URLSearchParams({q:query.trim(),format:'jsonv2',addressdetails:1,extratags:1,limit:8,'accept-language':'fr'})
  if(center){
    const lat=+center.lat.toFixed(2),lon=+center.lon.toFixed(2)
    const dx=0.25/Math.max(0.1,Math.cos(lat*Math.PI/180))
    params.set('viewbox',[lon-dx,lat+0.25,lon+dx,lat-0.25].map(n=>n.toFixed(3)).join(','))
    params.set('bounded','1')
    params.set('limit','30')
  }
  const rows = await request(services.search+'?'+params,true)
  if(center && !rows.length)return search(query)
  return rows.map(row=>{
    const a=row.address || {}
    const street=[a.house_number,a.road||a.pedestrian].filter(Boolean).join(' ')
    const city=[a.postcode,a.city||a.town||a.village].filter(Boolean).join(' ')
    const title = row.name || street || row.display_name.split(',')[0]
    const label = [street===title?'':street,city,a.country].filter(Boolean).join(', ')
    const p = place(title,label || row.display_name,+row.lat,+row.lon,row.extratags,a)
    if(['node','way','relation'].includes(row.osm_type) && /^\d+$/.test(String(row.osm_id)))p.osm=({node:'N',way:'W',relation:'R'})[row.osm_type]+row.osm_id
    p.category ||= row.type
    p.business ||= ['shop','amenity','tourism','office'].includes(row.category)
    p.full = row.display_name
    return p
  })
}

export async function nearby(p,radius=250,category="all"){
  const dy=radius/111200
  const dx=dy/Math.max(0.01,Math.cos(p.lat*Math.PI/180))
  const bounds=[p.lat-dy,p.lon-dx,p.lat+dy,p.lon+dx].map(n=>n.toFixed(5))
  const filters={
    all:['["shop"]','["amenity"~"^(pharmacy|restaurant|fast_food|bank|post_office|cafe|bar|pub)$"]'],
    food:['["shop"~"^(supermarket|convenience|greengrocer|butcher|deli)$"]'],
    supermarket:['["shop"~"^(supermarket|convenience)$"]'],
    pharmacy:['["amenity"="pharmacy"]','["shop"="chemist"]'],
    bakery:['["shop"~"^(bakery|pastry)$"]'],
    clothes:['["shop"~"^(clothes|shoes|fashion|jewelry|bag)$"]'],
    sport:['["shop"~"^(sports|bicycle|outdoor)$"]'],
    diy:['["shop"~"^(doityourself|hardware|garden_centre)$"]'],
    restaurant:['["amenity"~"^(restaurant|fast_food)$"]'],
    bar:['["amenity"~"^(bar|pub|cafe)$"]'],
    services:['["amenity"~"^(post_office|bank|atm)$"]']
  }
  const targets=filters[category].map(filter=>'nwr'+filter+'('+bounds.join(',')+');')
  const query='[out:json][timeout:12];('+targets.join('')+');out center 80;'
  const params='?data='+encodeURIComponent(query)
  let data
  try{
    data=await request(services.nearby+params,true)
  }catch(error){
    if(!navigator.onLine || error.message.includes('Trop de demandes')) throw error
    data=await request(services.backup+params,true)
  }
  if(!data.elements?.length && data.remark) throw Error('Recherche incomplète. Réessaie plus tard.')
  return unique(data.elements.map(item=>{
    const t=item.tags, point=item.center||item
    const meters=Math.round(Math.hypot((point.lat-p.lat)*111200,(point.lon-p.lon)*111200*Math.cos(p.lat*Math.PI/180)))
    const street=[t['addr:housenumber'],t['addr:street'],t['addr:city']].filter(Boolean).join(' ')
    const business=place(t.name||t.brand||'Commerce',street || 'À '+meters+' m de '+p.name,point.lat,point.lon,t,p.address)
    return {...business,meters,osm:item.type[0].toUpperCase()+item.id}
  }).filter(shop=>shop.meters<=radius).sort((a,b)=>a.meters-b.meters).slice(0,40))
}

export function distance(a,b){
  return Math.round(Math.hypot((a.lat-b.lat)*111200,(a.lon-b.lon)*111200*Math.cos(a.lat*Math.PI/180)))
}
export function unique(rows){
  const seen=[]
  for(const p of rows){
    if(!seen.some(q=>q.name.toLowerCase()===p.name.toLowerCase() && distance(p,q)<30))seen.push(p)
  }
  return seen
}

export async function refreshHours(shop){
  if(shop.manual)throw Error('Horaires modifiés localement. Utilise l’éditeur pour les corriger.')
  if(shop.osm && /^[NWR][0-9]+$/.test(shop.osm)){
    const kind={N:'node',W:'way',R:'relation'}[shop.osm[0]]
    const data=await request(services.nearby+'?data='+encodeURIComponent('[out:json];'+kind+'('+shop.osm.slice(1)+');out tags;'))
    if(data.elements?.[0]?.tags?.opening_hours)return {...shop,hours:data.elements[0].tags.opening_hours,fetched:Date.now()}
  }
  cache.clear()
  const matches=await search(shop.full||shop.name+' '+shop.label)
  const found=matches.find(p=>distance(shop,p)<40 && p.name===shop.name && p.hours)
  if(!found)throw Error('Horaires indisponibles. Vérifie auprès du commerce.')
  return {...shop,hours:found.hours,fetched:Date.now()}
}
