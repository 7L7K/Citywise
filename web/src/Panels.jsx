import {useEffect,useState,useRef} from 'react'
import {ArrowRight,ArrowUpRight,ArrowLeft, Bookmark, BookmarkCheck, CalendarPlus,Check,ChevronRight, CircleAlert, Copy, ExternalLink, FileText, LoaderCircle, MapPin, MessageCircle, Pencil, Plus, RefreshCw, Search, Store, Users, X, User, Map, ChevronDown, Compass, Landmark, CheckCircle2, Globe2} from 'lucide-react'
import {home,sameCity,isDetroit,isMapped,isPast,colors,interests,infer,unique,introSamples,readSaved,filterText} from './guide'


export function Mark({mini=false}){
  return <div className={'wordmark'+(mini?' mini':'')}><img src="/sun.svg" alt="" width="45" height="45"/>Citywise</div>
}
export function Modal({children,label,onClose}){
  const ref=useRef()
  useEffect(()=>{
    const el=ref.current
    el.showModal()
    el.querySelector('[autofocus], .searchbox input')?.focus()
    return ()=>el.close()
  },[])
  return <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className="modal-body">
      <button className="modal-x icon" aria-label="Close" onClick={onClose}><X size={20}/></button>
      {children}
    </div>
  </dialog>
}
export const popular=[home,{name:'Atlanta',label:'Atlanta, GA',lat:33.749,lng:-84.388,country:'US',region:'GA'},{name:'Chicago',label:'Chicago, IL',lat:41.85,lng:-87.65,country:'US',region:'IL'},{name:'New York City',label:'New York City, NY',lat:40.71427,lng:-74.00597,country:'US',region:'NY'}]
export function ChooseCity({city,onChoose,onClose,initial=''}){
  const [term,type]=useState(initial)
  const [result,setResults]=useState([])
  const [resultQuery,setResultQuery]=useState('')
  const [pending,setPending]=useState(false)
  const [issue,setIssue]=useState(null)
  const [idx,setIdx]=useState(0)
  const generation=useRef(0)
  const q=term.trim()
  useEffect(()=>{
    const current=++generation.current
    setResults([]);setResultQuery('');setIssue(null);setIdx(0)
    if(q.length<2){setPending(false);return}
    const ctl=new AbortController()
    setPending(true)
    const timer=setTimeout(async()=>{
      try{
        const res=await fetch('/api/cities?q='+encodeURIComponent(q),{signal:ctl.signal})
        if(!res.ok)throw new Error()
        const options=await res.json()
        if(!Array.isArray(options))throw new Error()
        if(!ctl.signal.aborted&&current===generation.current){setResults(options);setResultQuery(q)}
      }catch{
        if(!ctl.signal.aborted&&current===generation.current){setResults([]);setResultQuery('');setIssue('Could not reach the city index. Try again.')}
      }finally{if(!ctl.signal.aborted&&current===generation.current)setPending(false)}
    },120)
    return ()=>{ctl.abort();clearTimeout(timer)}
  },[q])
  const recent=readSaved('citywise.recent',[])
  const valid=q.length<2||(!pending&&!issue&&resultQuery===q)
  const choices=q.length<2?[...recent,...popular].filter((s,i,l)=>!l.slice(0,i).some(c=>sameCity(c,s))).slice(0,6):valid?result:[]
  function choose(c){if(valid&&choices.includes(c))onChoose(isDetroit(c)?home:c)}
  function change(value){generation.current++;type(value);setResults([]);setResultQuery('');setIssue(null);setPending(value.trim().length>=2);setIdx(0)}
  return <Modal onClose={onClose} label="Choose your city">
    <h2>Where do you live?</h2>
    <p>Pick a city to explore. You can switch anytime.</p>
    <label className="searchbox"><Search size={19}/><input aria-label="City or town" placeholder="Search by city, state or country" maxLength={90} autoFocus value={term} onChange={e=>change(e.target.value)} onKeyDown={e=>{
      if(e.key==='ArrowDown'){e.preventDefault();setIdx(i=>Math.max(0,Math.min(i+1,choices.length-1)))}
      if(e.key==='ArrowUp'){e.preventDefault();setIdx(i=>Math.max(i-1,0))}
      if(e.key==='Enter'){e.preventDefault();if(valid&&choices[idx])choose(choices[idx])}
    }}/>{pending&&<LoaderCircle className="spinner" size={18}/>}</label>
    <div className="city-options">
      {q.length>=2&&!pending&&choices.length===0&&<p role="status">{issue||'No match yet. Try the nearest city or add the state.'}</p>}
      {choices.map((c,i)=><button key={c.label+c.lat+c.lng} className={'city-row '+(i===idx&&q?'match':'')} onClick={()=>choose(c)}>
        <MapPin size={18}/><span>{c.label}{(c.country!=='US'||c.ambiguous)&&<small style={{display:'block'}}>{c.region?c.region+' · ':''}{[Number(c.lat).toFixed(3)+'°',Number(c.lng).toFixed(3)+'°'].join(', ')}</small>}</span><small>{c.country}</small>{sameCity(c,city)?<Check size={18}/>:<ArrowRight size={16}/>}</button>)}
    </div>
    <p className="fine">City lookup uses local data from the US Census and <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>. Your exact address isn’t needed.</p>
  </Modal>
}

