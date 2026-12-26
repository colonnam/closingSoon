import test from 'node:test'
import assert from 'node:assert/strict'
import {locate} from '../js/geolocation.js'

test('réessaie sans GPS précis si la première localisation échoue',async()=>{
  const calls=[]
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{geolocation:{getCurrentPosition(ok,fail,options){
    calls.push(options)
    if(calls.length===1)fail({code:3})
    else ok({coords:{latitude:48.85,longitude:2.35,accuracy:42.2}})
  }}}})
  assert.deepEqual(await locate(),{lat:48.85,lon:2.35,accuracy:43})
  assert.deepEqual(calls.map(c=>c.enableHighAccuracy),[true,false])
})

test('un refus explique comment autoriser la position sans relancer la demande',async()=>{
  let calls=0
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{geolocation:{getCurrentPosition(ok,fail){calls++;fail({code:1})}}}})
  await assert.rejects(locate(),/Autorise la localisation/)
  assert.equal(calls,1)
})
