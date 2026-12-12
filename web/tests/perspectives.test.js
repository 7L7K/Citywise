import test from 'node:test'
import assert from 'node:assert/strict'
import {stadiumFor,stadiumPerspectives} from '../src/perspectives.js'

const original={id:'stadium',lat:42.3299,lng:-83.0845}
test('same development produces different evidence, entities and action by circumstances',()=>{
  const vendor=stadiumFor({messages:['I own a food business and want customers']},original)
  const resident=stadiumFor({messages:['I just moved here and want to follow affordable housing']},original)
  const coach=stadiumFor({messages:['I coach basketball for local high school kids']},original)
  assert.equal(vendor.lens,'Local suppliers')
  assert.equal(resident.lens,'Housing')
  assert.equal(coach.lens,'Youth pathways')
  for(const s of [vendor,resident,coach]) {
    assert.equal(s.id,'stadium');assert.equal(s.project,'AlumniFi Field')
    assert.equal(s.lat,original.lat);assert.equal(s.lng,original.lng)
  }
  assert.notDeepEqual(vendor.facts,resident.facts)
  assert.notEqual(vendor.action.url,resident.action.url)
  assert.notEqual(resident.question,coach.question)
  assert.ok(vendor.people.some(p=>p.name==='Oak View Group'))
  assert.ok(coach.people.some(p=>p.name==='Detroit Public Schools Community District'))
})
test('new answers override old biography and question wording is not treated as a fact',()=>{
  const s=stadiumFor({messages:['I run a bakery','Question: Would you like to follow housing or food business?\nAnswer: I am now interested in public art commissions.'],interests:['Food']},original)
  assert.equal(s.lens,'Local arts')
  const corrected=stadiumFor({messages:['I run a restaurant','I am no longer interested in customers. I want to follow housing.']},original)
  assert.equal(corrected.lens,'Housing')
})
test('every fact, relationship, person and action has a listed verified source',()=>{
  for(const s of stadiumPerspectives(original)) {
    const urls=new Set(s.sources.map(x=>x.url))
    for(const item of [...s.facts,...s.connections,...s.people,s.action])assert.ok(urls.has(item.url),s.lens+' missing source '+item.url)
    for(const item of s.connections)for(const key of ['from','to','relation','url'])assert.ok(item[key])
    assert.equal(s.evidence,'previous')
    assert.ok(s.unknowns.length>0)
    assert.ok(s.status!=='Open','Do not imply unverified application availability')
  }
})
test('known dates preserve deadlines and avoid claiming the start of occupancy',()=>{
  const housing=stadiumPerspectives(original).find(x=>x.lens==='Housing')
  assert.match(housing.time_note,/forecast month/)
  assert.equal(housing.when,null)
  assert.equal(housing.when_month,'2029-03')
  const youth=stadiumPerspectives(original).find(x=>x.lens==='Youth pathways')
  assert.equal(youth.when,'2028-12-31')
  assert.ok(youth.unknowns.some(t=>t.includes('intake')))
})