export function Composer({value,setValue,onSend,placeholder,label,children,disabled,small,autoFocus}){
  const submit=()=>{if(!disabled && value.trim())onSend(value.trim())}
  return <form className={'composer'+(small?' compact':'')} onSubmit={e=>{e.preventDefault();submit()}}>
    <textarea maxLength={1200} autoFocus={autoFocus} value={value} disabled={disabled}
      onChange={e=>setValue(e.target.value)} placeholder={placeholder} aria-label={label}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}}/>
    <div className="composer-foot">{children}<button className="send" type="submit" aria-label={'Submit '+label} disabled={!value.trim()||disabled}><ArrowRight/></button></div>
  </form>
}
export function Profile({profile,city,apply,close,reset,chooseCity,loading,live,canInvestigate}){
  const original=profile.messages.map(m=>m.split('\nAnswer: ').at(-1)).join('\n')
  const [bio,setBio]=useState(original)
  const [manual,setManual]=useState(false)
  const changed=bio.trim()!==original.trim()
  const [topics,setTopics]=useState(profile.interests)
  const [excluded,exclude]=useState(profile.removed||[])
  const [confirm,ask]=useState(false)
  const [extra,setExtra]=useState('')
  function updateBio(t){
    setBio(t)
    if(!manual)setTopics(t.trim()===original.trim()?profile.interests:unique([...(profile.pinned||[]),...infer(t)]).filter(t=>!excluded.includes(t)).slice(0,16))
  }
  function save(research){
    const result={removed:excluded.filter(t=>!topics.includes(t)),interests:topics,messages:changed?(bio.trim()?[bio.trim()]:[]):profile.messages,summary:bio.trim()||topics.join(' · '),mode:'edited',focus:'',pinned:manual?topics.filter(t=>!profile.interests.includes(t)||profile.pinned?.includes(t)):profile.pinned||[]}
    apply(result,research)
  }
  function toggle(t){setManual(true);exclude(prev=>topics.includes(t)?unique([...prev,t]):prev.filter(x=>x!==t));setTopics(v=>v.includes(t)?v.filter(x=>x!==t):[...v,t].slice(0,16))}
  return <Modal label="Your profile" onClose={close}>
    <h2>Your profile</h2>
    <button className="where" onClick={chooseCity}><MapPin size={16}/>{city.label}<ChevronDown size={15}/></button>
    <label className="field">A little about you<textarea rows={3} maxLength={1200} value={bio} onChange={e=>updateBio(e.target.value)} placeholder="What brings you here?"/></label>
    <h3>What matters to you?</h3>
    {changed&&<p className="fine topic-help">{manual?'Review your selected interests before saving.':'We updated suggested interests to match your new answer. You can change them below.'}</p>}
    <div className="tokens interactive">{unique([...profile.interests,...topics,...interests]).map(t=>
      <button aria-pressed={topics.includes(t)} key={t} onClick={()=>toggle(t)}>{topics.includes(t)?<Check size={13}/>:<Plus size={13}/>}{t}</button>)}</div>
    <form className="searchbox add-topic" onSubmit={e=>{e.preventDefault();if(extra.trim()){setManual(true);setTopics(unique([...topics,extra.trim()]).slice(0,16));setExtra('')}}}>
      <input value={extra} maxLength={45} placeholder="Add another interest" aria-label="Another interest" onChange={e=>setExtra(e.target.value)}/><button aria-label="Add interest" disabled={!extra.trim()}><Plus size={17}/></button>
    </form>
    <p className="fine">Profiles and saved stories are stored separately for each city in this browser. Research shares your context with Claude and uses Tavily for searches. The local server stores research history.</p>
    <div className="profile-actions">
      <button className={live&&canInvestigate?'text-link':'primary'} disabled={loading||(!bio.trim()&&!topics.length)} onClick={()=>save(false)}>Update my city <ArrowRight size={17}/></button>
      {live&&canInvestigate&&<button className="primary" disabled={loading||(!bio.trim()&&!topics.length)} onClick={()=>save(true)}>Update &amp; research <ArrowRight size={17}/></button>}
    </div>
    {(profile.messages.length>0||profile.interests.length>0)&&<button className="text-link later" onClick={()=>confirm?reset():ask(true)}>{confirm?'Confirm reset · Keep saved items':'Start a new profile'}</button>}
  </Modal>
}

