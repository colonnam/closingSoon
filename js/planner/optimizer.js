import {simulate,visit,minima,allocate} from './simulator.js'

function better(candidate,best){
  if(!best)return true
  for(let level=10;level>0;level--){
    if(candidate.counts[level]!==best.counts[level])return candidate.counts[level]>best.counts[level]
  }
  return candidate.cost<best.cost || (candidate.cost===best.cost && candidate.slack>best.slack)
}

export function optimize(task,progress=()=>{}){
  const {stops,matrix,start,until,manual}=task
  const times=minima(task)
  const size=stops.length
  const indexes=stops.map((_,i)=>i)
  const required=indexes.filter(i=>stops[i].priority===10)
  const deadline=performance.now()+(size<=8?Infinity:size<=15?1450:2200)
  let best,iterations=0,expired=false
  const priority=(a,b)=>stops[b].priority-stops[a].priority ||
    (stops[a].slots[0]?.end??Infinity)-(stops[b].slots[0]?.end??Infinity)
  const sorted=indexes.slice().sort(priority)
  if(task.first!=null)sorted.unshift(...sorted.splice(sorted.indexOf(task.first),1))

  function consider(order){
    if(task.first!=null && order[0]!==task.first)return
    const plan=simulate(task,order,times)
    if(!plan)return
    const counts=Array(11).fill(0)
    for(const i of order)counts[stops[i].priority]++
    const cost=plan.rows.reduce((total,row)=>total+row.travel+row.wait,plan.last)
    const candidate={counts,cost,finish:plan.finish,slack:plan.slack,order:[...order]}
    if(better(candidate,best))best=candidate
    return candidate
  }

  // Seed the search with feasible insertions, including the final leg.
  consider([])
  let order=[]
  for(const index of sorted){
    let insertion
    for(let i=0;i<=order.length;i++){
      const trial=order.toSpliced(i,0,index)
      if(manual)trial.sort((a,b)=>a-b)
      const candidate=consider(trial)
      if(candidate && better(candidate,insertion))insertion=candidate
      if(manual)break
    }
    if(insertion)order=insertion.order
    if(performance.now()>deadline)break
  }
  progress({visited:best?.order.length||0,iterations})
  function explore(path,previous,time,mask){
    if(expired)return
    if(++iterations%512===0){
      if(performance.now()>deadline){expired=true;return}
      if(iterations%32768===0)progress({visited:best?.order.length||0,iterations})
    }
    consider(path)
    for(const index of sorted){
      if(mask & (1<<index) || (manual && index<=previous && path.length))continue
      const row=visit(task,previous,index,time,times[index])
      if(!row)continue
      path.push(index)
      explore(path,index,row.end,mask|(1<<index))
      path.pop()
      if(expired)return
    }
  }
  if(size<=15)explore([],size,start,0)
  else{
    // Relocate, replace or insert one shop at a time until no improvement.
    let improved=true
    while(improved && performance.now()<deadline){
      const base=best?.order||[]
      for(const i of sorted){
        const others=base.filter(k=>k!==i)
        for(let pos=0;pos<=others.length;pos++){
          const trial=others.toSpliced(pos,0,i)
          if(manual)trial.sort((a,b)=>a-b)
          consider(trial)
          if(pos<others.length)consider(trial.toSpliced(pos+1,1))
          if(manual || performance.now()>deadline)break
        }
        if(performance.now()>deadline)break
      }
      improved=base!==best?.order
    }
  }
  const exact=size<=15&&!expired
  const retained=best?.order||[]
  const excluded=indexes.filter(i=>!retained.includes(i)).map(index=>{
    const item=stops[index]
    let reason='Cette visite compromet une étape prioritaire ou allonge le parcours.'
    if(item.nightClose && (!item.slots.length || (Number.isFinite(matrix[size][index]) && !visit(task,size,index,start,times[index]))))
      reason='Visite impossible dans le temps disponible. Fermeture à '+item.nightClose+' · aucune attente de la réouverture.'
    else if(!item.slots.length)reason='Aucune ouverture restante avant la fin du parcours ce jour-là.'
    else if(!Number.isFinite(matrix[size][index]))reason='Trajet inaccessible depuis le départ.'
    else if(!visit(task,size,index,start,0))reason='Arrivée trop tardive ou marge insuffisante.'
    else if(!visit(task,size,index,start,times[index]))reason='Créneau trop court pour la visite.'
    else if(!simulate(task,[index],times))reason='Fin de parcours ou retour impossible.'
    else if(item.priority===10)reason=exact?'Conflit entre étapes obligatoires ou ordre imposé.':'Étape obligatoire non intégrée dans le temps de recherche.'
    else if(!exact)reason='Étape écartée dans la meilleure solution trouvée.'
    return {index,reason}
  })
  const conflict=!best || required.some(i=>!retained.includes(i))
  if(!best)return {conflict,excluded,rows:[],exact,iterations}
  return {...allocate(task,retained),conflict,excluded,exact,iterations}
}
