import {$,escape as esc,decorate} from '../ui.js'
import {clock,minute} from '../schedule.js'
import {duration} from '../progress.js'
import {navigation} from '../routing.js'
import {showMap} from './map.js'
import {transports} from './controls.js'
import {hoursSource} from '../hours-source.js'
import {conflictTitle,conflictMessage} from './messages.js'

export const colors=['#6941ed','#047e74','#c45015','#1265bd']
export const zoneOf=p=>p?.zone||Intl.DateTimeFormat().resolvedOptions().timeZone
export const format=(t,p,start)=>{
  const zone=zoneOf(p)
  const day=n=>new Date(n).toLocaleDateString('fr-FR',{timeZone:zone,day:'numeric',month:'short'})
  return clock(t,zone)+(day(t)===day(start)?'':' · '+day(t))
}
const minutes=n=>duration(n*minute)
const button=(id,label,style='secondary')=>'<button id="'+id+'" class="'+style+'">'+label+'</button>'
const gps=(from,to,mode)=>'<a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(navigation(from,to,mode))+'">Itinéraire</a>'

export function timeline(run,events){
  const {plan,draft,start,distances,running,paused,arrived}=run
  const stores=draft.stops
  let previous=stores.length,meters=0,travel=plan.last,visits=0,wait=0
  const dest=draft.returnHome?draft.origin:draft.endPoint
  const endIndex=draft.returnHome?stores.length:stores.length+1
  const stamp=(time,p)=>format(time,p,start)
  const rows=plan.rows.map((row,i)=>{
    const p=stores[row.index],before=stores[previous]||draft.origin
    const length=distances[previous][row.index]
    meters+=length
    travel+=row.travel
    visits+=row.duration
    wait+=row.wait
    previous=row.index
    const times=row.maximum!=null?
      'Minimum '+minutes(row.minimum)+' · Maximum individuel '+minutes(row.maximum):row.minimum!=null?'Minimum '+minutes(row.minimum)+' · Sans maximum':'Durée fixe'
    return `<article id="leg${i+1}" class="leg card" style="--segment:${colors[i%4]}">
      <small>${duration(row.travel)} · ${(length/1000).toFixed(2)} km${row.wait?' · Attente '+duration(row.wait):''}</small>
      <button class="stopTitle" data-zoom="${i}"><span>${i+1}</span>${esc(p.name)} <b>${p.priority}/10</b></button>
      <small>${esc(p.label)} · ${esc(zoneOf(p))}</small>
      <div class="numbers"><span>Arrivée<b>${stamp(row.arrival,p)}</b></span><span>Visite<b>${minutes(row.duration)}</b></span><span>Départ<b>${stamp(row.end,p)}</b></span></div>
      <p>${times}${row.unbounded?'':' · Sortie limite <b>'+stamp(row.deadline,p)+'</b>'}</p>
      <small>${esc(hoursSource(p))} · ${!row.continuous?'Fermeture '+stamp(row.limit+draft.safety*minute,p):'Ouvert en continu'}${row.unbounded?'':' · '+Math.floor((row.deadline-row.end)/minute)+' min de marge'}</small>
      <div class="pair">${gps(before,p,draft.mode)}<button class="secondary" data-change="${row.index}">Ajuster</button></div>
    </article>`
  }).join('')
  if(dest)meters+=distances[previous][endIndex]||0
  const missing=plan.excluded.map(({index,reason})=>{
    const p=stores[index]
    return `<div class="choice"><strong>${esc(p.name)} · ${p.priority}/10</strong><small>${esc(reason)}</small><button data-change="${index}">Modifier</button></div>`
  }).join('')
  const feasible=plan.rows.length&&!plan.conflict
  const title=plan.conflict?conflictTitle(plan):running?'Parcours en cours':'Ton parcours'
  const first=stores[plan.rows[0]?.index]
  const end=dest||stores[previous]
  const box=$('planner')
  box.innerHTML=`<div class="between"><h1>${title}</h1>${button('sharePlan','Partager','link')}</div>
    <div class="card panel">
      <div class="between"><h2>${esc(draft.name)}</h2><strong>${plan.rows.length} / ${stores.length} visites</strong></div>
      <small>${transports[draft.mode]} · ${plan.exact?'Optimum vérifié pour les durées minimales':'Meilleur ordre trouvé · estimation'} · ${(meters/1000).toFixed(1)} km</small>
      ${plan.finish!=null?`<div class="numbers"><span>Trajets<b>${duration(travel)}</b></span><span>Visites<b>${minutes(visits)}</b></span><span>Fin<b>${stamp(plan.finish,end)}</b></span></div>
      <small>Durée totale ${duration(plan.finish-start)} · Attente ${wait?duration(wait):'0 min'} · Marge de sécurité ${draft.safety} min</small>`:''}
      ${run.archived?'<p class="notice">Résultat enregistré le '+new Date(run.storedAt).toLocaleString('fr-FR')+' · horaires et trajets à actualiser avant le départ.</p>':''}
      <p class="notice">${plan.conflict?conflictMessage(plan):!first?'Aucune étape réalisable. Vérifie les horaires et le temps de visite.':plan.excluded.length?'Vérifie les étapes écartées avant de partir.':'Toutes les étapes sont réalisables.'}</p>
      ${!running&&feasible?button('launch','Lancer le parcours','primary'):''}
      <div class="pair">${button('modify','Modifier')}${button('again','Recalculer')}</div>
      <small id="liveError" role="status"></small>
    </div>
    ${running&&first?`<section class="card panel live">
      <small>Étape en cours · ${run.done.length} terminée(s)</small>
      <h2>${esc(first.name)}</h2>
      <div class="liveDial" id="liveDial"><div><small>${paused?'En pause':arrived?(plan.rows[0].unbounded?'Avant le départ prévu':'Avant le départ limite'):'Avant l’arrivée prévue'}</small><strong id="remaining" role="timer"></strong></div></div>
      <p id="warning" role="status"></p>
      <button class="primary" id="advance">${paused?'Reprendre':arrived?'J’ai terminé':'Je suis arrivé'}</button>
      ${paused?'':'<div class="pair">'+button('delay',arrived?'Rester 5 min de plus':'5 min de retard')+button('skip','Passer')+'</div>'+button('pause','Mettre en pause','link')}
      ${button('relocate','Actualiser ma position','link')}
    </section>`:''}
    ${missing?'<section class="card panel"><h2>Étapes écartées</h2>'+missing+'</section>':''}
    ${first?`<section class="planMap card"><div id="routeMap"></div><button id="bigMap" aria-label="Agrandir ou réduire"><i data-icon="Maximize2"></i></button></section>
    <small id="pathMessage"></small>
    <h2>Départ à ${stamp(start,draft.origin)}</h2>
    <p>${esc(draft.origin.name)} · Heures locales</p>
    <div class="timeline">${rows}</div>
    ${dest?'<div class="card panel"><h2>Arrivée à '+stamp(plan.finish,dest)+'</h2>'+esc(dest.name)+' · '+duration(plan.last)+gps(stores[previous],dest,draft.mode)+'</div>':''}
    <small>Les maximums individuels supposent les autres visites à leur durée recommandée.</small>`:''}
    ${run.done.length?'<h2>Étapes passées</h2>'+run.done.map(x=>'<p>'+esc(x.name)+' · '+(x.skipped?'Passée':'Visitée')+'</p>').join(''):''}
    ${running?button('finish','Terminer le parcours','secondary'):button('saveResult','Enregistrer le parcours')}
    <div id="planStatus" role="status"></div>`
  decorate(box)
  for(const [id,fn] of Object.entries(events))if($(id))$(id).onclick=fn
  box.querySelectorAll('[data-change]').forEach(btn=>btn.onclick=()=>events.change(+btn.dataset.change))
  if(first)showMap($('routeMap'),run)
}

