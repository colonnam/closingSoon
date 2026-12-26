import test from 'node:test'
import assert from 'node:assert/strict'
import {hoursSource,osmPlaceURL,shopWebsite} from '../js/hours-source.js'

test('la source et le lien correspondent aux horaires affichés',()=>{
  assert.equal(hoursSource({hours:'Mo-Su 09:00-18:00'}),'Horaires OpenStreetMap · à vérifier')
  assert.equal(hoursSource({hours:'Mo-Su 09:00-18:00',manual:[]}), 'Horaires saisis manuellement')
  assert.equal(hoursSource({hours:''}),'Horaires non renseignés')
  assert.equal(osmPlaceURL({osm:'W123'}),'https://www.openstreetmap.org/way/123')
  assert.equal(osmPlaceURL({osm:'W123/evil'}),null)
  assert.equal(shopWebsite({website:'javascript:alert(1)'}),null)
  assert.equal(shopWebsite({website:'https://example.com/'}),'https://example.com/')
})
