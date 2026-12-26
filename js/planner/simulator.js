export const minute=60000

export function visit(task,previous,index,time,duration){
  const step=task.stops[index]
  const travel=task.matrix[previous][index]
  if(!Number.isFinite(travel)) return
  const arrival=time+travel
  for(const slot of step.slots){
    const start=Math.max(slot.start,arrival)
    const end=start+duration*minute
    const limit=slot.continuous?task.until:slot.end-task.safety*minute
    if(end<=limit && end<=task.until){
      return {index,travel,arrival,start,end,limit,continuous:!!slot.continuous,duration,wait:start-arrival}
    }
  }
}

export function simulate(task,order,times){
  let time=task.start,previous=task.stops.length
  const rows=[]
  for(const index of order){
    const row=visit(task,previous,index,time,times[index])
    if(!row)return
    rows.push(row)
    previous=index
    time=row.end
  }
  const last=task.destination==null?0:task.matrix[previous][task.destination]
  if(!Number.isFinite(last)||time+last>task.until)return
  let deadline=task.until-last
  let unbounded=task.until===Number.MAX_SAFE_INTEGER
  let slack=Infinity
  for(let i=rows.length-1;i>=0;i--){
    const row=rows[i]
    unbounded=unbounded && row.continuous
    if(unbounded)row.unbounded=true
    row.deadline=Math.min(deadline,row.limit)
    slack=Math.min(slack,row.deadline-row.end)
    deadline=row.deadline-row.duration*minute-row.travel
  }
  return {rows,finish:time+last,last,slack}
}

export const minima=task=>task.stops.map(s=>s.auto?s.min:s.duration)

export function allocate(task,order){
  const times=minima(task)
  const automatic=order.filter(i=>task.stops[i].auto)
  const unlimited=new Set(simulate(task,order,times).rows.filter(row=>row.unbounded).map(row=>row.index))
  const room=i=>Math.min(task.stops[i].max??(unlimited.has(i)?task.stops[i].min:1440),Math.floor((task.until-task.start)/minute))
  function maximum(i){
    const original=times[i]
    let low=original,high=room(i)
    while(low<high){
      const middle=Math.ceil((low+high)/2)
      times[i]=middle
      if(simulate(task,order,times))low=middle
      else high=middle-1
    }
    times[i]=original
    return low
  }
  // Weighted rounds give each visit a share, then redistribute unused minutes.
  let pending=automatic.slice().sort((a,b)=>task.stops[b].priority-task.stops[a].priority)
  while(pending.length){
    const again=[]
    for(const i of pending){
      const target=Math.min(room(i),times[i]+task.stops[i].priority)
      const before=times[i]
      times[i]=target
      if(!simulate(task,order,times)){
        times[i]=before
        times[i]=maximum(i)
      } else if(target<room(i))again.push(i)
    }
    pending=again
  }
  const result=simulate(task,order,times)
  for(const row of result.rows){
    const item=task.stops[row.index]
    if(!item.auto)continue
    if(!row.unbounded || item.max!=null)row.maximum=maximum(row.index)
    row.minimum=item.min
  }
  return result
}
