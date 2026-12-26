import {services,profiles} from '../config.js'
import {request} from '../search.js'
import {route} from '../routing.js'
import {schedule} from '../schedule.js'

const matrices=new Map()
const point=p=>[+p.lon,+p.lat].join(',')

export async function matrixFor(points,mode,signal,notify){
  const url=services.routing+profiles[mode]+'/table/v1/driving/'+points.map(point).join(';')+'?annotations=duration,distance'
  const saved=matrices.get(url)
  if(saved && Date.now()-saved.time<900000)return saved.data
  let data
  try{
    data=await request(url)
    if(data.durations?.length!==points.length || !data.distances)throw Error('Matrice incomplète')
  }catch(error){
    if(signal.aborted || !navigator.onLine || /Trop de demandes/.test(error.message))throw error
    if(points.length>6)throw Error('Matrice indisponible. Réessaie ou limite le parcours à cinq magasins pour le calcul par étapes.')
    notify('Calcul des trajets un par un…')
    const durations=[],distances=[]
    for(const from of points){
      const seconds=[],meters=[]
      for(const to of points){
        signal.throwIfAborted()
        if(point(from)===point(to)){seconds.push(0);meters.push(0);continue}
        try{
          const leg=await route(from,to,mode)
          seconds.push(leg.duration)
          meters.push(leg.distance)
        }catch(e){
          if(!e.message.includes('Aucun trajet'))throw e
          seconds.push(null)
          meters.push(null)
        }
      }
      durations.push(seconds)
      distances.push(meters)
    }
    data={durations,distances}
  }
  const value={matrix:data.durations.map(row=>row.map(v=>v==null?null:Math.ceil(v)*1000)),distances:data.distances}
  matrices.set(url,{time:Date.now(),data:value})
  return value
}

export function prepare(draft,start,departure=start){
  // The departure day selects openings. A night shift keeps its actual closing time.
  const nextDay=new Date(departure).setHours(24,0,0,0)
  const until=draft.until??Number.MAX_SAFE_INTEGER
  if(until<=start)throw Error('Choisis une heure de fin après le départ.')
  const stops=draft.stops.map(shop=>{
    let slots
    try{
      const plan=schedule(shop,departure)
      slots=plan.slots.filter(slot=>slot.end>start && slot.start<Math.min(nextDay,until)).map(slot=>({
        start:slot.start,end:slot.end,continuous:slot.end===plan.limit
      }))
    }catch{throw Error('Complète les horaires de '+shop.name+' avant le calcul.')}
    return {slots,priority:shop.priority,auto:shop.auto,min:shop.min,max:shop.max,duration:shop.duration}
  })
  const points=[...draft.stops,draft.origin]
  let destination=null
  if(draft.returnHome)destination=stops.length
  else if(draft.endPoint)destination=points.push(draft.endPoint)-1
  return {points,task:{start,until,stops,destination,safety:draft.safety,manual:draft.manualOrder}}
}

export async function trace(points,mode){
  if(points.length<2)return []
  const path=points.map(point).join(';')
  const data=await request(services.routing+profiles[mode]+'/route/v1/driving/'+path+'?overview=full&geometries=geojson&steps=true')
  if(!data.routes?.[0])throw Error('Tracé détaillé indisponible')
  return data.routes[0].legs.map(leg=>leg.steps.flatMap(step=>step.geometry.coordinates))
}
