import test from 'node:test'
import assert from 'node:assert/strict'
import {commitBook,viewFromHash} from '../src/useCityBook.js'
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}}
const base={profile:{messages:[]},saved:[],drafts:{},live:[]}
test('a stale tab profile edit preserves the latest saved record',()=>{
 const s=storage(),key='detroit'
 commitBook(s,key,base,b=>({...b,saved:[{id:'one'}]}))
 const edit=commitBook(s,key,base,b=>({...b,profile:{messages:['I am a nurse']}})).next
 assert.equal(edit.saved[0].id,'one')
 assert.equal(edit.profile.messages[0],'I am a nurse')
 const removed=commitBook(s,key,base,b=>({...b,saved:[]})).next
 const newer=commitBook(s,key,edit,b=>({...b,profile:{messages:['night shift']}})).next
 assert.deepEqual(removed.saved,[])
 assert.deepEqual(newer.saved,[])
})
test('city updates stay isolated and a reset can retain latest saves while clearing drafts',()=>{
 const s=storage()
 commitBook(s,'Detroit',base,b=>({...b,saved:[{id:'one'}],drafts:{one:'private unsent draft'}}))
 commitBook(s,'Atlanta',base,b=>({...b,profile:{messages:['Atlanta']}}))
 const reset=commitBook(s,'Detroit',base,b=>({...base,saved:b.saved,drafts:{}})).next
 assert.equal(reset.saved[0].id,'one')
 assert.deepEqual(reset.drafts,{})
 assert.equal(JSON.parse(s.getItem('Atlanta')).profile.messages[0],'Atlanta')
})
test('refreshing a complementary view restores its URL view',()=>{
 assert.equal(viewFromHash('#map'),'Map')
 assert.equal(viewFromHash('#saved'),'Saved')
 assert.equal(viewFromHash('#for-you'),'For You')
 assert.equal(viewFromHash('#unknown'),'For You')
})
test('blocked storage retains usable in-memory updates and reports the failure',()=>{
 const unavailable={getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}}
 const result=commitBook(unavailable,'Detroit',base,b=>({...b,profile:{messages:['new context']}}))
 assert.equal(result.failed,true)
 assert.equal(result.next.profile.messages[0],'new context')
})
