import {$} from './ui.js'
import {minute,pad,clock,status,predict} from './schedule.js'

export const duration = ms=>{
  const n=Math.floor(ms/minute)
  if(n<1) return '< 1 min'
  return n>=60 ? Math.floor(n/60)+' h '+pad(n%60) : n+' min'
}

function countdown(ms){
  const seconds=Math.ceil(ms/1000)
  const values=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
  $('count').innerHTML=values.map((n,i)=>pad(n)+'<span>'+['h','min','s'][i]+'</span>').join(' ')
}

export function paint(plan,zone,now,route){
  const state=plan && status(plan,now)
  const {open,next,start,end,remaining,fraction,continuous}=state || {}
  const color=!open?'gray':remaining<15*minute?'red':remaining<60*minute?'orange':'green'
  $('status').className=color
  $('status').textContent=!plan?'Horaires inconnus':!open?'Fermé':remaining<60*minute?'Ferme bientôt':'Ouvert'
  $('line').hidden=!end
  $('dial').classList.toggle('running',Boolean(end))
  $('percent').hidden=!end
  $('count').classList.toggle('message',!end && !next)
  $('caption').textContent=end?'Fermeture dans':next?'Ouverture dans':''
  $('legend').textContent=''
  if(end||next) countdown((end||next)-now)
  else $('count').textContent=continuous?'Ouvert en continu':plan?'Fermé':'Renseigne les horaires'
  if(next) $('legend').textContent='Réouverture '+new Date(next).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:zone})+' à '+clock(next,zone)
  if(end){
    $('opening').textContent=clock(start,zone)
    $('closing').textContent=clock(end,zone)
    $('percent').textContent=Math.floor(fraction*100)+' % écoulés'
    $('hero').style.setProperty('--color',color==='green'?'var(--purple)':'var(--'+color+')')
    $('hero').style.setProperty('--angle',fraction*360+'deg')
    $('hero').style.setProperty('--elapsed',fraction*100+'%')
    $('track').style.setProperty('--trip',route?route.duration*100000/(end-start)+'%':'0%')
    $('track').style.setProperty('--visit',route?+$('wanted').value*minute*100/(end-start)+'%':'0%')
  }
  $('details').hidden=!route
  if(!route) return
  const wanted=+$('wanted').value*minute
  const trip=Math.ceil(route.duration)*1000
  const result=predict(now,end,trip,wanted)
  const localDay=time=>new Date(time).toLocaleDateString('fr-FR',{timeZone:zone})
  const stamp=time=>clock(time,zone)+(localDay(time)===localDay(now)?'':' ('+localDay(time)+')')
  const rows=[['Arrivée estimée',stamp(result.arrival)]]
  if(end){
    rows.push(['Temps sur place',result.available>0?duration(result.available):'0 min'])
    rows.push(['Départ limite',result.margin<0?'Dépassé':stamp(result.deadline)])
    $('legend').innerHTML='<span>Trajet</span><span>Sur place</span><span>Marge</span>'
  }
  $('summary').innerHTML=rows.map(([name,value])=>'<div class="between">'+name+'<b>'+value+'</b></div>').join('')
  $('verdict').className=!end?'gray':result.margin<0?'red':result.margin<10*minute?'orange':result.margin<=30*minute?'yellow':'green'
  $('verdict').textContent=end?result.verdict:continuous?'Ouvert en continu':open===false?'Magasin fermé':'Horaires à compléter'
}
