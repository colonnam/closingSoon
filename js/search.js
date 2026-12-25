import lookup from '@photostructure/tz-lookup'
import {services} from './config.js'

const cache = new Map()
const queues = new Map()
export async function request(url,cacheable=false){
  if(cache.has(url)) return cache.get(url)
  const host = new URL(url).host
  const queue = queues.get(host) || Promise.resolve()
  const pending = queue.then(async ()=>{
    const response = await fetch(url,{signal:AbortSignal.timeout(18000),credentials:'omit'})
    if(response.status===429) throw Error('Trop de demandes. Réessaie dans une minute.')
    if(!response.ok) throw Error('Service indisponible. Réessaie dans quelques instants.')
    const data = await response.json()
    if(cacheable) cache.set(url,data)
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
  return {name,label,lat,lon,address,zone:lookup(lat,lon),hours:tags?.opening_hours || '',business:!!(tags?.shop || tags?.amenity || tags?.opening_hours)}
}

export async function search(query){
  const params = new URLSearchParams({q:query.trim(),format:'jsonv2',addressdetails:1,extratags:1,limit:8,'accept-language':'fr'})
  const rows = await request(services.search+'?'+params,true)
  return rows.map(row=>{
    const a=row.address || {}
    const street=[a.house_number,a.road||a.pedestrian].filter(Boolean).join(' ')
    const city=[a.postcode,a.city||a.town||a.village].filter(Boolean).join(' ')
    const title = row.name || street || row.display_name.split(',')[0]
    const label = [street===title?'':street,city,a.country].filter(Boolean).join(', ')
    const p = place(title,label || row.display_name,+row.lat,+row.lon,row.extratags,a)
    p.business ||= ['shop','amenity','tourism','office'].includes(row.category)
    p.full = row.display_name
    return p
  })
}

export async function nearby(p){
  const dy=250/111200
  const dx=dy/Math.max(0.01,Math.cos(p.lat*Math.PI/180))
  const bounds=[p.lat-dy,p.lon-dx,p.lat+dy,p.lon+dx].map(n=>n.toFixed(5))
  const query='[out:json][timeout:12];nwr["shop"]('+bounds.join(',')+');out center 80;'
  const params='?data='+encodeURIComponent(query)
  let data
  try{
    data=await request(services.nearby+params,true)
  }catch(error){
    if(!navigator.onLine || error.message.includes('Trop de demandes')) throw error
    data=await request(services.backup+params,true)
  }
  if(!data.elements?.length && data.remark) throw Error('Recherche incomplète. Réessaie plus tard.')
  return data.elements.map(item=>{
    const t=item.tags, point=item.center||item
    const meters=Math.round(Math.hypot((point.lat-p.lat)*111200,(point.lon-p.lon)*111200*Math.cos(p.lat*Math.PI/180)))
    const street=[t['addr:housenumber'],t['addr:street'],t['addr:city']].filter(Boolean).join(' ')
    const business=place(t.name||t.brand||'Commerce',street || 'À '+meters+' m de '+p.name,point.lat,point.lon,t,p.address)
    return {...business,meters}
  }).filter(shop=>shop.meters<=250).sort((a,b)=>a.meters-b.meters).slice(0,20)
}
