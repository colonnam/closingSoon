import test from 'node:test'
import assert from 'node:assert/strict'
import {optimize} from '../js/planner/optimizer.js'
import {minute as m,simulate,minima} from '../js/planner/simulator.js'
import {prepare} from '../js/planner/matrix.js'
import {conflictTitle,conflictMessage} from '../js/planner/messages.js'

function scenario(n){
  const stops=Array.from({length:n},()=>({priority:5,duration:10,slots:[{start:0,end:240*m}]}))
  const matrix=Array.from({length:n+1},(_,i)=>stops.concat(null).map((_,j)=>i===j?0:5*m))
  return {stops,matrix,start:0,until:240*m,safety:0}
}
test('les messages distinguent recherche exhaustive et résultat approché',()=>{
  for(const n of [8,15,50]){
    const p=scenario(n)
    for(const stop of p.stops){stop.priority=10;stop.slots=[]}
    const result=optimize(p)
    assert(result.conflict)
    assert.equal(result.exact,n<=15)
    assert.match(conflictTitle(result),/Contraintes incompatibles|Solution complète introuvable/)
    assert.match(conflictMessage(result),result.exact?/en conflit/:/temps de calcul/)
  }
  assert.match(conflictMessage({exact:false}),/Aucune solution.*trouvée/)
})
test('C ferme en premier à 18 h, la meilleure visite suivante est B',()=>{
  const p=scenario(3)
  p.matrix=[[0,8,12,6],[8,0,7,10],[12,7,0,15],[5,12,15,0]].map(r=>r.map(t=>t*m))
  p.stops.forEach((s,i)=>{
    s.slots[0].end=[120,180,60][i]*m
    s.duration=[30,20,15][i]
    s.priority=[8,5,10][i]
  })
  const r=optimize(p)
  assert.deepEqual(r.rows.map(x=>x.index),[2,1,0])
  assert.equal(r.finish,95*m)
  assert(r.exact)
})
test('un obligatoire incompatible doit être signalé, priorité stricte et ordre manuel',()=>{
  const p=scenario(4)
  p.until=45*m
  Object.assign(p.stops[0],{priority:9,duration:35})
  assert.deepEqual(optimize(p).rows.map(r=>r.index),[0])
  p.stops[1].priority=p.stops[0].priority=10
  assert(optimize(p).conflict)
  p.stops[0].duration=10
  p.stops[1].slots[0].end=15*m
  assert(!optimize(p).conflict)
  p.manual=true
  assert(optimize(p).conflict)
})
test('créneaux, attente, retour, marge et trajet inaccessible',()=>{
  const p=scenario(2)
  p.stops[0].slots=[{start:0,end:15*m},{start:60*m,end:125*m}]
  p.stops[1].slots=[]
  p.safety=5
  p.matrix[2][1]=null
  p.destination=2
  p.until=75*m
  const r=optimize(p)
  assert.equal(r.rows[0].wait,55*m)
  assert.equal(r.finish,p.until)
  p.until--
  assert.equal(optimize(p).rows.length,0)
})
test('durées automatiques conjointes et maximum indépendant',()=>{
  const p=scenario(3)
  p.until=95*m
  p.stops.forEach(s=>Object.assign(s,{auto:true,min:5}))
  p.stops[0].priority=10
  p.stops[2].max=12
  const r=optimize(p)
  const durations=[]
  for(const row of r.rows)durations[row.index]=row.duration
  assert(durations[0]>durations[1])
  assert.equal(durations[2],12)
  assert.equal(r.finish,p.until)
  assert(simulate(p,r.rows.map(r=>r.index),durations))
  assert.equal(r.rows.at(-1).deadline,p.until)
})
test('durée de calcul et accès à un résultat pour les grands ensembles',()=>{
  for(const n of [5,8,15,18]){
    const p=scenario(n)
    const begin=performance.now()
    const result=optimize(p)
    const ms=performance.now()-begin
    console.log(n,ms.toFixed(2),'ms',result.iterations,'ordres partiels')
    assert(ms<(n===5?200:n===8?1000:3000))
    assert.equal(result.rows.length,Math.min(n,16))
    assert.equal(result.exact,n<=8?true:result.exact)
  }
})
test('les horaires absents et les priorités obligatoires restent explicites',()=>{
  const p=scenario(2)
  p.stops[1].slots=[]
  p.stops[1].priority=10
  assert.equal(optimize(p).conflict,true)
  p.stops[1].priority=1
  p.matrix[2][1]=p.matrix[0][1]=null
  assert.equal(optimize(p).excluded.length,1)
  assert.deepEqual(minima(p),[10,10])
})

