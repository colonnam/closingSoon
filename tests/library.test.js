import test from 'node:test'
import assert from 'node:assert/strict'
import {upsertPlan} from '../js/planner/library.js'

test('enregistrement, remplacement et isolation du brouillon',()=>{
  const plans=[]
  const draft={name:'Courses',stops:[{name:'A'}]}
  const first=upsertPlan(plans,draft,'Matin',()=> 'id')
  assert.equal(first.savedId,'id')
  assert.equal(draft.name,'Courses')
  draft.stops[0].name='B'
  assert.equal(plans[0].stops[0].name,'A')
  upsertPlan(plans,{...draft,savedId:'id'},'Soir')
  assert.equal(plans.length,1)
  assert.equal(plans[0].name,'Soir')
  assert.equal(plans[0].stops[0].name,'B')
})
