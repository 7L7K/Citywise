import test from 'node:test'
import assert from 'node:assert/strict'
import {infer,sanitizeInterests,ranked,home,personalFit} from '../src/guide.js'
import {stadiumFor} from '../src/perspectives.js'
const nurse='I am a night-shift nurse without a car. I do not own a business or coach sports.'
test('nurse negations prevent business and sports interests while no car implies transit',()=>{
  assert.deepEqual(infer(nurse),['Transit'])
  const messages=[nurse]
  assert.deepEqual(sanitizeInterests(['Small business','Sports','Basketball coaching','Transit'],messages),['Transit'])
  const p={messages,interests:['Small business','Sports','Transit'],removed:['Small business','Sports']}
  const stories=ranked(p,[],home)
  assert.equal(stories.some(s=>personalFit(s,p)),false)
  assert.equal(stadiumFor(p).lens,'Community overview')
  assert.doesNotMatch(stadiumFor(p).why,/you.*coach|you.*parent/i)
})
test('explicitly removed tags remain suppressed despite old affirmative biography',()=>{
  const p={messages:['I own a business and coach basketball.'],interests:['Transit'],removed:['Small business','Sports']}
  assert.deepEqual(sanitizeInterests(['Small business','Sports','Basketball coaching','Transit'],p.messages,p.removed),['Transit'])
  assert.equal(stadiumFor(p).lens,'Community overview')
  assert.equal(ranked(p,[],home).some(s=>personalFit(s,p)),false)
})
test('mixed and genuine affirmative roles retain their distinct matches',()=>{
  const mixed='I coach basketball but don’t own a business.'
  assert.ok(infer(mixed).includes('Sports'))
  assert.ok(!infer(mixed).includes('Small business'))
  assert.equal(stadiumFor({messages:[mixed],interests:infer(mixed)}).lens,'Youth pathways')
  const owner='I own a catering business and coach basketball.'
  assert.ok(infer(owner).includes('Small business'))
  assert.ok(infer(owner).includes('Sports'))
  assert.ok(ranked({messages:[owner],interests:infer(owner)},[],home).some(s=>personalFit(s,{messages:[owner]})))
})
test('negative role before an affirmative clause does not erase the real interest',()=>{
  assert.ok(infer('I do not own a business but I volunteer at a museum.').includes('Volunteering'))
  assert.ok(infer('I do not own a business but I volunteer at a museum.').includes('Arts & culture'))
  assert.ok(infer('I restore furniture and just moved here without a car.').includes('New in town'))
})
