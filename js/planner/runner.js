import {archive,readTrip,deleteTrip} from '../core/offline.js'
import {navigation} from '../routing.js'
import {$,modal,close,toast,choice,share,load,save,escape as esc} from '../ui.js'
import {prefs,plans,coordinates,match,fresh,step,validatePlan} from '../core/storage.js'
import {navigate} from '../core/navigation.js'
import {minute,schedule} from '../schedule.js'
import {locate} from '../geolocation.js'
import {formView} from './form.js'
import {cleanMap} from './map.js'
import {timeline,monitor} from './timeline.js'
import {matrixFor,prepare} from './matrix.js'
import {editStep} from './controls.js'

function restoreContinuousLimits(saved){
  if(!saved?.plan?.rows)return saved
  for(const row of saved.plan.rows){
    if(row.limit==null){
      row.limit=saved.until??Number.MAX_SAFE_INTEGER
      row.continuous=true
    }
  }
  return saved
}

let draft=load('draft',null)||fresh()
let run=restoreContinuousLimits(load('active',null))
function usesLaterOpening(saved){
  if(saved.departure!=null)return false
  const nextDay=new Date(saved.start).setHours(24,0,0,0)
  return saved.plan.rows.some(row=>{
    if(row.start<nextDay)return false
    if(row.wait>0)return true
    try{
      return !schedule(saved.draft.stops[row.index],saved.start).slots.some(slot=>slot.start<nextDay && slot.end>=row.end)
    }catch{return true}
  })
}
if(run && usesLaterOpening(run)){
  draft={...run.original,stops:remaining(run),origin:run.draft.origin,done:run.done,start:run.start,until:null}
  save('draft',draft)
  run=null
  save('active',null)
  toast('Ancien parcours sur plusieurs jours. Vérifie le départ et relance le calcul.')
}
let last,controller
const persist=()=>save('draft',draft)
const stash=()=>save('active',run)
const visible=()=>!$('planner').hidden
const workerURL=new URL('./vendor/worker.js',location.href)
function solve(task,signal,notify){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(workerURL)
    signal.addEventListener('abort',()=>{
      worker.terminate()
      reject(Error('Calcul annulé'))
    },{once:true})
    worker.onerror=()=>{
      worker.terminate()
      reject(Error('Calcul indisponible. Recharge la page.'))
    }
    worker.onmessage=({data})=>{
      if(data.progress)return notify('Optimisation · '+data.progress.visited+' visites trouvées…')
      worker.terminate()
      if(data.error)reject(Error(data.error))
      else resolve(data.result)
    }
    worker.postMessage(task)
  })
}

export function clearView(){
  controller?.abort()
  cleanMap()
}
function rerender(){
  if(!visible())navigate('planner')
  else renderPlanner()
}
function update(fields){
  Object.assign(draft,fields)
  persist()
  rerender()
}
function safeCopy(plan){
  const copy=structuredClone(plan)
  if(copy.origin?.accuracy!=null)copy.origin=null
  delete copy.done
  delete copy.savedId
  return copy
}
function savePlan(){
  const p=last?.original||draft
  try{validatePlan(p)}catch(e){return toast(e.message)}
  if(!p.stops.length)return toast('Ajoute un magasin.')
  const title=prompt('Nom du parcours',p.name)?.trim()
  if(!title)return
  p.name=title
  p.savedId??=crypto.randomUUID()
  const index=plans.findIndex(item=>item.savedId===p.savedId)
  const copy=structuredClone(p)
  if(index<0)plans.push(copy)
  else plans[index]=copy
  save('plans',plans)
  if(last){last.original.savedId=p.savedId;archive(last)}
  if(!last||!last.running)draft=p
  persist()
  rerender()
  toast('Parcours enregistré')
}
function sharePlan(){
  const copy=safeCopy(last?.original||draft)
  try{validatePlan(copy)}catch(e){return toast(e.message)}
  if(confirm('Les magasins, horaires et adresses saisies seront visibles dans le lien. Partager ce parcours ?'))share(copy.name,{plan:copy})
}