export function ResearchStatus({status,last,stop,retry,clear,fresh}){
  const info=status||last
  if(!info)return null
  return <div className={'research '+(info.error?'error':'')}>
    <div className="research-row" aria-live="polite">
      {info.error?<CircleAlert size={18}/>:status?<img className="spinner" src="/sun.svg" alt=""/>:<CheckCircle2 size={17}/>}
      <span>{info.error||info.message||((fresh?'Just researched':'Earlier research')+' · '+info.count+' '+(info.count===1?'discovery':'discoveries')+' · '+info.sources_read+' pages read')}</span>
      {status&&!info.error?<button className="text-link" onClick={stop}>Stop</button>:<button className="icon" aria-label="Dismiss research status" onClick={clear}><X size={16}/></button>}
    </div>
    {status&&!info.error&&!info.lead&&!!info.routes?.length&&<div className="search-routes">{info.routes.filter(r=>r.reason).map((r,i)=><span key={i}><b>{r.kind==='Lateral'?'Also checking':r.kind==='Alternative'?'Another route':'Primary question'}</b>{r.reason.replace(/^(?:primary|direct|lateral|alternative)\s*[:–-]\s*/i,'')}</span>)}</div>}
    {info.lead&&<div className={'follow-lead'+(status?' ongoing':'')}>
      <span>{info.lead_state==='found'?'Follow-up sources found':info.lead_state==='unresolved'?'Still unresolved':'Source-led search'}</span>
      <p>{info.lead.gap} <a href={info.lead.url} target="_blank" rel="noreferrer">See what prompted this <ArrowUpRight size={13}/></a></p>
    </div>}
    {info.error && <button className="text-link" onClick={retry}>Try again <RefreshCw size={13}/></button>}
    {info.queries?.length>0&&<details><summary>Claude + Tavily · Research notes</summary>
      {!!info.query&&<p>{info.query}</p>}
      {info.rationale&&<p>{typeof info.rationale==='string'?info.rationale:''}</p>}
      <strong>Searches</strong>{info.queries.map((t,i)=><div key={t} className="route-note">{info.lead?.query===t&&<strong>Added after reading {info.lead.title}</strong>}<p>{t}</p>{info.routes?.[i]?.reason&&<p className="route-reason">{info.routes[i].kind} · {info.routes[i].reason}</p>}</div>)}
      {info.sources?.length>0&&<><strong>Pages read</strong>{info.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title||s.url}<ArrowUpRight size={13}/></a>)}</>}
      {!!info.open_questions?.length&&<><strong>Still to confirm</strong>{info.open_questions.map(t=><p key={t}>{t}</p>)}</>}
    </details>}
  </div>
}