test('à priorité égale, le trajet et l’attente priment sur la durée de visite',()=>{
  const p=scenario(2)
  p.until=65*m
  p.stops[0].duration=50
  p.stops[1].duration=5
  p.matrix[2][0]=5*m
  p.matrix[2][1]=10*m
  p.matrix[0][1]=p.matrix[1][0]=30*m
  const result=optimize(p)
  assert.deepEqual(result.rows.map(row=>row.index),[0])
})

test('un créneau de nuit reste valable après minuit, sans attendre la prochaine ouverture',()=>{
  const start=+new Date(2026,2,2,23,30)
  const shop={name:'Nuit',lat:48.85,lon:2.35,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,hours:'Mo 22:00-02:00',priority:10,duration:40,min:5,auto:false}
  const draft={origin:{name:'Départ',lat:48.85,lon:2.35,zone:'Europe/Paris'},stops:[shop],safety:0,returnHome:false}
  const {task}=prepare(draft,start)
  task.matrix=[[0,0],[0,0]]
  assert.equal(optimize(task).finish,start+40*m)
  task.stops[0].duration=150
  task.destination=1
  task.matrix[0][1]=10*m
  assert.equal(optimize(task).finish,start+160*m)
  task.until=start+155*m
  assert.equal(optimize(task).conflict,true)
  const late=prepare(draft,start+60*m,start).task
  late.matrix=task.matrix
  assert.equal(optimize(late).finish,start+100*m)
  shop.hours='Tu 09:00-17:00'
  assert.equal(prepare(draft,start+60*m,start).task.stops[0].slots.length,0)
})

test('à 17 h, C reste le jour même en automatique ou déclenche un conflit',()=>{
  const start=+new Date(2026,2,2,17)
  const stops=[19,20,18].map((h,i)=>({
    name:'ABC'[i],zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    hours:'Mo-Su 09:00-'+h+':00',priority:i===2?10:5,auto:i===2,min:5,duration:15
  }))
  const {task}=prepare({stops,safety:5},start)
  task.matrix=[[0,5,10,5],[5,0,5,10],[10,5,0,15],[5,10,15,0]].map(row=>row.map(t=>t*m))
  const result=optimize(task)
  assert.equal(result.rows.length,3)
  assert.equal(result.rows.find(row=>row.index===2).end,start+55*m)
  task.stops[2].min=45
  assert.equal(optimize(task).conflict,true)
  task.stops[2].priority=1
  assert.deepEqual(optimize(task).excluded.map(x=>x.index),[2])
})

test('à 1 h 49 la brasserie ferme à 2 h, sans report au service de 6 h',()=>{
  const departure=Date.parse('2026-12-26T01:49:00+01:00')
  const stops=['24/7','Mo-Su 06:00-02:00'].map((hours,i)=>({
    name:i?'Brasserie':'Station',zone:'Europe/Paris',hours,duration:15,priority:i?8:5,min:5
  }))
  const solve=(start=departure)=>{
    const {task}=prepare({stops,safety:5},start,departure)
    task.matrix=[[0,45000,8*m],[45000,0,8*m],[8*m,8*m,0]]
    return optimize(task)
  }
  const result=solve()
  assert.deepEqual(result.rows.map(row=>row.index),[0])
  assert.equal(result.rows[0].unbounded,true)
  assert.match(result.excluded[0].reason,/02:00/)
  stops[1].priority=10
  assert.equal(solve().conflict,true)
  assert.equal(solve(departure+30*m).conflict,true)
  stops[1].auto=true
  const earlier=departure-12*m
  const {task}=prepare({stops,safety:5},earlier)
  task.matrix=[[0,45000,8*m],[45000,0,8*m],[8*m,8*m,0]]
  const visit=optimize(task).rows[0]
  assert.equal(visit.index,1)
  assert.equal(visit.maximum,10)
  assert.equal(visit.wait,0)
})

test('sans fermeture ni heure de fin, une visite automatique reste au minimum',()=>{
  const p=scenario(1)
  p.until=Number.MAX_SAFE_INTEGER
  Object.assign(p.stops[0],{auto:true,min:15})
  p.stops[0].slots[0].continuous=true
  const row=optimize(p).rows[0]
  assert.equal(row.duration,15)
  assert.equal(row.unbounded,true)
  assert.equal(row.maximum,undefined)
})

test('le suivi d’un commerce ouvert en continu reste valide après sauvegarde',()=>{
  const p=scenario(1)
  p.stops[0].slots[0].continuous=true
  p.stops[0].priority=10
  const result=optimize(p)
  const restored=JSON.parse(JSON.stringify(result))
  assert.equal(restored.rows[0].continuous,true)
  assert.equal(restored.rows[0].limit,p.until)
  assert(restored.rows[0].end+5*m<=restored.rows[0].limit)
})
