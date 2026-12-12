import {lazy, Suspense, useMemo, useState} from 'react'
import {ArrowRight, ArrowUpRight, ArrowLeft, Bookmark, BookmarkCheck, ChevronDown, ExternalLink, MapPin, MoveRight, Pencil, Search, UserRound} from 'lucide-react'
import {Mark, Modal, Composer} from './Panels'
import {artwork, personalFit, dayText, deadline, filters, filterText, isBlocked, isDetroit, isMapped, isPast, peopleFor, profileText, provenance, sortedDates, storyHeading, storyKey, today, viewpoints, visibleStoryName, whyFirst} from './guide'
const CityMap=lazy(()=>import('./CityMap'))
const tabs=['For You','Timeline','People','Map']
export function Navigation({view,go,city,choose,saved,profile,edit}){
  return <header className="site-nav"><div className="nav-inner">
    <div className="brand">
      <button aria-label="Citywise home" onClick={()=>go('For You')}><Mark/></button>
      <i/><button className="where" onClick={()=>choose('')}><MapPin size={16}/><span>{city.label}</span><ChevronDown size={15}/></button>
    </div>
    <nav>{tabs.map(t=><button key={t} aria-current={view===t?'page':undefined} onClick={()=>go(t)}>{t}</button>)}</nav>
    <div className="utilities">
      <button className={'icon saved-toggle'+(view==='Saved'?' active':'')} aria-label={'Saved discoveries, '+saved.length} title="Saved discoveries" onClick={()=>go('Saved')}><Bookmark size={22} fill={view==='Saved'?'currentColor':'none'}/>{saved.length>0&&<sup>{saved.length}</sup>}</button>
      <button aria-label="Edit profile" title="Your profile" className="icon profile-button" onClick={edit}><UserRound size={20}/></button>
    </div>
  </div></header>
}
export function Masthead({view,city,ask,live,status,profile,edit}){
  const date=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'America/Detroit'}).format(new Date())
  const named=city.name.length>13
  return <div className="masthead">
    <div><div className="eyebrow issue-date">{view==='For You'?date:city.label}</div>
      <h1 className={named?'long-city':''}>{view==='For You'?<>{city.name}, <em>for you</em><span>.</span></>:view==='People'?<>People <em>&amp; groups</em><span>.</span></>:<>{view}<span>.</span></>}</h1>
    </div>
    <button className="primary ask-action" onClick={()=>ask('')} disabled={!!status}><img src="/sun.svg" alt=""/>Ask Citywise <ArrowUpRight size={18}/></button>
  </div>
}