function replace(p){
  if((run||draft.stops.length)&&!confirm('Remplacer le parcours actuel et sa progression ?'))return
  clearView()
  run=last=null
  stash()
  draft=structuredClone(p)
  persist()
  close()
  rerender()
}
export function openPlan(p){
  const menu=modal(p.name)
  choice(menu,'Ouvrir',p.stops.length+' magasins',()=>replace(p))
  if(p.savedId)choice(menu,'Consulter le dernier résultat','Disponible hors connexion',async()=>{
    try{
      const cached=await readTrip(p.savedId)
      if(!cached)return toast('Aucun résultat enregistré pour ce parcours.')
      if(usesLaterOpening(cached)){
        close()
        return toast('Ancien résultat sur plusieurs jours. Ouvre le parcours pour le recalculer sur une journée.')
      }
      if((run||draft.stops.length)&&!confirm('Remplacer le parcours actuel et sa progression ?'))return
      run=null
      stash()
      draft=structuredClone(p)
      last=restoreContinuousLimits(cached)
      last.running=false
      last.archived=true
      persist()
      close()
      rerender()
    }catch{toast('Lecture du parcours indisponible.')}
  })
  choice(menu,'Dupliquer','Réutiliser avec un départ immédiat',()=>replace({...p,savedId:null,start:null,departure:null,until:null,name:p.name+' · copie'}))
  choice(menu,'Renommer',p.name,()=>{
    const name=prompt('Nom',p.name)?.trim()
    if(name){p.name=name;save('plans',plans);close();dispatchEvent(new Event('hashchange'))}
  })
  choice(menu,'Partager','Les adresses saisies sont incluses',()=>share(p.name,{plan:safeCopy(p)}))
  choice(menu,'Supprimer','Retirer de la bibliothèque',()=>{
    if(!confirm('Supprimer ce parcours enregistré ?'))return
    deleteTrip(p.savedId)
    plans.splice(plans.indexOf(p),1)
    save('plans',plans)
    close()
    dispatchEvent(new Event('hashchange'))
  })
}

function remaining(run){
  return run.original.stops.filter(s=>!run.done.some(d=>d.id===s.id))
}

export function addSteps(rows){
  if(run && !confirm('Ajouter aux visites restantes et recalculer le parcours ?'))return
  const proposed=structuredClone(run?.original||draft)
  const messages=[]
  for(const p of rows){
    if(p.demo){messages.push('Choisis un commerce réel pour planifier.');continue}
    if(!coordinates(p)){messages.push('Adresse à préciser');continue}
    if(proposed.stops.some(q=>match(q,p))){messages.push('Déjà présent');continue}
    if(proposed.stops.length>=50){messages.push('Limite de 50 étapes');break}
    proposed.stops.push(step(p))
  }
  if(messages.length)toast(messages.join(' · '))
  if(proposed.stops.length===(run?.original||draft).stops.length)return
  if(run){
    navigate('planner')
    setTimeout(()=>recalculate({original:proposed}),0)
    return
  }
  last=null
  update(proposed)
}

function moveToDraft(){
  draft=run?{...run.draft,start:null,departure:run.departure??run.start,done:run.done}:draft
  run=last=null
  stash()
  persist()
  renderPlanner()
}
function cancel(){
  controller?.abort()
  controller=null
  renderPlanner()
}