let warned=''
let overdue=''
export function monitor(run,prefs){
  if(!run?.running||!run.plan.rows.length)return
  const first=run.plan.rows[0]
  const now=run.paused||Date.now()
  const deadline=run.arrived?(first.unbounded?first.end:first.deadline):first.arrival
  const seconds=Math.ceil(Math.abs(deadline-now)/1000)
  const timer=$('remaining')
  if(timer)timer.textContent=(now>deadline?'+ ':'')+Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s'
  const remaining=first.deadline-now-(run.arrived?0:first.duration*minute)
  const warning=first.unbounded?'Ouvert en continu · départ prévu à '+format(first.end,run.draft.stops[first.index],run.start):remaining<0?'Retard sur le parcours. Recalcule les étapes restantes.':remaining<=5*minute?'Départ imminent · '+Math.ceil(remaining/minute)+' min de marge.':'Départ limite à '+format(first.deadline,run.draft.stops[first.index],run.start)
  if($('warning'))$('warning').textContent=warning
  $('liveDial')?.style.setProperty('--progress',Math.max(0,Math.min(100,100*(now-(run.arrived||run.start))/Math.max(1,deadline-(run.arrived||run.start))))+'%')
  const current=run.draft.stops[first.index]
  const currentKey=current.id+'-'+first.end
  if(!run.paused && run.arrived && now>=first.end+15*minute && overdue!==currentKey && !$('planner').hidden){
    overdue=currentKey
    document.dispatchEvent(new CustomEvent('tripOverdue',{detail:currentKey}))
  }
  const id=run.start+'-'+first.index+'-'+(remaining<0?'late':'soon')
  if(!run.paused && remaining<=5*minute && warned!==id){
    warned=id
    if(prefs.alerts){
      navigator.vibrate?.([180,80,180])
      if(globalThis.Notification?.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification('ClosingSoon',{body:warning,tag:'trip'})).catch(()=>{})
    }
  }
}
