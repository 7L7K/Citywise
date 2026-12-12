import test from 'node:test'
import assert from 'node:assert/strict'
import {sameCity,keyFor,legacyKeyFor,cityId} from '../src/cityIdentity.js'
const detroit={name:'Detroit',region:'MI',country:'US',label:'Detroit, MI',lat:42.342,lng:-83.059}
const sanJose={name:'San Jose',region:'Mimaropa',country:'PH',label:'San Jose, Philippines',lat:12.35275,lng:121.06761}
test('US existing profile keys and coordinate reference changes remain compatible',()=>{
 assert.equal(keyFor(detroit),legacyKeyFor(detroit))
 assert.equal(sameCity(detroit,{...detroit,lat:42.348}),true)
 assert.equal(sameCity(detroit,{...detroit,region:'OR'}),false)
})
test('same-named international cities retain separate coordinates and storage',()=>{
 const other={...sanJose,region:'Bicol Region',lat:13.35,lng:123.55}
 assert.equal(sameCity(sanJose,other),false)
 assert.notEqual(keyFor(sanJose),keyFor(other))
 assert.notEqual(cityId(sanJose),cityId(other))
 assert.equal(sameCity(sanJose,{...sanJose}),true)
})
test('ambiguous same-named US towns use coordinates',()=>{
 const a={name:'Salem',country:'US',region:'AR',label:'Salem, AR',ambiguous:true,lat:36.370416,lng:-91.821706}
 const b={...a,lat:34.630899,lng:-92.561492}
 assert.equal(sameCity(a,b),false)
 assert.notEqual(keyFor(a),keyFor(b))
})