async function compute(original,changes={}){
  controller?.abort()
  const current=controller=new AbortController()
  const signal=current.signal
  const status=$('planStatus')
  const notify=msg=>{
    status.innerHTML='<progress aria-label="Calcul du parcours"></progress><p>'+esc(msg)+'</p><button class="secondary" id="cancel">Annuler le calcul</button>'
    $('cancel').onclick=cancel
  }
  notify('Vérification des créneaux…')
  const box=$('planner')
  for(const child of box.children)if(child!==status)child.inert=true
  try{
    validatePlan(original)
    const running=!!changes.running
    const done=changes.done||(running?run?.done:null)||original.done||[]
    const next={...original,stops:remaining({original,done}),origin:changes.origin||original.origin}
    if(next.returnHome && running){
      next.endPoint=original.origin
      next.returnHome=false
    }
    if(!next.stops.length)throw Error('Ajoute au moins une étape.')
    const start=changes.start||Math.max(Date.now(),next.start||0)
    const departure=Math.min(start,last?.departure??last?.start??next.departure??next.start??start)
    const {points,task}=prepare(next,start,departure)
    if(last && !changes.running && !navigator.onLine)notify('Consultation des durées locales…')
    notify('Durées entre les étapes…')
    const {matrix,distances}=await matrixFor(points,next.mode,signal,notify)
    signal.throwIfAborted()
    // On site, keep the current store first. The route starts here and
    // includes the remaining visit time, even after a pause or a delay.
    const locked=changes.lock??(!changes.done&&!changes.origin && run?.arrived?run.draft.stops[run.plan.rows[0].index].id:null)
    let costs=matrix
    if(locked){
      const index=next.stops.findIndex(p=>p.id===locked)
      const current=run.plan.rows[0]
      if(index<0)throw Error('Étape introuvable.')
      const stop=task.stops[index]
      const requested=changes.finish??(current.end+Math.max(0,run.paused?start-run.paused:0))
      const left=Math.max(1,Math.ceil((requested-start)/minute))
      const slot=stop.slots.find(s=>s.start<=start && s.end>=start+left*minute+task.safety*minute)
      if(!slot)throw Error('Le créneau ne permet plus cette visite. Termine ou passe cette étape.')
      Object.assign(stop,{auto:false,duration:left,slots:[slot]})
      costs=matrix.slice()
      costs[task.stops.length]=task.stops.map((_,i)=>i===index?0:null)
      if(task.destination!=null)costs[task.stops.length][task.destination]=matrix[index][task.destination]
      task.first=index
    }
    const plan=await solve({...task,matrix:costs},signal,notify)
    signal.throwIfAborted()
    if(locked && next.stops[plan.rows[0]?.index]?.id!==locked)throw Error('La prolongation est incompatible avec le parcours.')
    const proposal={departure,draft:next,original,plan,distances,start,running,done,arrived:locked?start:null,paused:null,until:task.until}
    if(running){
      const dropped=run?.plan.rows.map(r=>run.draft.stops[r.index]).filter(p=>!done.some(d=>d.id===p.id)&&!plan.rows.some(r=>next.stops[r.index].id===p.id))||[]
      const added=plan.rows.map(r=>next.stops[r.index]).filter(p=>!run?.plan.rows.some(r=>run.draft.stops[r.index].id===p.id))
      const report=[dropped.length?'Étapes retirées · '+dropped.map(p=>p.name).join(', '):'',added.length?'Réintégration · '+added.map(p=>p.name).join(', '):'',plan.conflict?'Une étape obligatoire est compromise.':''].filter(Boolean).join('\n')
      if(report && !confirm(report+'\nAfficher cette proposition ?'))return
      proposal.running=!!plan.rows.length&&!plan.conflict
      if(!proposal.running){
        proposal.recovery=true
        toast('Modifie tes contraintes pour poursuivre.')
      }
      run=proposal
      stash()
    }
    last=proposal
    archive(proposal)
    persist()
  }catch(error){
    if(!signal.aborted)toast(error.message)
  }finally{
    if(!signal.aborted){
      controller=null
      renderPlanner()
      window.scrollTo(0,0)
    }
  }
}
function recalculate(changes={}){
  if(!run)return compute(structuredClone(draft))
  const original=structuredClone(changes.original||run.original)
  if(run.arrived && !changes.done && !changes.origin){
    const first=run.plan.rows[0]
    const shop=run.draft.stops[first.index]
    changes.lock=shop.id
    changes.origin=shop
    const changed=original.stops.find(s=>s.id===shop.id)
    if(changed && changed.duration!==shop.duration)changes.finish=run.arrived+changed.duration*minute
  }
  return compute(original,{running:true,origin:run.draft.origin,...changes})
}

function action(type){
  const first=run.plan.rows[0]
  const store=run.draft.stops[first.index]
  const time=Date.now()
  if(type==='pause'){
    run.paused=time
    stash()
    renderPlanner()
    return
  }
  if(type==='arrive'){
    run.arrived=time
    stash()
    renderPlanner()
    return
  }
  if(type==='skip'&&!confirm('Passer '+store.name+(store.priority===10?' malgré la priorité obligatoire':'')+' ?'))return
  const origin={lat:store.lat,lon:store.lon,name:store.name,zone:store.zone}
  const done=run.done.concat({id:store.id,name:store.name,at:time,skipped:type==='skip'})
  if(!run.plan.rows.slice(1).length && !remaining({...run,done}).some(shop=>!run.plan.excluded.some(x=>run.draft.stops[x.index].id===shop.id)))return finish(done)
  recalculate({done,origin:type==='skip'&&!run.arrived?run.draft.origin:origin,start:time})
}

