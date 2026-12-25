import OpeningHours from 'opening_hours'
import {TZDate} from '@date-fns/tz'

export const days = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche']
export const codes = ['Mo','Tu','We','Th','Fr','Sa','Su']
export const minute = 60000
export const pad = n => String(n).padStart(2,'0')

export let twelve=false
export function formatClock(enabled){twelve=enabled}
export function clock(time, zone,raw=false) {
  const d = new TZDate(+time,zone)
  const hour=d.getHours()
  if(twelve && !raw)return (hour%12||12)+':'+pad(d.getMinutes())+(hour<12?' AM':' PM')
  return pad(hour)+':'+pad(d.getMinutes())
}

// opening_hours reads local calendar fields. Convert its wall times back to instants in the store's zone.
function instant(d,zone){
  return +new TZDate(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds(),zone)
}

export function schedule(store, now){
  const zone = store.zone
  const local = new TZDate(+now,zone)
  const day = offset => new Date(local.getFullYear(),local.getMonth(),local.getDate()+offset)
  const oh = new OpeningHours(store.hours,store)
  const slots = []
  for (const [from,to,unknown] of oh.getOpenIntervals(day(-8),day(16))){
    if(unknown) throw Error('Horaires incertains')
    const start = instant(from,zone)
    const end = instant(to,zone)
    if(slots.at(-1)?.end === start) slots.at(-1).end = end
    else if(end>start) slots.push({start,end})
  }
  const week = Array.from({length:7},(_,i)=>{
    const start = instant(day(i),zone), end = instant(day(i+1),zone)
    const ranges = slots.filter(s=>s.start<end && s.end>start).map(s=>{
      if(s.start<=start && s.end>=end) return '24 h/24'
      return clock(Math.max(s.start,start),zone)+' – '+(s.end>=end?'24:00':clock(s.end,zone))
    })
    return {name:days[(local.getDay()+6+i)%7],hours:ranges.join(' · ') || 'Fermé'}
  })
  return {slots,week,zone,limit:instant(day(16),zone)}
}

export function status(plan,now){
  const slot = plan.slots.find(s=>s.end>now)
  if(!slot || slot.start>now) return {open:false,next:slot?.start}
  if(slot.end===plan.limit) return {open:true,continuous:true}
  return {...slot,open:true,remaining:slot.end-now,fraction:(now-slot.start)/(slot.end-slot.start)}
}

export function predict(now,end,travel,wanted){
  const arrival = now+travel
  const available = end-arrival
  const margin = available-wanted
  let verdict = 'Tu as largement le temps !'
  if(available<=0) verdict = 'Tu arriveras trop tard'
  else if(margin<0) verdict = 'Temps sur place insuffisant'
  else if(margin<10*minute) verdict = 'Pars maintenant !'
  else if(margin<=30*minute) verdict = 'Tu as encore le temps'
  return {arrival,available,margin,deadline:end-travel-wanted,verdict}
}

// Additional rules preserve the previous day's overnight interval.
export function weeklyHours(rows){
  const rules=[]
  rows.forEach((pairs,index)=>{
    const intervals=pairs.map(([start,end])=>{
      if(start===end && start!=='00:00') throw Error('Heures identiques')
      return start+'-'+(end==='00:00'?'24:00':end)
    })
    if(intervals.length) rules.push(codes[index]+' '+intervals.join(','))
  })
  return rules.join(', ') || 'off'
}
