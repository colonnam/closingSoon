import test from 'node:test'
import assert from 'node:assert/strict'
import {optimize} from '../js/planner/optimizer.js'
import {minute as m,simulate,minima} from '../js/planner/simulator.js'
import {prepare} from '../js/planner/matrix.js'

function scenario(n){
  const stops=Array.from({length:n},()=>({priority:5,duration:10,slots:[{start:0,end:240*m}]}))
  const matrix=Array.from({length:n+1},(_,i)=>stops.concat(null).map((_,j)=>i===j?0:5*m))
  return {stops,matrix,start:0,until:240*m,safety:0}
}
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

test('sans heure limite, une visite peut se terminer après minuit',()=>{
  const start=Date.parse('2026-03-02T22:30:00Z')
  const shop={name:'Nuit',lat:48.85,lon:2.35,zone:'Europe/Paris',hours:'Mo 22:00-02:00',priority:10,duration:40,min:5,auto:false}
  const draft={origin:{name:'Départ',lat:48.85,lon:2.35,zone:'Europe/Paris'},stops:[shop],safety:0,returnHome:false}
  const {task}=prepare(draft,start)
  assert.equal(task.until,start+7*86400000)
  task.matrix=[[0,0],[0,0]]
  assert.equal(optimize(task).rows.length,1)
  assert.equal(optimize(task).rows[0].end,start+40*m)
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