function finish(done){
  const end=run.draft.returnHome?run.original.origin:run.draft.endPoint
  const box=modal('Fin du parcours','<p id="finished"></p>')
  $('finished').textContent=done.filter(s=>!s.skipped).length+' visite(s) terminée(s) · '+done.filter(s=>s.skipped).length+' passée(s).'
  if(end){
    const from=run.draft.stops[run.plan.rows[0].index]
    const a=document.createElement('a')
    a.className='secondary'
    a.href=navigation(from,end,run.draft.mode)
    a.target='_blank'
    a.rel='noopener'
    a.textContent='Itinéraire vers '+end.name
    box.append(a)
  }
  choice(box,'Terminer et revenir à l’accueil','Le suivi sera arrêté.',()=>{
    run=last=null
    draft=fresh()
    stash()
    persist()
    close()
    navigate('home')
  })
}

function extend(){
  const first=run.plan.rows[0]
  const store=run.draft.stops[first.index]
  const now=Date.now()
  const finish=Math.max(now,first.end)+5*minute
  if(finish>first.limit){
    toast('La prolongation dépasse la fermeture avec marge. Réduis la marge ou termine la visite.')
    return
  }
  recalculate({lock:store.id,finish,start:now,origin:store})
}

function events(){
  return {
    modify:moveToDraft,sharePlan,saveResult:savePlan,
    again:()=>recalculate(),
    launch:()=>{
      if(last.plan.excluded.length && !confirm('Valider les étapes écartées ?'))return
      recalculateLaunch()
    },
    change:i=>{
      const item=last.draft.stops[i]
      editStep(item,updated=>{
        const original=structuredClone(last.original)
        original.stops=original.stops.map(p=>p.id===item.id?updated:p)
        if(run)recalculate({original})
        else{draft=original;persist();compute(draft)}
      })
    },
    advance:()=>{
      if(run.paused)return recalculate({start:Date.now()})
      action(run.arrived?'done':'arrive')
    },
    skip:()=>action('skip'),pause:()=>action('pause'),delay:extend,
    finish:()=>finish(run.done),
    relocate:async()=>{
      try{
        const point=await locate()
        if(run && visible())recalculate({origin:{...point,name:'Position actualisée'},start:Date.now()})
      }catch(e){toast(e.message)}
    }
  }
}

function recalculateLaunch(){
  if(!navigator.onLine && Date.now()-last.start>minute){
    toast('Reconnecte-toi pour actualiser les durées avant le départ.')
    return
  }
  if(last.start>Date.now()+minute && !confirm('Le départ est programmé. Lancer dès maintenant ?'))return
  const original={...last.original,start:null}
  const remainingTime=Date.now()-last.start
  if(Math.abs(remainingTime)>minute||last.plan.slack<remainingTime){
    compute(original,{running:true,start:Date.now()})
  }else{
    run=last
    run.running=true
    run.original=original
    stash()
    renderPlanner()
    window.scrollTo(0,0)
  }
}

export function renderPlanner(){
  cleanMap()
  if(run)last=run
  if(last){
    timeline(last,events())
    monitor(run,prefs)
    return
  }
  formView(draft,{
    persist,render:renderPlanner,update,add:addSteps,open:openPlan,
    save:savePlan,share:sharePlan,reset:()=>replace(fresh()),
    calculate:()=>compute(structuredClone(draft))
  })
}
export function pulse(){monitor(run,prefs)}
export function importTrip(p){replace(validatePlan(p))}
document.addEventListener('tripOverdue',()=>{
  if(run?.running && !controller && visible()){
    toast('Retard détecté. Recalcul des étapes restantes…')
    recalculate({start:Date.now()})
  }
})
document.addEventListener('traceReady',e=>{if(e.detail===run)stash();else archive(e.detail)})
