export function safeCopy(plan){
  const select=(value,keys)=>Object.fromEntries(keys.filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]))
  const point=p=>!p || p.accuracy!=null?null:select(p,['name','label','lat','lon','zone','hours','category','business','osm','website','manual','priority','duration','min','max','auto','id'])
  const copy=select(plan,['name','mode','safety','returnHome','start','until','manualOrder','departure'])
  copy.origin=point(plan.origin)
  copy.endPoint=point(plan.endPoint)
  copy.stops=plan.stops.map(point)
  return copy
}
