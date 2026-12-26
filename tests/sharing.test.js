import test from 'node:test'
import assert from 'node:assert/strict'
import {safeCopy} from '../js/planner/sharing.js'

test('un retour GPS issu du recalcul ne figure pas dans le partage',()=>{
  const gps={lat:48.856,lon:2.365,accuracy:10,name:'Ma position'}
  const plan={origin:{name:'Magasin',lat:48,lon:2},endPoint:gps,done:[{name:'visité'}],savedId:'local',stops:[]}
  const shared=safeCopy(plan)
  assert.equal(shared.endPoint,null)
  assert.equal(shared.origin.name,'Magasin')
  assert(!JSON.stringify(shared).includes('48.856'))
  assert.equal(plan.endPoint,gps)
})
