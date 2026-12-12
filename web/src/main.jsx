import {useState,useEffect,useRef,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/source-serif-4/standard.css'
import '@fontsource-variable/source-serif-4/standard-italic.css'
import '@fontsource-variable/dm-sans'
import './base.css'
import './onboarding.css'
import './editorial.css'
import {ArrowRight} from 'lucide-react'
import {home, sameCity, keyFor, readSaved, writeSaved, loadCity, blankCity, emptyProfile, research, storyKey, storyOrder} from './guide'
import {ChooseCity,Profile,ResearchStatus,Mark,Modal,Composer} from './Panels'
import {Welcome,Questions} from './Onboarding'
import {Navigation,Masthead,Ask,Brief,Timeline,People,MapView,Saved,Person,Empty} from './Views'
import Story from './Story'
import {useCityBook,viewFromHash} from './useCityBook.js'
import {withPersonalQuestion} from './questions.js'

const selectedKey='citywise.location'
const recentKey='citywise.recent'
const views=['For You','Timeline','People','Map','Saved']
function Clarify({story,close,apply,profile,live}){
  const [value,set]=useState('')
  function add(text,search){
    const answer=text.trim()
    const messages=[...profile.messages,'Question: '+story.follow_up+'\nAnswer: '+answer].slice(-10)
    const summary=[profile.summary,answer].filter(Boolean).join(' ')
    const next={...profile,messages,summary,ready:true,focus:'',mode:'edited'}
    apply(next,search,'Reconsider “'+story.title+'” in light of my latest answer. Check how it changes the practical options and look for an overlooked alternative in current primary sources.')
  }
  return <Modal label="A follow-up for you" onClose={close}>
    <div className="eyebrow issue-date">Optional follow-up</div>
    <h2>{story.follow_up}</h2>
    <p>From “{story.title}”</p>
    <Composer value={value} setValue={set} onSend={v=>add(v,live)} label="follow-up answer" autoFocus placeholder="Tell us what works for you…"><small>{live?'Update & research':'Add to your profile'}</small></Composer>
    <div className="ready-actions">{live&&<button className="text-link" disabled={!value.trim()} onClick={()=>add(value,false)}>Just save my answer</button>}<button className="text-link" onClick={close}>Skip for now</button></div>
  </Modal>
}
function App(){
  const [city,setCity]=useState(()=>readSaved(selectedKey,home))
  const [book,setBook,selectBook,storageFail]=useCityBook(city)
  const [stage,setStage]=useState(()=>book.onboarded?'brief':book.started?'intro':'welcome')
  const [view,setView]=useState(()=>viewFromHash(window.location.hash))
  const [modals,setModals]=useState([])
  const top=modals.at(-1)
  const [fresh,setFresh]=useState(new Set())
  const [live,setLive]=useState(false)
  const [status,setStatus]=useState(null)
  const [question,setQuestion]=useState('')
  const [toast,notice]=useState('')
  const run=useRef(null), timer=useRef(null)
  const profile=book.profile
  const items=useMemo(()=>storyOrder(profile,city,book.live),[profile,city,book.live])
  const pending=!!status&&!status.error
  function flash(t){
    clearTimeout(timer.current);notice(t);timer.current=setTimeout(()=>notice(''),3200)
  }
  useEffect(()=>{
    const ctl=new AbortController()
    fetch('/api/config',{signal:ctl.signal}).then(r=>r.json()).then(data=>setLive(!!data.live)).catch(()=>{})
    return ()=>{ctl.abort();run.current?.abort();clearTimeout(timer.current)}
  },[])
  useEffect(()=>{
    writeSaved(selectedKey,city)
  },[city])
  useEffect(()=>{
    const pop=event=>{
      if(modals.length){setModals(q=>q.slice(0,-1));return}
      const v=event.state?.citywiseView||viewFromHash(window.location.hash)
      if(stage==='brief')setView(views.includes(v)?v:'For You')
    }
    window.addEventListener('popstate',pop)
    return ()=>window.removeEventListener('popstate',pop)
  },[stage,modals])
  useEffect(()=>{document.title=(stage==='brief'?city.name+' · '+view:'Your city, up close')+' — Citywise'},[stage,view,city])
  const change=patch=>setBook(prev=>({...prev,...patch}))
  const close=()=>setModals(q=>q.slice(0,-1))
  function present(type,data){setModals(q=>[...q,{type,data}])}
  const open=story=>present('story',story)
  const openPerson=p=>present('person',p)
  const edit=()=>present('profile')
  const clarify=story=>present('clarify',story)
  const choose=(initial='')=>present('city',typeof initial==='string'?initial:'')
  function ask(value=''){
    if(run.current){setModals([]);window.scrollTo(0,0);flash('An investigation is already in progress.');return}
    setQuestion(value);present('ask')
  }
  function go(v){
    if(v!==view)window.history.pushState({citywiseView:v},'','#'+v.toLowerCase().replace(' ','-'))
    setView(v);setModals([]);window.scrollTo(0,0)
  }
  function halt(){
    run.current?.abort();run.current=null;setStatus(null)
  }
  function swap(next){
    if(sameCity(city,next)){setModals([]);return}
    halt();notice('')
    const data=selectBook(next)
    setCity(next);setFresh(new Set());setModals([]);setQuestion('')
    setView('For You');setStage(stage==='welcome'?'welcome':data.onboarded?'brief':'intro')
    window.history.replaceState({citywiseView:'For You'},'',window.location.pathname)
    writeSaved(recentKey,[next,city,...readSaved(recentKey,[])].filter((s,i,l)=>!l.slice(0,i).some(c=>sameCity(s,c))).slice(0,5))
    window.scrollTo(0,0)
  }
  function updateProfile(p){
    halt();setFresh(new Set())
    setBook(b=>({...b,profile:p,started:true,live:b.live.map(s=>({...s,earlierProfile:true})),last:null,updatedAt:Date.now(),saved:b.saved.map(s=>s.evidence==='live'?{...s,earlierProfile:true}:s)}))
  }
  function apply(p,recheck=false,focus=''){
    const current=profile.messages.map(m=>m.split('\nAnswer: ').at(-1)).join('\n').trim()
    const modified=current!==p.messages.map(m=>m.split('\nAnswer: ').at(-1)).join('\n').trim()||JSON.stringify(profile.interests)!==JSON.stringify(p.interests)||JSON.stringify(profile.removed||[])!==JSON.stringify(p.removed||[])
    if(!modified&&!recheck){close();return}
    if(modified)updateProfile({...p,ready:true})
    setModals([]);setQuestion('')
    if(stage==='brief'){
      go('For You')
      if(recheck&&live){
        const query=focus||'Review my updated situation and constraints. Investigate the most consequential next step, and a relevant opportunity or risk I may not know to ask about. Compare current options, dates and practical barriers.'
        investigate(query,p)
      }else flash('Profile updated. Earlier research is kept separately.')
    }
  }
  function reset(){
    halt();setFresh(new Set());setModals([]);setQuestion('')
    setBook(b=>({...blankCity(),saved:b.saved,drafts:{},started:true}))
    setStage('intro');setView('For You');window.scrollTo(0,0)
  }
  const isSaved=s=>book.saved.some(b=>storyKey(b)===storyKey(s))
  function toggleSave(s){
    const key=storyKey(s)
    setBook(b=>({...b,saved:b.saved.some(x=>storyKey(x)===key)?b.saved.filter(x=>storyKey(x)!==key):[s,...b.saved]}))
  }
  async function investigate(query,context=profile){
    if(run.current||!query?.trim())return
    const ctl=new AbortController();run.current=ctl
    const batch=Date.now()
    const payload={city:city.label,lat:city.lat,lng:city.lng,messages:context.messages,interests:context.interests,removed:context.removed||[],query}
    go('For You');setQuestion(query);setFresh(new Set())
    let notes={query,message:'Requesting research for '+city.name+'…'}
    setStatus(notes)
    const incoming=[]
    try{
      for await(const e of research(payload,ctl.signal)){
        if(ctl.signal.aborted||run.current!==ctl)return
        if(e.type==='error'){setStatus({...notes,error:e.message});return}
        if(e.type==='progress'){notes={...notes,...e};setStatus(notes)}
        if(e.type==='story'&&e.story){
          const updated=e.story.follows_id
          const previous=incoming.findIndex(s=>updated?s.id===updated:e.story.informed_by&&s.facts.some(f=>f.url===e.story.informed_by.url))
          if(previous>=0)incoming[previous]={...incoming[previous],updateId:e.story.id,updateTitle:e.story.title}
          incoming.push({...e.story,batch,investigation:query})
          const results=[...incoming]
          setFresh(prev=>new Set([...prev,e.story.id]))
          setBook(b=>({...b,live:[...results,...b.live.filter(s=>!results.some(y=>y.id===s.id))].slice(0,32)}))
        }
        if(e.type==='done'){
          const report={...notes,...e,message:'',batch}
          const finalStories=withPersonalQuestion(incoming,context)
          setBook(b=>({...b,last:report,live:b.live.map(s=>s.batch===batch?finalStories.find(r=>r.id===s.id)||s:s)}))
          setStatus(null);return
        }
      }
      if(!ctl.signal.aborted)setStatus({...notes,error:'The research connection closed before completion. Your existing discoveries are safe.'})
    }catch{
      if(!ctl.signal.aborted)setStatus({...notes,error:'Research couldn’t connect. Your briefing is still available.'})
    }finally{if(run.current===ctl)run.current=null}
  }
  function finish(query){
    setStage('brief');change({onboarded:true,started:true});go('For You')
    if(query&&live)investigate(query)
  }
  function start(){
    if(book.onboarded){finish();return}
    change({started:true});setStage('intro');window.scrollTo(0,0)
  }
  const shared={city,items,profile,open,go,openPerson,edit,ask,clarify,fresh,toggleSave,isSaved,status:pending,live}
  const current=top?.data
  return <>
    {stage==='welcome'?<Welcome {...{city,choose}} next={start} skip={()=>finish()}/>:stage==='intro'?<Questions key={city.label} {...shared} {...{choose,update:updateProfile,finish,back:()=>{change({started:false});setStage('welcome')}}}/>:<>
      <Navigation {...shared} {...{view,choose,saved:book.saved}}/>
      <main className={'page view-'+view.toLowerCase().replace(' ','-')}>
        <Masthead {...shared} view={view}/>
        <ResearchStatus fresh={!!fresh.size} status={status} last={book.last} stop={()=>{halt();flash('Research stopped. Your existing discoveries are still here.')}} retry={()=>investigate(status?.query||question)} clear={()=>{setStatus(null);change({last:null})}}/>
        {storageFail&&<p role="alert">Browser storage is full or unavailable. Changes may not survive a reload.</p>}
        <div className="view-body" key={view+city.label}>
          {view==='Saved'?<Saved {...shared} saved={book.saved}/>:view==='Map'?<MapView {...shared}/>:!items.length?<Empty {...shared}/>:view==='Timeline'?<Timeline {...shared}/>:view==='People'?<People {...shared}/>:<Brief {...shared}/>}
        </div>
        <footer><Mark mini/><span>Local sources and dates are included with each discovery.</span><button className="text-link" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})}>Back to top ↑</button></footer>
      </main>
    </>}
    {top?.type==='city'&&<ChooseCity {...{city,onChoose:swap,onClose:close,initial:current}}/>}
    {top?.type==='profile'&&<Profile {...{profile,city,apply,reset,close,chooseCity:()=>choose(''),loading:false,live,canInvestigate:stage==='brief'&&!pending}}/>}
    {top?.type==='clarify'&&<Clarify {...{story:current,profile,close,apply,live}}/>}
    {top?.type==='story'&&<Story key={storyKey(current)} story={items.find(s=>storyKey(s)===storyKey(current))||current} {...shared} close={close} draft={book.drafts[storyKey(current)]} setDraft={value=>setBook(b=>({...b,drafts:{...b.drafts,[storyKey(current)]:value}}))}/>}
    {top?.type==='person'&&<Person person={current} {...{open,close}}/>}
    {top?.type==='ask'&&<Ask {...{value:question,setValue:setQuestion,city,profile,live,send:investigate,close,edit}}/>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
