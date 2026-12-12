import {useEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, LoaderCircle, MapPin, Pencil, Plus} from 'lucide-react'
import {Mark, Composer} from './Panels'
import {artwork, personalFit, sanitizeInterests, infer, introSamples, isDetroit, post, profileText, storyHeading, unique} from './guide'

export function Welcome({city, choose, next, skip}){
  const initial=isDetroit(city)
  return <div className="welcome">
    <header className="welcome-bar"><Mark/><button className="plain-link" onClick={skip}>Explore {city.name} <ArrowUpRight size={20}/></button></header>
    <main className="welcome-inner">
      <h1>Where do you call <em>home?</em></h1>
      <p>Find the people, opportunities and decisions that matter to you.</p>
      <div className="home-location">
        <button className="location-start" onClick={()=>choose('')} aria-label={'Choose your city, currently '+city.label}
          onKeyDown={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[a-zA-Z]$/.test(e.key)){e.preventDefault();choose(e.key)}}}>
          <MapPin size={23}/><span>{city.label}</span><ChevronDown size={21}/>
        </button>
        <button className="primary" onClick={next}>Continue <ArrowRight size={19}/></button>
      </div>
      <button className="other-city" onClick={()=>choose('')}>Choose a different city</button>
    </main>
    <div className={'welcome-scene'+(!initial?' elsewhere':'')} aria-hidden="true"><img key={city.label} src={initial?'/river.png':'/village.png'} fetchPriority="high" alt=""/></div>
  </div>
}

const starterQuestions=['I want to find a place to volunteer on weekends.','I rent here and want to understand new housing plans.','I coach kids and want to find youth programs.']
const genericSuggestions=[...introSamples,['I want to get involved',starterQuestions[0]]]
function ProfilePreview({profile,edit,city,items,open,loading}){
  const snippet=items.find(s=>personalFit(s,profile)&&!s.earlierProfile)
  const hasBio=profile.messages.length||profile.interests.length
  const show=hasBio&&snippet&&!snippet.earlierProfile
  const pic=show?artwork(snippet,city):isDetroit(city)?'/river.png':'/village.png'
  return <aside className="profile-preview" aria-label="Your growing profile">
    <div className="portrait-illustration"><img key={pic} src={pic} alt=""/></div>
    <div className="preview-top"><h2>Your {city.name}</h2>
      <button className="text-link" onClick={edit} disabled={loading}><Pencil size={14}/>Edit profile</button></div>
    <section aria-live="polite" className="bio-content">
      {hasBio?<><p key={profile.summary} className="bio">{profile.summary||profileText(profile)||profile.interests.join(' · ')}</p>
        {profile.interests.length>0&&<div className="tokens">{profile.interests.slice(0,6).map(t=><span key={t}>{t}</span>)}</div>}
      </>:<p>As you share more, the people, places and decisions that matter to you will come into focus here.</p>}
    </section>
    {show?<button className="preview-story" key={snippet.id+snippet.title} onClick={()=>open(snippet)}>
      <span className="eyebrow">{snippet.evidence==='live'?'From earlier research':'From the Detroit guide'}</span>
      <strong>{storyHeading(snippet)}</strong><ArrowUpRight size={22}/>
      <span>{snippet.summary}</span>
    </button>:!!hasBio&&<div className="preview-story">
      <span className="eyebrow">A starting question</span><strong>{profile.focus||'Which local groups and opportunities fit your goals in '+city.name+'?'}</strong>
      <span>When you’re ready, Citywise can look for current sources in {city.name}.</span>
    </div>}
  </aside>
}

