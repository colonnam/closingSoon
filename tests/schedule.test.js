import test from 'node:test'
import assert from 'node:assert/strict'
import {weeklyHours,schedule,status,minute,predict,clock} from '../js/schedule.js'

const monday=Date.parse('2026-03-02T10:00Z')
const paris=(hours,now=monday)=>schedule({hours,zone:'Europe/Paris',lat:48.85,lon:2.35,address:{country_code:'fr'}},now)
test('pause et fermeture à la seconde exacte',()=>{
  const plan=paris('Mo-Fr 09:00-13:00,14:00-20:00; Sa 09:00-12:00')
  assert.equal(status(plan,monday).fraction,0.5)
  assert.equal(status(plan,monday+120*minute).next,monday+180*minute)
  assert.equal(status(plan,monday+180*minute).fraction,0)
  assert.equal(plan.week[6].hours,'Fermé')
})
test('créneau de nuit, magasin permanent et jour férié',()=>{
  const midnight=Date.parse('2026-03-02T23:00Z')
  assert.equal(status(paris('Mo 21:00-02:00'),midnight).remaining,120*minute)
  assert.equal(status(paris('24/7'),monday).continuous,true)
  const christmas=Date.parse('2026-12-25T10:00Z')
  assert.equal(status(paris('Mo-Su 09:00-21:00; PH off',christmas),christmas).open,false)
})
test('heure locale du magasin et passage à l’heure d’été',()=>{
  const date=Date.parse('2026-03-28T22:00Z')
  const s=status(paris('Sa 22:00-04:00',date),date)
  assert.equal(s.end-s.start,300*minute)
  assert.equal(clock(date,'America/New_York'),'18:00')
})
test('heure limite, arrivée à la fermeture et marge exacte',()=>{
  const end=monday+90*minute
  const p=predict(monday,end,18*minute,30*minute)
  assert.equal(p.available,72*minute)
  assert.equal(p.deadline,monday+42*minute)
  assert.equal(predict(monday,end,90*minute,0).available,0)
  assert.equal(predict(monday,end,60*minute,30*minute).margin,0)
})

test('fermeture de nuit sans écrasement par le jour suivant',()=>{
  const hours=weeklyHours([[['20:00','03:00']],[['09:00','12:00']],[],[],[],[],[]])
  const plan=paris(hours)
  const date=Date.parse('2026-03-02T23:15Z')
  assert.equal(status(plan,date).remaining,165*minute)
  assert.equal(status(plan,date+165*minute).open,false)
  assert.equal(status(paris(weeklyHours([[],[],[],[],[],[],[]])),date).open,false)
  assert.throws(()=>weeklyHours([[['11:00','11:00']]]))
})
test('incertitude et fuseau différent du navigateur',()=>{
  assert.throws(()=>paris('Mo 10:00+'))
  const plan=schedule({hours:'Mo 04:00-06:00',zone:'America/New_York'},monday)
  assert.equal(status(plan,monday).remaining,60*minute)
})
