import test from 'node:test'
import assert from 'node:assert/strict'
import {withPersonalQuestion} from '../src/questions.js'
import {isPast} from '../src/guide.js'
const story={evidence:'live',facts:[{text:'Source record'}],status:'Check first',unknowns:['Current shift times and transit access']}
const profile={messages:['I rely on buses.']}
test('a question uses an actual research gap and never invents an answer',()=>{
  const result=withPersonalQuestion([story,{...story,unknowns:['Volunteer openings']}],profile)
  assert.equal(result.filter(s=>s.follow_up).length,1)
  assert.match(result[0].follow_up,/travel time/)
  assert.equal(story.follow_up,undefined)
  assert.equal(profile.messages.length,1)
})
test('an existing Claude question wins and completed answers are respected',()=>{
  const model={...story,follow_up:'Which area works best?'}
  assert.deepEqual(withPersonalQuestion([model,story],profile),[model,story])
  const after={messages:['I can travel 30 minutes on Saturday evenings.']}
  assert.equal(withPersonalQuestion([story],after)[0].follow_up,undefined)
  const home={...story,unknowns:['Which bedroom sizes are available?']}
  assert.match(withPersonalQuestion([home],profile)[0].follow_up,/size home/)
  assert.equal(withPersonalQuestion([home],{messages:['I need a two-bedroom home.']})[0].follow_up,undefined)
})
test('no pressure to resolve an organizational unknown or blocked route',()=>{
  for (const edit of [{facts:[]},{status:'Closed'},{earlierProfile:true},{suitability:'Mismatch'},{unknowns:['Are applications open?']},{evidence:'guide'}])
    assert.equal(withPersonalQuestion([{...story,...edit}],profile)[0].follow_up,undefined)
})
test('a past event without an end date expires without expiring a historical document',()=>{
  assert.equal(isPast({status:'Upcoming',when:'2001-01-01'}),true)
  assert.equal(isPast({status:'Ongoing',when:'2001-01-01'}),false)
})
