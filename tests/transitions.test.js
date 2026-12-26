import test from 'node:test'
import assert from 'node:assert/strict'
import {remaining,remainingVisit,completionPosition} from '../js/planner/transitions.js'

test('pause sur place et étape passée en route',()=>{
  const origin={name:'Départ',lat:1,lon:2}
  const store={name:'Magasin',id:'a',lat:3,lon:4}
  const run={draft:{origin},original:{stops:[store,{id:'b'}]},done:[{id:'b'}],arrived:1,paused:60000,plan:{rows:[{end:600000}]}}
  assert.equal(remainingVisit(run,360000),9)
  assert.equal(completionPosition(run,store,'done').name,'Magasin')
  run.arrived=null
  assert.equal(completionPosition(run,store,'skip'),origin)
  assert.deepEqual(remaining(run),[store])
})