export function Ask({value,setValue,city,profile,live,send,close,edit}){
  const cityOnly=!(profile.messages.length||profile.interests.length)
  const prompt=profile.focus||'What local opportunities, upcoming decisions and people in '+city.name+' should I know about based on what I’ve shared? Check the dates and how I can get involved.'
  const ideas=[...(!cityOnly?[prompt]:[]),...(isDetroit(city)?['What does the new Detroit City FC stadium mean for someone like me? Who should I talk to?','If Eastern Market’s usual applications are closed, where else can local vendors apply?']:['Which local organizations take new volunteers on weekends?','Which public meetings are coming up, and how can I participate?']), 'What’s changing in '+city.name+' that I might otherwise miss?']
  return <Modal label="Ask Citywise" onClose={close}>
    <div className="eyebrow issue-date">New research · {city.name}</div>
    <h2>What should I look into?</h2>
    <p>{cityOnly?'Ask a specific question, or add some personal context first.':'I’ll use your profile to look for people, decisions and next steps that fit.'}</p>
    <Composer {...{value,setValue}} autoFocus label="research question" onSend={send} placeholder={'Ask about '+city.name+'…'} disabled={!live}>
      <button type="button" onClick={edit} className="text-link"><Pencil size={14}/>{cityOnly?'Add context':'Review profile'}</button>
    </Composer>
    {!live?<p role="status" className="notice">Current searches require Claude and Tavily credentials on the local server. You can still explore the Detroit guide and saved discoveries.</p>:
    <><div className="ask-examples">{ideas.slice(0,3).map((q,i)=><button key={i} onClick={()=>setValue(q)}>{q}<ArrowUpRight size={16}/></button>)}</div>
      <p className="fine">Claude uses your profile and question. Tavily searches public sources. Your research history is stored on this computer.</p></>}
  </Modal>
}
export function Save({story,isSaved,toggleSave}){
  const saved=isSaved(story)
  return <button type="button" className={'icon save'+(saved?' is-saved':'')} aria-pressed={saved} aria-label={(saved?'Remove from saved, ':'Save ')+story.title} title={saved?'Remove from saved':'Save this discovery'} onClick={()=>toggleSave(story)}>{saved?<BookmarkCheck size={21} fill="currentColor"/>:<Bookmark size={21}/>}</button>
}
function Credit({s,fresh}){
  return <span className="credit">{provenance(s,fresh)}{s.evidence==='live'&&!fresh.has(s.id)&&s.checked_at?' · '+s.checked_at:''}</span>
}
function Category({s}){
  return <span className="kicker"><i/>{s.category}<b/>{s.place&&<em>{s.place}</em>}</span>
}
function DateBox({date}){
  const when=new Date(date+'T12:00:00')
  return <time className="date-box" dateTime={date}><small>{when.toLocaleDateString('en-US',{month:'short'})}</small><strong>{when.getDate()}</strong>{date.slice(0,4)!==today().slice(0,4)&&<small className="year">{when.getFullYear()}</small>}</time>
}
const shortTitle=s=>({historic:'Historic District Commission meeting',delray:'Delray home programs, online',yesdetroit:'Yes/Detroit applications close',techtown:'TechTown founder showcase',lunar:'Vendor interest forms due',finalfour:'Final Four event permit cutoff'}[s.id]||s.title)
function shortDetails(s){
  const time=s.date?.split(' · ').at(1)
  return [time, s.place?.replace(' · Online session','')].filter(Boolean).join(' · ')||s.status
}
function DatesRail({items,go,open}){
  const dated=sortedDates(items).filter(s=>deadline(s)>=today()&&!isBlocked(s)).slice(0,3)
  const others=items.filter(s=>!dated.includes(s)).slice(0,3)
  return dated.length?<section><button className="section-link" onClick={()=>go('Timeline')}><h2>Coming up</h2><ArrowUpRight/></button>
    {dated.map(s=><button className="rail-item date-row" key={s.id} onClick={()=>open(s)}><DateBox date={deadline(s)}/><div className="rail-summary"><strong>{shortTitle(s)}</strong><small>{shortDetails(s)}</small></div><ArrowRight size={18}/></button>)}</section>:
    <section><h2>What to check</h2>{others.slice(0,2).map(s=><button className="rail-item" key={s.id} onClick={()=>open(s)}><div className="rail-summary"><strong>{s.unknowns?.[0]||s.date||s.status}</strong><small>{s.title}</small></div><ArrowRight size={18}/></button>)}</section>
}
const initials=name=>name.split(/[ -]/).filter(s=>/^[A-ZÀ-Þ]/i.test(s)&&!['of','at','the','for','and'].includes(s.toLowerCase())).slice(0,2).map(t=>t[0]).join('').toUpperCase()||name[0]
function Avatar({name}){return <span className={'monogram tone-'+(name.charCodeAt(0)%4)} aria-hidden="true">{initials(name)}</span>}
function PeopleRail({items,go,openPerson}){
  const people=peopleFor(items)
  if(!people.length)return null
  return <section className="people-rail"><button className="section-link" onClick={()=>go('People')}><h2>People to know</h2><ArrowUpRight/></button>
    {people.slice(0,3).map(p=><button className="rail-item person-row" key={p.name} onClick={()=>openPerson(p)}><Avatar name={p.name}/><div className="rail-summary"><strong>{p.name}</strong><small>{p.role}</small></div><ArrowRight size={18}/></button>)}</section>
}
function EvidenceTrail({story}){
  const firstByDomain=new Map()
  for(const f of story.facts||[]){
    if(!f.url)continue
    try{
      const {hostname,protocol}=new URL(f.url)
      if(!['https:','http:'].includes(protocol))continue
      const key=hostname.replace(/^www\./,'')
      if(!firstByDomain.has(key))firstByDomain.set(key,f)
    }catch{}
  }
  if(firstByDomain.size<2)return null
  return <div className="evidence-trail"><div className="eyebrow">Read the records together</div>
    <div className="trail-list">{[...firstByDomain].slice(0,3).map(([name,f],i)=>
      <a href={f.url} key={name} target="_blank" rel="noreferrer"><span className="trail-marker">{i+1}</span><div><small>{name} <ArrowUpRight size={12}/></small><p>{f.text}</p></div></a>)}</div>
  </div>
}
function Lead({s,city,open,fresh,profile,edit,clarify,...props}){
  const blocked=isBlocked(s)
  return <article className={'lead'+(s.evidence==='live'?' researched':'')}>
    <button className="artwork" aria-label={'Open '+s.title} onClick={()=>open(s)}><img className={artwork(s,city)==='/river.png'?'river':''} src={artwork(s,city)} alt=""/></button>
    <div className="meta-line"><Category s={s}/><span className="availability">{isPast(s)?'Past':s.suitability==='Mismatch'?'Doesn’t fit':s.status}</span><Save story={s} {...props}/></div>
    <button className="headline" onClick={()=>open(s)}><h2>{storyHeading(s)}</h2></button>
    <p className="lead-summary">{s.summary}</p>
    {s.informed_by&&<a className="follow-origin" href={s.informed_by.url} target="_blank" rel="noreferrer">What prompted this search <ArrowUpRight size={14}/></a>}
    {(s.evidence==='live'||profile.messages.length>0||profile.interests.length>0)&&<div className="lead-priority">
      <strong>{s.discovery_type==='Alternative'?'Another way in':s.discovery_type==='Risk'?'Why it matters now':'Why this comes first'}</strong>
      <p>{whyFirst(s,profile)}</p>
      <button className="text-link" onClick={edit}>Correct my profile <Pencil size={12}/></button>
    </div>}
    <div className="lead-base"><button className="text-link" onClick={()=>open(s)}>{blocked?'See the constraint':'Read the story'} <ArrowRight size={20}/></button>
      <Credit s={s} fresh={fresh}/></div>
    {s.evidence==='live'&&<EvidenceTrail story={s}/>}
  </article>
}
function StoryRow({s,open,fresh,dated=false,compact=false,highlight,...props}){
  const time=dated&&deadline(s)
  return <article className={'story-row'+(compact?' tight':'')+(time?' with-date':'')} onMouseEnter={()=>highlight?.(s.id)} onMouseLeave={()=>highlight?.(null)}>
    <button className="row-main" onClick={()=>open(s)}>
      {time&&<DateBox date={time}/>}
      <div className="row-content">
        <div className="row-tag"><span>{s.category}</span> · {isPast(s)?'Past':s.suitability==='Mismatch'?'Doesn’t fit':s.status}{s.earlierProfile?' · Earlier profile':''}{compact&&!isMapped(s)?' · No pin':''}</div>
        <h3>{storyHeading(s)}</h3>
        {!compact&&<p>{s.summary}</p>}
        {s.updateId&&<span className="row-update">Follow-up available · {s.updateTitle}</span>}
        <div className="row-info">{[s.place, s.date].filter(Boolean).join('  ·  ')}<Credit s={s} fresh={fresh}/></div>
      </div>
    </button>
    <Save story={s} {...props}/>
  </article>
}
function Perspectives({s,open}){
  const [current,change]=useState(s.lens)
  const angle=viewpoints.find(v=>v.lens===current)||s
  return <section className="perspectives">
    <div className="eyebrow issue-date">One development · Four perspectives</div>
    <h2>What does the new stadium mean for you?</h2>
    <div className="angle-tabs" aria-label="Perspectives on AlumniFi Field">{viewpoints.map(v=><button key={v.lens} onClick={()=>change(v.lens)} aria-pressed={v.lens===angle.lens}>{v.lens}</button>)}</div>
    <div className="angle-body" key={angle.lens}>
      <button className="angle-image" aria-label={'Read '+angle.title} onClick={()=>open(angle)}><img loading="lazy" src="/field.png" alt=""/></button>
      <div><button className="headline" onClick={()=>open(angle)}><h3>{angle.title}</h3></button>
        <p>{angle.summary}</p>
        <button className="text-link" onClick={()=>open(angle)}>Follow the evidence <ArrowRight size={17}/></button></div>
    </div>
    <p className="credit">Previously researched · {angle.sources.length} linked sources · Dec 12, 2026</p>
  </section>
}
export function Brief({items:all,profile,city,go,ask,edit,open,status,clarify,...props}){
  const items=all.filter(s=>!s.earlierProfile)
  const archive=all.filter(s=>s.earlierProfile)
  const [dismissed,skip]=useState(null)
  const extra=items.find(s=>s.evidence==='live'&&s.follow_up&&props.fresh.has(s.id)&&dismissed!==s.id)
  const historical=archive.length?<section className="old-research"><h2>From your earlier profile</h2>
    <p className="fine">These were researched before your latest edits. Recheck the fit before acting.</p>
    {archive.map(s=><StoryRow key={s.id} s={s} {...{open,...props}}/>)}</section>:null
  const [filter,change]=useState('All')
  const personalized=profile.messages.length>0||profile.interests.length>0
  const matched=items.find(s=>!isBlocked(s)&&personalFit(s,profile))
  const noFit=personalized&&!matched&&items.length>0
  const s=personalized?matched:items.find(s=>!isBlocked(s))||items[0]
  const stadium=items.find(x=>x.id==='stadium')
  const other=items.filter(x=>x!==s&&(noFit||x!==stadium))
  const filtered=other.filter(x=>filter==='All'||filter===x.category)
  const hasProfile=profile.messages.length>0||profile.interests.length>0
  if(!s&&!noFit)return <><Empty {...{profile,city,ask,edit,status}}/>{historical}</>
  const alt=other.filter(s=>s.evidence==='live')
  const freshLead=alt.find(x=>x.informed_by&&props.fresh.has(x.id)&&!isBlocked(x))||alt.find(x=>props.fresh.has(x.id)&&!isBlocked(x))

  return <div className="brief-grid">
    <div className="brief-lead">{noFit?<section className="lead no-match"><p className="eyebrow">Your interests · {city.name}</p>
      <h2>Let’s look beyond the guide.</h2><p className="lead-summary">The records here don’t yet confirm a match for {profile.interests.slice(0,3).join(', ')||'your circumstances'}.</p>
      {status?<p>New findings will appear here as sources are checked.</p>:<button className="primary" onClick={()=>ask('Look for verified, practical options in '+city.name+' that fit my current situation and interests. Check access, schedules, and next steps.')}>Research my priorities <ArrowRight size={16}/></button>}
      <p><button className="text-link" onClick={edit}>Correct my profile</button></p></section>:<Lead {...{s,city,open,profile,edit,clarify,...props}}/>}
      {extra&&<div className="extra-q"><span className="eyebrow">A question to narrow the search</span>
        <h3>{extra.follow_up}</h3><button className="text-link" onClick={()=>clarify(extra)}>Add an answer <ArrowRight size={16}/></button>
        <button className="skip-q" onClick={()=>skip(extra.id)}>Skip</button></div>}
    </div>
    <aside className="side-rail">
      {freshLead&&<section className="also"><h2>{freshLead.informed_by?'Following the lead':freshLead.discovery_type==='Alternative'?'Another route':'Also worth a look'}</h2>
        <button className="rail-item" onClick={()=>open(freshLead)}><div className="rail-summary"><strong>{freshLead.title}</strong><small>{freshLead.informed_by?.gap||freshLead.reason||freshLead.why}</small></div><ArrowRight size={18}/></button></section>}
      <DatesRail {...{items,go,open}}/>
      <PeopleRail items={items} go={go} openPerson={props.openPerson}/>
      <div className="shape">
        <h2>{hasProfile?'Your interests':'Make it yours'}</h2>
        <p>{profile.interests.slice(0,4).join(' · ')||profileText(profile)||'Share a little about yourself to shape your next briefing.'}</p>
        <button className="text-link" onClick={edit}><Pencil size={14}/>{hasProfile?'Edit profile':'Add my interests'}</button>
        {items.some(isMapped)&&<button className="text-link shape-map" onClick={()=>go('Map')}><MapPin size={14}/>Explore the map</button>}
      </div>
    </aside>
    <div className="more">
      {alt.length>0&&<section className="live-others"><h2>Also researched</h2>{alt.map(s=><StoryRow key={s.id} s={s} {...{open,...props}}/>)}</section>}
      {noFit&&<h2>General city records</h2>}
      {stadium&&!noFit&&<Perspectives key={stadium.lens} s={stadium} open={open}/>}
      {other.some(x=>x.evidence!=='live')&&<section className="further">
        <h2>More in {city.name}</h2>
        <div className="angle-tabs">{filters.filter(f=>f==='All'||other.some(x=>x.category===f&&x.evidence!=='live')).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>change(f)}>{filterText(f)}</button>)}</div>
        {filtered.filter(x=>x.evidence!=='live').map(s=><StoryRow key={s.id} s={s} {...{open,...props}}/>)}
      </section>}
      {historical}
    </div>
  </div>
}
export function Timeline({items,...props}){
  const dates=sortedDates(items), rest=items.filter(s=>!dates.includes(s))
  const upcoming=dates.filter(s=>deadline(s)>=today()&&!isBlocked(s))
  const past=dates.filter(s=>!upcoming.includes(s))
  const groups=[['Coming up',upcoming],['Ongoing or no confirmed date',rest],['Past or outside your criteria',past]]
  return <div className="timeline">{groups.filter(([,list])=>list.length).map(([title,list],i)=><section className="timeline-group" key={title}>
    <h2>{title}</h2><div>{list.map(s=><StoryRow key={s.id} s={s} dated={dates.includes(s)} {...props}/>)}</div></section>)}</div>
}
export function Person({person,close,open}){
  return <Modal label={person.name} onClose={close}>
    <Avatar name={person.name}/><h2 className="person-name">{person.name}</h2>
    <p>{person.role}</p>
    <a className="text-link" href={person.url} target="_blank" rel="noreferrer">Verify role at the source <ArrowUpRight size={16}/></a>
    <h3 className="involved">Where they’re involved</h3>
    {person.stories.map(s=><button key={s.id} className="related-person" onClick={()=>open(s)}>{s.title}<ArrowRight size={17}/></button>)}
  </Modal>
}
export function People({items,openPerson,ask}){
  const [query,set]=useState('')
  const all=peopleFor(items)
  const list=all.filter(p=>(p.name+' '+p.role+' '+p.stories.map(s=>s.title).join(' ')).toLowerCase().includes(query.toLowerCase().trim()))
  if(!all.length)return <div className="quiet"><h2>No confirmed contacts yet.</h2><p>This research hasn’t established any roles with supporting evidence.</p><button className="text-link" onClick={()=>ask('Which organizations are directly involved in my area of interest and where can I verify their roles?')}>Investigate local contacts <ArrowRight size={16}/></button></div>
  return <section className="directory"><div className="directory-info"><p>Meet the people and organizations behind your discoveries. Each role links back to a source.</p><label className="searchbox"><Search size={17}/><input value={query} onChange={e=>set(e.target.value)} aria-label="Find a person, topic or group" placeholder="Find a person, topic or group"/></label></div>
    <div className="people-list">{list.map(p=><button className="directory-person" key={p.name} onClick={()=>openPerson(p)}><Avatar name={p.name}/><div><h3>{p.name}</h3><p>{p.role}</p><small>{p.stories.map(visibleStoryName).join(' · ')}</small></div><ArrowUpRight size={19}/></button>)}</div>
    {!list.length&&<p>No matches. <button className="text-link" onClick={()=>set('')}>Clear search</button></p>}
  </section>
}
export function MapView({items,city,...props}){
  const [filter,change]=useState('All'),[highlight,setHighlight]=useState(null)
  const set=useMemo(()=>items.filter(s=>filter==='All'||s.category===filter),[items,filter])
  const pins=set.filter(isMapped)
  const other=set.filter(s=>!isMapped(s))
  const jump=()=>document.getElementById('map-notes')?.scrollIntoView({behavior:'smooth'})
  return <div className="map-layout">
    <div className="map-stage">
      <Suspense fallback={<p>Opening map…</p>}><CityMap {...{city,items:set,selected:null,filter,onFilter:change,onSelect:props.open,onList:jump,highlight,mode:'map',personalized:false}}/></Suspense>
    </div>
    <aside id="map-notes"><h2>Across {city.name}</h2><p>{pins.length} with a location · {other.length} without a pin</p>
      <p className="fine">Pins indicate approximate venues or areas. Citywide, online and unconfirmed locations stay in the list.</p>
      {set.map(s=><StoryRow key={s.id} s={s} {...props} compact highlight={setHighlight}/>)}
      {!set.length&&<button className="text-link" onClick={()=>change('All')}>No matches. Show everything <ArrowRight size={15}/></button>}
    </aside>
  </div>
}
export function Saved({saved,go,...props}){
  return saved.length?<div className="saved-list">{saved.map(s=><StoryRow key={storyKey(s)} s={s} {...props}/>)}</div>:<div className="quiet"><Bookmark size={30}/><h2>Keep a discovery for later.</h2><p>Use the bookmark next to a story to save it here for this city.</p><button className="text-link" onClick={()=>go('For You')}>Back to your briefing <ArrowRight size={18}/></button></div>
}
export function Empty({profile,city,ask,edit,status}){
  return <section className="outside">
    <div><h2>{status?'Your investigation is underway.':'What would you like to know about '+city.name+'?'}</h2>
      <p>{status?'Discoveries will appear as the sources are checked.':profile.summary||'Start a fresh investigation into a local decision, a new opportunity or how to get involved.'}</p>
      {!status&&<div className="ready-actions"><button className="primary" onClick={()=>ask(profile.focus||'What upcoming changes and opportunities in '+city.name+' could affect me? Find useful next steps and who is involved.')}>Start research <ArrowRight size={17}/></button>
        <button className="text-link" onClick={edit}><Pencil size={14}/>Edit profile</button></div>}</div>
    <img src="/village.png" alt=""/>
  </section>
}
