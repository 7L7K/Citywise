import {useState,useRef,useEffect,useCallback} from 'react'
import {loadCity,keyFor,blankCity} from './guide.js'

export function commitBook(storage,key,fallback,action) {
  let previous=fallback
  try {const saved=storage.getItem(key);if(saved)previous={...blankCity(),...JSON.parse(saved)}} catch {}
  const next=typeof action==='function'?action(previous):action
  let failed=false
  try {storage.setItem(key,JSON.stringify(next))} catch {failed=true}
  return {next,failed}
}

export function viewFromHash(hash) {
  const name=String(hash||'').replace(/^#/,'').toLowerCase()
  return {'for-you':'For You',timeline:'Timeline',people:'People',map:'Map',saved:'Saved'}[name]||'For You'
}

// Writes happen when an action occurs. A tab receiving another tab's storage
// event only refreshes its view and never writes its older state back.
export function useCityBook(city) {
  const [book,render]=useState(()=>loadCity(city))
  const [failed,setFailed]=useState(false)
  const current=useRef({city,key:keyFor(city),book})
  const setBook=useCallback(action=>{
    const state=current.current
    let storage
    try {storage=window.localStorage} catch {storage={getItem:()=>null,setItem:()=>{throw new Error('Browser storage is unavailable')}}}
    const result=commitBook(storage,state.key,state.book,action)
    state.book=result.next
    render(result.next)
    if(result.failed)setFailed(true)
  },[])
  const selectBook=useCallback(nextCity=>{
    const next=loadCity(nextCity)
    current.current={city:nextCity,key:keyFor(nextCity),book:next}
    render(next)
    return next
  },[])
  useEffect(()=>{
    if(current.current.key!==keyFor(city))selectBook(city)
  },[city,selectBook])
  useEffect(()=>{
    const refresh=event=>{
      const state=current.current
      if(event.key!==state.key&&event.key!==null)return
      const next=loadCity(state.city)
      state.book=next
      render(next)
    }
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[])
  return [book,setBook,selectBook,failed]
}
