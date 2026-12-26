import {minute} from '../schedule.js'

export function remaining(run){
  return run.original.stops.filter(s=>!run.done.some(d=>d.id===s.id))
}

export function remainingVisit(run,start,requested){
  const finish=requested??(run.plan.rows[0].end+Math.max(0,run.paused?start-run.paused:0))
  return Math.max(1,Math.ceil((finish-start)/minute))
}

export function completionPosition(run,store,type){
  return type==='skip'&&!run.arrived?run.draft.origin:{lat:store.lat,lon:store.lon,name:store.name,zone:store.zone}
}