export function Questions({city,profile,items,edit,choose,update,finish,back,open,live}){
  const [input,write]=useState('')
  const [loading,setLoading]=useState(false)
  const [notice,setNotice]=useState('')
  const request=useRef(null)
  const current=profile.question||''
  const ready=profile.ready||profile.messages.length>=3
  const hasIntro=!!profile.messages.length
  const choices=hasIntro?profile.options?.map(t=>[t,t])||[]:genericSuggestions
  const query=profile.focus||'Investigate what would be most useful to me in '+city.name+' based on my circumstances. Check who is involved, what is changing, real opportunities and barriers, and how to get involved.'
  useEffect(()=>()=>request.current?.abort(),[])
  async function answer(value){
    if(request.current||!value.trim())return
    const messages=[...profile.messages,current?'Question: '+current+'\nAnswer: '+value:value]
    const inferred=sanitizeInterests(unique([...profile.interests,...infer(value)]),messages,profile.removed||[]).slice(0,12)
    const interim={...profile,messages,interests:inferred,summary:profileText({messages}),question:'',options:[],mode:'local',ready:messages.length>=3,focus:''}
    update(interim);write('');setNotice('');window.scrollTo(0,0)
    if(interim.ready)return
    const ctl=new AbortController(); request.current=ctl
    setLoading(true)
    try{
      const result=await (await post('profile',{city:city.label,messages,interests:inferred,removed:profile.removed||[]},ctl.signal)).json()
      if(ctl.signal.aborted)return
      const enriched={...interim,...result,messages,interests:result.interests?.length?unique(result.interests):inferred,ready:result.ready||!result.question}
      const checked=sanitizeInterests(enriched.interests,messages,profile.removed||[])
      if(checked.length!==enriched.interests.length){enriched.focus='';enriched.summary=interim.summary}
      enriched.interests=checked
      if(result.mode!=='live'){
        enriched.summary=interim.summary;enriched.focus=''
        if(live)setNotice('Claude couldn’t respond. You can continue with local questions or edit your profile.')
      }
      update(enriched)
    }catch{
      if(!ctl.signal.aborted){
        update({...interim,ready:true})
        setNotice('Your answer is saved here. The question service couldn’t be reached.')
      }
    }finally{
      if(request.current===ctl){request.current=null;setLoading(false)}
    }
  }
  function leave(start){
    request.current?.abort()
    finish(start?query:null)
  }
  return <div className="question-page">
    <header className="welcome-bar"><Mark/><button className="plain-link" onClick={()=>leave(false)}>{hasIntro?'See my briefing':'Skip for now'} <ArrowUpRight size={18}/></button></header>
    <main className="question-layout">
      <div className="question-copy">
        {hasIntro&&<button className="mini-bio" onClick={edit} disabled={loading}>
          <span><strong>Your profile</strong> · {profile.interests.slice(0,3).join(' · ')||profileText(profile)}</span><Pencil size={14}/></button>}
        <div className="small-controls"><button className="icon" aria-label="Back to city selection" onClick={back}><ArrowLeft size={19}/></button><button className="where" onClick={()=>choose('')}><MapPin size={16}/>{city.label}<ChevronDown size={16}/></button></div>
        <section key={loading?'loading':profile.messages.length+'-'+current} className="question-in">
          {loading?<div role="status" className="getting-ready">
            <img className="spinner" src="/sun.svg" alt="" width="38"/><h1>{live?'Finding the right follow-up…':'Updating your profile…'}</h1>
            <p>You can see what we’ve picked up so far in your profile.</p>
          </div>:ready?<><h1>Let’s look into <em>your {city.name}.</em></h1>
            <p>{profile.focus||'Your answers will shape what Citywise investigates and the connections you see.'}</p>
            {live&&<p className="curiosity">I’ll also check for a connection or risk you might not know to ask about.</p>}
            <div className="ready-actions">{live?<button className="primary" onClick={()=>leave(true)}>Research my city <ArrowRight size={18}/></button>:<button className="primary" onClick={()=>leave(false)}>See my briefing <ArrowRight size={18}/></button>}
            <button className="text-link" onClick={edit}><Pencil size={15}/> Edit my answers</button></div>
            {live&&<p className="fine">Claude and Tavily will check current sources. You can read the briefing while they work.</p>}
          </>:<>
            <h1>{current||<>{hasIntro?'What else should we know':'What should we know'} <em>about you?</em></>}</h1>
            {!current&&<p>Tell us what you do, what brought you here, or something you’d like to change.</p>}
            <Composer value={input} setValue={write} autoFocus={false} onSend={answer} label="your answer" placeholder={current?'Tell us in your own words…':'I just moved here and I’d love to…'}>
              <small>Enter to continue</small>
            </Composer>
            <div className="suggestions">{choices.map(([label,value])=><button key={label} onClick={()=>answer(value)}>{label}<ArrowUpRight size={16}/></button>)}</div>
            <p className="fine">{live?'Claude uses your answers to ask better questions.':'Local questions are available here. Live research needs provider access.'} No exact address needed.</p>
            {hasIntro&&<button className="text-link skip-follow" onClick={()=>update({...profile,question:'',options:[],ready:true})}>Skip this question <ArrowRight size={15}/></button>}
          </>}
          {notice&&<p className="fine" role="status">{notice}</p>}
        </section>
      </div>
      <ProfilePreview {...{profile,city,items,open,edit,loading}}/>
    </main>
  </div>
}
