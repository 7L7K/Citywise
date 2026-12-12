import test from 'node:test'
import assert from 'node:assert/strict'
import {home,infer,ranked,storyOrder,whyFirst,today,provenance} from '../src/guide.js'

const profile=(text,interests=[])=>({messages:[text],interests})
const elsewhere={name:'Atlanta',label:'Atlanta, GA',country:'US'}
const record=(id,overrides={})=>({id,title:'A local development',category:'Opportunity',place:'Citywide',tags:[],status:'Open',action:{url:'https://example.org/apply'},sources:[{url:'https://example.org/source'}],facts:[{text:'Sourced fact',url:'https://example.org/source'}],...overrides})
function future(days){const date=new Date(today()+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)}

test('interest inference uses word boundaries and excludes assistant questions',()=>{
  assert.ok(infer('I am a parent').includes('Education'))
  assert.ok(!infer('I am a parent').includes('Housing'))
  assert.ok(!infer("I don’t have children. I want to volunteer.").includes('Education'))
  assert.ok(!infer('I want transparent decisions').includes('Housing'))
  assert.deepEqual(infer('Question: Do you rent or own a food business?\nAnswer: I am a volunteer.'),['Volunteering'])
})
test('explicit rejected interests do not acquire or retain ranking weight',()=>{
  const text="I am no longer interested in food or business. I want to volunteer."
  assert.deepEqual(infer(text),['Volunteering'])
  assert.ok(!infer('I am not a renter but I coach basketball.').includes('Housing'))
  const order=ranked(profile(text,['Food','Small business','Volunteering']),[],home)
  assert.equal(order[0].id,'riverfront')
})
test('a signed lease and near-term opening prioritize practical requirements',()=>{
  const considering=profile('I am considering a food business and want places to sell.')
  const committed=profile('I run a small food business. I signed a lease and am opening in eight weeks.')
  const before=ranked(considering,[],home)
  const after=ranked(committed,[],home)
  assert.equal(before[0].id,'lunar')
  assert.equal(after[0].id,'business')
  assert.match(whyFirst(after[0],committed),/opening plans.*permits/)
})
test('closed, past and mismatched opportunities remain accessible below usable alternatives',()=>{
  const findings=[record('closed',{evidence:'live',priority:1,status:'Closed'}),record('mismatch',{evidence:'live',priority:1,suitability:'Mismatch'}),record('expired',{evidence:'live',priority:1,until:'2000-01-01'}),record('alternative',{evidence:'live',priority:4,discovery_type:'Alternative'})]
  const ordered=ranked(profile('I run a catering company.'),findings,elsewhere)
  assert.equal(ordered[0].id,'alternative')
  assert.equal(ordered.length,4)
  assert.match(whyFirst(findings[0],profile('')),/constraint/)
})
test('live investigator priorities and newest research batch order consequential findings',()=>{
  const findings=[record('nearby',{evidence:'live',batch:100,priority:4,lat:33.7,lng:-84.4}),record('citywide-risk',{evidence:'live',batch:100,priority:1,discovery_type:'Risk',priority_reason:'The decision affects your planned opening and participation closes soon.'}),record('old',{evidence:'live',batch:10,priority:1})]
  const order=ranked(profile('I plan to open a business.'),findings,elsewhere)
  assert.equal(order[0].id,'citywide-risk')
  assert.ok(order.indexOf(findings[0])<order.indexOf(findings[2]))
  assert.equal(whyFirst(order[0]),findings[1].priority_reason)
})
test('a relevant verified approaching deadline outranks a later comparable action',()=>{
  const base={evidence:'live',priority:2,tags:['Food']}
  const findings=[record('later',{...base,until:future(40)}),record('urgent',{...base,until:future(2)})]
  const order=ranked(profile('I am a baker.'),findings,elsewhere)
  assert.equal(order[0].id,'urgent')
  assert.match(whyFirst(order[0]),/published cutoff/)
})
test('multi-role circumstances retain different project evidence and avoid implying grant eligibility',()=>{
  const p=profile('I coach basketball, develop software and run a small business.')
  const order=ranked(p,[],home)
  assert.ok(infer(p.messages[0]).includes('Sports'))
  assert.ok(infer(p.messages[0]).includes('Technology'))
  assert.ok(order.some(s=>s.id==='stadium'&&s.facts.length>0))
  assert.ok(order.some(s=>s.id==='yesdetroit'&&s.unknowns.length>0))
  assert.equal(order.length,16)
})
test('sorting remains stable without personalization and preserves expired curated records',()=>{
  const records=[record('b'),record('a')]
  assert.deepEqual(ranked(profile(''),records,elsewhere,'All',false),records)
  assert.equal(storyOrder(profile(''),home,[]).length,16)
})

test('earlier profile investigations cannot outrank current city records or fresh investigations',()=>{
  const old=record('old-profile',{evidence:'live',priority:1,earlierProfile:true})
  const active=record('active',{evidence:'live',priority:5})
  const order=ranked(profile('I run a bakery.'),[old,active],home)
  assert.equal(order.at(-1).id,'eastern')
  assert.ok(order.indexOf(old)>order.findIndex(s=>s.id==='business'))
  assert.ok(order.indexOf(old)>order.indexOf(active))
  assert.equal(provenance(old,new Set([old.id])),'Earlier profile')
})
