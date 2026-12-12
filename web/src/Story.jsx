import {useEffect,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,Bookmark,BookmarkCheck,Check,Copy,MapPin,MessageCircle,Pencil,Info,Clock,ChevronDown} from 'lucide-react'
import {Modal} from './Panels'
import {detroit} from './detroit'
import {isPast} from './guide'
import {stadiumPerspectives} from './perspectives'
import './story.css'

function safe(url){
  try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}
}
function SourceLink({url,children,className,...rest}){
  const dest=safe(url)
  return dest?<a href={dest} target="_blank" rel="noopener noreferrer" className={className} {...rest}>{children}</a>:<span className={className}>{children}</span>
}
export default function Story({story,city,fresh,isSaved,toggleSave,open,close,ask,draft,setDraft,edit,clarify,items=[]}){
  const [copied,setCopied]=useState(false)
  const [copyError,setCopyError]=useState('')
  const saved=typeof isSaved==='function'?isSaved(story):!!isSaved
  const isFresh=fresh instanceof Set?fresh.has(story.id):false
  const sources=story.sources||[]
  const facts=story.facts||[]
  const sourceNumber=url=>sources.findIndex(s=>s.url===url)+1
  const perspectives=story.id==='stadium'?stadiumPerspectives(detroit.find(s=>s.id==='stadium')||{}):[]
  const linkedMarket=story.evidence==='live'&&story.sources?.some(x=>x.url.includes('easternmarket.org/grow-your-business'))&&/vendor/i.test(story.title+' '+story.summary)
  const update=items.find(s=>s.id===story.updateId)
  const alternative=(story.id==='eastern'||linkedMarket)?detroit.find(s=>s.id==='lunar'):story.id==='lunar'?detroit.find(s=>s.id==='eastern'):null
  const personalReason=typeof story.reason==='string'?story.reason:story.why||''
  const priorityReason=typeof story.priority_reason==='string'?story.priority_reason:''
  const followUp=typeof story.follow_up==='string'?story.follow_up:story.follow_up?.question||''
  const expired=isPast(story)
  const blocked=expired||story.status==='Closed'||story.status==='Past'||story.suitability==='Mismatch'
  const status=expired?(story.status==='Upcoming'?'Past':'Closed'):story.status||'Check first'
  const mismatchReasons=Array.isArray(story.mismatches)?story.mismatches.filter(v=>typeof v==='string'):[]
  const dateLabel=value=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null
    return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'))
  }
  const checkedAt=story.checked_at||(!String(story.id||'').startsWith('live-')?'December 12, 2026':'')
  const message=typeof draft==='string'?draft:story.question||''
  useEffect(()=>{setCopied(false);setCopyError('')},[story.id,story.lens,message])
  async function copy(){
    try{await navigator.clipboard.writeText(message);setCopied(true);setCopyError('')}
    catch{setCopyError('Select the inquiry text and copy it using your keyboard.')}
  }
  const investigate=()=>ask('Investigate the latest information about '+(story.project||story.title)+' in '+city.name+'. '+(story.unknowns?.length?'Please check '+story.unknowns.slice(0,2).join(' and ')+'. ':'')+'Focus on what I can do next, using official sources.')
  return <Modal label={story.title} onClose={close}>
    <article className="article">
      <div className="article-tools"><button className="text-link" onClick={close}><ArrowLeft size={16}/> Back</button><button className="article-save" onClick={()=>toggleSave(story)} aria-pressed={saved}>{saved?<BookmarkCheck size={17}/>:<Bookmark size={17}/>} {saved?'Saved':'Save'}</button></div>
      <div className="article-kicker"><span>{story.category}</span><span className={'article-status status-'+String(status).toLowerCase().replace(/\s/g,'-')}>{status}</span>{story.lens&&<span>{story.lens}</span>}{story.discovery_type&&<span>{story.discovery_type}</span>}</div>
      <h1>{story.title}</h1>
      <p className="article-deck">{story.summary}</p>
      <div className="article-provenance"><span><MapPin size={14}/>{story.place||city.name}</span><span>{story.date||'Check current details'}</span><span>{story.earlierProfile?'Earlier profile':isFresh?'Researched this session':'Previously researched'}{checkedAt?' · '+checkedAt:''}</span></div>
      {(story.approximate||Number.isFinite(story.lat))&&<p className="article-location fine">{story.location_label||'Map pin shows the approximate venue area.'}</p>}

      {update&&<div className="revision">
        <span className="eyebrow">Follow-up to this finding</span>
        <button className="text-link" onClick={()=>open(update)}>{update.title}<ArrowRight size={16}/></button>
        <p>{update.summary}</p></div>}
      <div className={'article-route'+(blocked?' route-blocked':'')}>
        {blocked&&<p className="route-caution">{story.suitability==='Mismatch'?'This may not fit your circumstances.':expired?'The recorded availability window has passed.':'This route is currently '+status.toLowerCase()+'.'}{mismatchReasons.length>0?' '+mismatchReasons.join(' '):''}</p>}
        <div className="article-route-row">
          {story.action?.url&&<SourceLink className="primary" url={story.action.url}>{blocked?'Check current organizer details':story.action.label||'Read current details'}<ArrowUpRight size={17}/></SourceLink>}
          {(story.question||typeof draft==='string')&&<a className="text-link" href="#story-inquiry" onClick={e=>{e.preventDefault();document.getElementById('story-inquiry')?.focus()}}>Prepare an inquiry <ArrowRight size={15}/></a>}
        </div>
        {(story.when||story.until)&&<dl className="article-dates">{dateLabel(story.when)&&story.when!==story.until&&<div><dt>Listed date</dt><dd>{dateLabel(story.when)}</dd></div>}{dateLabel(story.until)&&<div><dt>{/deadline|cutoff|closes?|apply by/i.test(story.date||'')?'Published cutoff':'Record covers through'}</dt><dd>{dateLabel(story.until)}</dd></div>}</dl>}
        {alternative&&<button className="text-link article-route-alternative" onClick={()=>open(alternative)}>{(story.id==='eastern'||linkedMarket)?linkedMarket?'Earlier Detroit research · Separate vendor interest form':'Explore a separate vendor invitation':'Check the regular vendor season'} <ArrowRight size={15}/></button>}
      </div>
      {story.informed_by&&<section className="why-search"><h2>How this came up</h2><p>{story.informed_by.gap}</p>
        <SourceLink className="text-link" url={story.informed_by.url}>Read the source that prompted the follow-up <ArrowUpRight size={15}/></SourceLink>
        <p className="fine">The next search was “{story.informed_by.query}”</p></section>}
      {story.earlierProfile&&<p className="notice profile-caution">This discovery reflects your earlier profile. Recheck it before relying on the personal advice.</p>}
      {personalReason&&<section className="article-why"><h2>Why this may matter to you</h2><p>{personalReason}</p>
        {priorityReason&&priorityReason!==personalReason&&<p className="article-priority"><Clock size={14}/><span>{priorityReason}</span></p>}
        <div className="article-assumptions"><small>Personal relevance is an interpretation of the evidence.</small>{typeof edit==='function'&&<button className="text-link" onClick={()=>edit()}><Pencil size={12}/> Correct my context</button>}</div>
      </section>}
      {followUp&&!story.earlierProfile&&typeof clarify==='function'&&<section className="article-clarify"><p>{followUp}</p><button className="text-link" onClick={()=>clarify(story)}>Add an answer <ArrowRight size={15}/></button><small>Optional. Your answer can help narrow the next investigation.</small></section>}

      <section className="article-record"><h2>What the records say</h2>
        {facts.length>0?<ol className="article-facts">{facts.map((f,i)=><li key={i}><p>{f.text} <SourceLink className="claim-ref" url={f.url} aria-label={'Read source for '+f.text}>{sourceNumber(f.url)>0?'['+sourceNumber(f.url)+']':'Evidence'}<ArrowUpRight size={12}/></SourceLink></p>
          {f.evidence&&f.text!==f.evidence&&<details className="quoted"><summary>Source excerpt</summary><blockquote>{f.evidence}</blockquote></details>}</li>)}</ol>:null}
        <div className="article-context">{(story.details||[]).map((p,i)=><p key={i}>{p}</p>)}</div>
        {story.time_note&&<p className="fine">{story.time_note}</p>}
      </section>
      {!!story.unknowns?.length&&<section className="article-unknown"><h2>Still to confirm</h2><ul>{story.unknowns.map((q,i)=><li key={i}>{q}</li>)}</ul></section>}

      {!!story.connections?.length&&<section className="article-connections"><h2>The connection</h2><div>{story.connections.map((r,i)=><SourceLink key={i} className="article-relation" url={r.url} aria-label={r.from+' to '+r.to+'. '+r.relation+'. Read evidence.'}><div><span>{r.from}</span><ArrowRight size={17}/><span>{r.to}</span></div><p>{r.relation}<ArrowUpRight size={14}/></p></SourceLink>)}</div><p className="fine">Each connection links to its supporting record.</p></section>}
      {!!story.people?.length&&<section className="article-people"><h2>Who is involved</h2><div>{story.people.map((p,i)=><SourceLink key={i} className="article-person" url={p.url}><span><strong>{p.name}</strong><small>{p.role}</small></span><ArrowUpRight size={18}/></SourceLink>)}</div></section>}

      {alternative&&<section className="article-alternative"><p className="eyebrow">{(story.id==='eastern'||linkedMarket)?'A separate route at the same venue':'Check the other application route'}</p><h2>{alternative.title}</h2><p>{(story.id==='eastern'||linkedMarket)?'ACA’s fair uses its own vendor-interest form. The organizer lists a December 31 interest deadline, with fees and selection still to confirm.':'Eastern Market’s regular vendor application has a separate annual schedule. An independent event invitation does not reopen that program.'}</p><button className="text-link" onClick={()=>open(alternative)}>Read the linked discovery <ArrowRight size={16}/></button></section>}

      {perspectives.length>0&&<section className="article-perspectives"><h2>One development. Different possibilities.</h2><p>The same project can raise different questions. Explore the evidence through another perspective.</p><div>{perspectives.map(p=><button key={p.lens} aria-pressed={p.lens===story.lens} className={p.lens===story.lens?'selected':''} onClick={()=>open(p)}>{p.lens}{p.lens===story.lens?<Check size={14}/>:<ArrowUpRight size={14}/>}</button>)}</div><small className="fine">These perspectives use previously researched records.</small></section>}

      <section className="article-action"><h2>Make the next step easier</h2>
        {(story.question||typeof draft==='string')&&<><label htmlFor="story-inquiry" className="article-draft-label">An inquiry you can make your own</label><textarea id="story-inquiry" value={message} maxLength={2000} rows={5} onChange={e=>setDraft(e.target.value)}/><div className="article-draft-actions"><button className="text-link" onClick={copy} disabled={!message.trim()}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Copied':'Copy inquiry'}</button>{draft!==undefined&&<button className="text-link" onClick={()=>setDraft(story.question||'')}>Restore original</button>}<span className="fine">Review before sharing. Nothing is sent.</span></div>{copyError&&<p role="status" className="fine">{copyError}</p>}</>}
        <button className="article-investigate" onClick={investigate}><MessageCircle size={18}/><span>Investigate this further<small>Check the open questions against fresh sources.</small></span><ArrowRight size={18}/></button>
      </section>

      <section className="article-sources"><h2>Read the evidence</h2><ol>{sources.map((s,i)=><li key={s.url+i}><SourceLink url={s.url}><span><small>Source {i+1} · {(()=>{try{return new URL(s.url).hostname.replace(/^www\./,'')}catch{return 'Reference'}})()}</small>{s.title||s.url}</span><ArrowUpRight size={16}/></SourceLink></li>)}</ol><p className="fine">Details, dates and availability can change. Use the organizer’s current record before committing time or money.</p></section>
    </article>
  </Modal>
}
