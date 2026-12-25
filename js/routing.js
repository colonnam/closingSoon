import {services,profiles} from './config.js'
import {request} from './search.js'
import {sampleRoutes} from './example.js'

const coords = p => [p.lon,p.lat].join(',')
export async function route(start,store,mode){
  if(start.demo) return sampleRoutes[mode]
  const url = services.routing+profiles[mode]+'/route/v1/driving/'+coords(start)+';'+coords(store)+'?overview=full&geometries=geojson'
  const data = await request(url)
  if(!data.routes?.length) throw Error('Aucun trajet trouvé pour ce mode de transport.')
  return data.routes[0]
}

export function navigation(start,store,mode){
  const params=new URLSearchParams({api:1,destination:[store.lat,store.lon],travelmode:['walking','bicycling','driving'][mode]})
  if(start.name) params.set('origin',[start.lat,start.lon])
  return 'https://www.google.com/maps/dir/?'+params
}
