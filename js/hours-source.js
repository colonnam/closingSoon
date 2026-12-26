export function hoursSource(shop){
  if(shop.demo)return 'Exemple fictif'
  if(shop.manual)return 'Horaires saisis manuellement'
  if(!shop.hours)return 'Horaires non renseignés'
  return 'Horaires OpenStreetMap · à vérifier'
}

export function osmPlaceURL(shop){
  const found=/^([NWR])(\d+)$/.exec(shop?.osm||'')
  if(!found)return null
  const type={N:'node',W:'way',R:'relation'}[found[1]]
  return 'https://www.openstreetmap.org/'+type+'/'+found[2]
}

export function shopWebsite(shop){
  try{
    const url=new URL(shop?.website)
    return ['https:','http:'].includes(url.protocol)?url.href:null
  }catch{return null}
}
