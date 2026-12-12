import {detroit} from './detroit.js'
import {stadiumFor, stadiumPerspectives} from './perspectives.js'

export const home = {name:'Detroit',region:'MI',country:'US',label:'Detroit, MI',lat:42.342,lng:-83.059}
export const isDetroit = (city) => city.label === home.label
export const isMapped = s => Number.isFinite(s?.lat) && Number.isFinite(s?.lng)
export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date())
export const isPast = story => {
  const end=story.until || (story.status==='Upcoming' && story.when)
  return !!end && end < today()
}
export const filters = ['All','Opportunity','Heads up','Community','Decisions']
export const filterText = s => s === 'Opportunity' ? 'Opportunities' : s
export const colors = {All:'#143d35',Opportunity:'#236345','Heads up':'#b44421',Community:'#926725',Decisions:'#2d5970'}
export const interests = ['Small business','New in town','Food','Local government','Housing','Arts & culture','Sports','Education','Careers','Technology','Transit','Volunteering']
export const labels = {stadium:'AlumniFi Field',eastern:'Eastern Market',lunar:'Lunar New Year Fair',business:'Business liaisons',historic:'Historic District Commission',neighborhoods:'City services',council:'City Council',recreation:'Clemente Center',riverfront:'Riverfront',dia:'Institute of Arts',delray:'Delray',abford:'AB Ford Park',yesdetroit:'Michigan Central',finalfour:'Final Four',techtown:'TechTown'}
export const emptyProfile = {messages:[],interests:[],summary:'',mode:null}
export const blankCity = () => ({profile:emptyProfile,live:[],saved:[],last:null,drafts:{},history:[]})
export const introSamples = [
  ['I run a local food business','I run a small food business. I’m looking for places to sell and people to connect with.'],
  ['I’m new to the neighborhood','I just moved here. I’d like to understand local government and meet people in my neighborhood.'],
]
const interestMap = [
  [/\b(?:food|baker\w*|baking|pop[ -]?ups?|cater\w*|markets?|vendors?|restaurants?|coffee|kitchen|cook\w*|farm\w*)\b/i,'Food',['lunar','eastern','stadium','finalfour','business']],
  [/\b(?:business\w*|company|freelanc\w*|shops?|startup\w*|founder\w*|entrepreneur\w*|customers?|clients?|sell\w*)\b/i,'Small business',['business','techtown','yesdetroit','stadium','finalfour']],
  [/\b(?:just moved|newcomer\w*|new in town|new here|new to|relocat\w*|settling)\b/i,'New in town',['neighborhoods','council','riverfront','dia','recreation']],
  [/\b(?:election\w*|civic|council|represents?|district|official\w*|local government|policy|decisions?|public meetings?|city hall)\b/i,'Local government',['council','neighborhoods','historic','delray']],
  [/\b(?:tech\w*|software|websites?|engineer\w*|programming|pitch\w*|developers?|app development)\b/i,'Technology',['techtown','yesdetroit','business']],
  [/\b(?:home repair|housing|homeowners?|affordable|rent(?:er|ers|ing|al|als)?|delray|property)\b/i,'Housing',['delray','historic','neighborhoods']],
  [/\b(?:basketball|coach\w*|fitness|sports?|athlet\w*|youth|gyms?|parks?|playgrounds?)\b/i,'Sports',['recreation','abford','riverfront','stadium']],
  [/\b(?:children|parents?|family|schools?|educat\w*|kids|students?)\b/i,'Education',['recreation','dia','abford','techtown']],
  [/\b(?:careers?|hiring|network\w*|employment|jobs?)\b/i,'Careers',['techtown','business','yesdetroit']],
  [/\b(?:artists?|arts?|museums?|galler\w*|cultur\w*|paint\w*)\b/i,'Arts & culture',['dia','lunar','historic','riverfront']],
  [/\b(?:volunteer\w*|meet people|give back|help out|join|make friends|community service)\b/i,'Volunteering',['riverfront','neighborhoods','dia']],
  [/\b(?:transit|bus routes?|bicycles?|biking|mobility|no car|without (?:a |my )?car|don['’]t (?:own|have) a car|do not (?:own|have) a car)\b/i,'Transit',[]],
]
export const unique = arr => [...new Set(arr)]
const answerOnly = value => String(value||'').split(/\nAnswer:\s*/i).at(-1)
// Negation is scoped to the clause. A following affirmative clause remains useful.
const rejection = /\b(?:not interested in|no longer interested in|not focused on|not looking for|don['’]t (?:want|need|have|own|run|coach)|do not (?:want|need|have|own|run|coach)|no longer (?:run|own|coach)|not (?:a|an)|without)\s+.*?(?=\b(?:but|however|although)\b|[.!?;\n]|$)/gi
function rejectedText(value){ return answerOnly(value).match(rejection)||[] }
function positiveText(value){ return answerOnly(value).replace(rejection,' ') }
function deniedTags(messages=[],removed=[]){
  const rejected=messages.flatMap(rejectedText)
  return new Set([...removed,...interestMap.filter(([re,tag])=>tag!=='Transit'&&rejected.some(t=>re.test(t))).map(([,tag])=>tag)])
}
export function sanitizeInterests(values=[],messages=[],removed=[]){
  const denied=deniedTags(messages,removed)
  return unique(values.filter(t=>typeof t==='string'&&t.trim())).filter(tag=>!denied.has(tag)&&!interestMap.some(([re,category])=>denied.has(category)&&re.test(tag)))
}
export const infer = text => {
  const positive=positiveText(text), denied=deniedTags([text])
  return interestMap.filter(([re,tag])=>!denied.has(tag)&&re.test(tag==='Transit'?answerOnly(text):positive)).map(([,tag])=>tag)
}
function context(profile={}){
  const answers=(profile.messages||[]).map(answerOnly)
  const positive=answers.map(positiveText).join(' ')
  const denied=deniedTags(answers,profile.removed||[])
  const explicit=sanitizeInterests(profile.interests||[],answers,profile.removed||[])
  const active=unique([...explicit,...answers.flatMap(infer)]).filter(tag=>!denied.has(tag))
  const text=explicit.join(' ')+' '+positive
  const business=active.includes('Small business')||active.includes('Food')
  const operational=business&&/\b(?:signed (?:a |the |my )?lease|lease (?:is )?signed|signing (?:a |the |my )?lease|about to sign|already leased|leased (?:a |the |my )?(?:space|shop|store|premises)|opening in|open in|launching in|opens? (?:in |next |this )|permit|licen[cs]|inspection|zoning)\b/i.test(positive)
  const imminent=operational&&/\b(?:signed|opening in|open in|launching in|opens? (?:in |next |this )|eight weeks|8 weeks|two months|2 months)\b/i.test(positive)
  return {text,positive,active,denied,business,operational,imminent}
}
function dateDistance(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null
  return Math.round((Date.parse(value+'T12:00:00Z')-Date.parse(today()+'T12:00:00Z'))/86400000)
}
function storyRelevance(story,ctx){
  let value=0
  for(const [re,tag,ids] of interestMap){
    if(ctx.denied.has(tag)||!(ctx.active.includes(tag)||re.test(ctx.positive)))continue
    const index=ids.indexOf(story.id)
    if(index>=0)value+=Math.max(5,20-index*3)
    if((story.tags||[]).some(t=>t.toLowerCase()===tag.toLowerCase()))value+=9
  }
  const ownWords=unique(ctx.positive.toLowerCase().match(/\b[a-z]{5,}\b/g)||[]).filter(t=>!['about','would','looking','people','there','place','where','local','detroit','going','really','first','something','interested'].includes(t))
  const record=(story.title+' '+story.place+' '+(story.tags||[]).join(' ')).toLowerCase()
  value+=Math.min(18,ownWords.filter(t=>record.includes(t)).length*3)
  if(story.id==='stadium'&&!ctx.denied.has('Sports')&&!ctx.denied.has('Housing')&&/\b(?:stadium|detroit city fc|alumnifi|housing|youth|coach\w*|artists?|sports venues?)\b/i.test(ctx.positive))value+=35
  if(story.id==='lunar'&&ctx.active.includes('Food'))value+=22
  if(story.id==='riverfront'&&ctx.active.includes('Volunteering'))value+=26
  if(story.id==='council'&&ctx.active.includes('Local government'))value+=22
  if(story.id==='recreation'&&ctx.active.includes('Sports'))value+=20
  return value
}
export function personalFit(story,profile={}){
  if(story.earlierProfile)return false
  if(story.evidence==='live')return true
  const ctx=context(profile)
  return interestMap.some(([,tag,ids])=>!ctx.denied.has(tag)&&ctx.active.includes(tag)&&
    ids.includes(story.id))
}
function priorityScore(story,ctx,newestBatch){
  if(isBlocked(story))return -10000
  if(story.earlierProfile)return -5000
  const relevant=storyRelevance(story,ctx)
  let value=relevant
  const fresh=story.evidence==='live'
  // The model's priority reflects the investigation and user circumstances.
  // A new batch takes precedence over older investigations for this profile.
  if(fresh){
    const newest=!newestBatch||story.batch===newestBatch
    value+=newest?225:32
    if(Number.isInteger(story.priority)&&story.priority>=1&&story.priority<=5)value+=(6-story.priority)*15
    if(['Connection','Risk','Alternative'].includes(story.discovery_type))value+=7
  }
  const days=dateDistance(story.until||story.when)
  if((relevant>0||fresh)&&days!==null&&days>=0){
    if(days<=3)value+=25
    else if(days<=10)value+=17
    else if(days<=30)value+=8
  }
  const canAct=['Open','Ongoing','Upcoming','Limited'].includes(story.status)
  if(canAct&&story.action?.url)value+=10
  if(story.status==='Proposed')value-=8
  if(story.status==='Check first')value-=4
  const facts=story.facts||[]
  if(facts.length&&story.sources?.length)value+=Math.min(8,facts.length*2)
  if(story.connections?.length>0&&relevant>0)value+=5
  // A near-term opening makes the verified liaison route materially more useful
  // than a generic networking invitation or future stadium procurement lead.
  if(ctx.operational&&story.id==='business')value+=ctx.imminent?115:90
  if(ctx.operational&&story.id==='techtown')value-=20
  if(ctx.operational&&story.id==='stadium')value-=18
  if(story.id==='yesdetroit'&&!ctx.active.includes('Technology'))value-=35
  // A citywide development stays eligible regardless of coordinate coverage.
  // Distance is deliberately not inferred from approximate city or venue pins.
  return value
}
export function ranked(profile, live=[], city=home, filter = 'All', personalized = true) {
  const base=isDetroit(city)?detroit.map(s=>s.id==='stadium'?stadiumFor(profile,s):s):[]
  const entries=[...live,...base].filter(s=>filter==='All'||s.category===filter)
  if(!personalized)return entries
  const ctx=context(profile)
  const newestBatch=Math.max(0,...live.map(s=>Number.isFinite(s.batch)?s.batch:0))
  return entries.map((story,index)=>({story,index,score:priorityScore(story,ctx,newestBatch)}))
    .sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.story)
}
export function whyFirst(story,profile={}){
  if(!story)return ''
  if(isBlocked(story))return 'This route has a constraint to check before spending time on it.'
  if(story.priority_reason)return String(story.priority_reason).slice(0,240)
  const ctx=context(profile)
  if(ctx.operational&&story.id==='business')return 'Your opening plans make permits and local requirements worth checking early. A district business liaison can help you find the right route.'
  const days=dateDistance(story.until||story.when)
  if(days!==null&&days>=0&&days<=10){
    if(story.until)return /deadline|cutoff|due|closes|apply by/i.test(story.date||'deadline')?'The published cutoff is approaching. Check the requirements while there is still time to act.':'This event is coming up soon. Check how to take part and whether it fits your schedule.'
    return 'The published date is approaching. Check how to take part and whether it fits your schedule.'
  }
  if(story.reason)return String(story.reason).slice(0,220)
  if(story.id==='stadium')return story.why
  if(story.id==='lunar')return 'The usual market route is closed. This independent organizer has a separate interest process, with selection and prices still to confirm.'
  if(story.why)return story.why
  return 'This record provides a practical starting point. Confirm current details with the linked source.'
}
export const visibleStoryName = s => labels[s.id]||s.place||s.title
import {sameCity,keyFor} from './cityIdentity.js'
export {sameCity,keyFor}
export function readSaved(key, fallback) {
  try {return JSON.parse(localStorage.getItem(key)) || fallback} catch {return fallback}
}
export function writeSaved(key,value) {
  try {localStorage.setItem(key,JSON.stringify(value));return true} catch {return false}
}
export function loadCity(city) {
  const item=readSaved(keyFor(city),blankCity())
  const map = new Map(detroit.filter(s=>s.id!=='stadium').map(s=>[s.id,s]))
  const prior=item.profile||emptyProfile
  const clean=sanitizeInterests(prior.interests||[],prior.messages||[],prior.removed||[])
  const corrected=JSON.stringify(clean)!==JSON.stringify(prior.interests||[])
  const profile=corrected?{...prior,interests:clean,summary:profileText(prior),focus:''}:prior
  return {...blankCity(),...item,profile,live:corrected?(item.live||[]).map(s=>({...s,earlierProfile:true})):item.live||[],last:corrected?null:item.last,saved:(item.saved||[]).map(s=>map.get(s.id)||s)}
}
export async function post(path, data, signal){
  const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal})
  if(!res.ok)throw new Error('The local research service is unavailable. Try again in a moment.')
  return res
}
export async function* research(payload,signal) {
  const res=await post('discover',payload,signal)
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  try {
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      const lines=(rest+value).split('\n')
      rest=lines.pop()
      for(const line of lines)if(line.trim())yield JSON.parse(line)
    }
    if(rest.trim())yield JSON.parse(rest)
  } finally {reader.releaseLock()}
}
export const project = detroit.find(s=>s.id==='stadium')
export const viewpoints = stadiumPerspectives(project)
export const perspectivesFor = profile => stadiumFor(profile,project)
export const storyKey = s => s.id+(s.lens?'::'+s.lens:'')
export const isBlocked = s=>isPast(s)||s.recommended===false||s.status==='Closed'||s.status==='Past'||s.suitability==='Mismatch'
export function profileText(p){return p.messages.map(m=>m.split('\nAnswer: ').at(-1)).join(' ')}
export function storyHeading(s){
  if(s.id==='lunar')return 'Eastern Market’s regular applications are closed. This fair has its own form.'
  return s.title
}
export const provenance=(s,fresh)=>s.earlierProfile?'Earlier profile':s.evidence==='live'?(fresh.has(s.id)?'Just researched':'Previously researched'):'Detroit guide · Dec 12, 2026'
export const dayText=date=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
export const deadline=s=>s.when&&s.until&&s.until<s.when?s.until:s.when||s.until
export const sortedDates=stories=>stories.filter(s=>s.when||(s.evidence==='live'&&s.until)).sort((a,b)=>deadline(a).localeCompare(deadline(b)))
export function peopleFor(items){
  const uniquePeople=new Map()
  for(const story of items)for(const p of story.people||[]){
    const name=p.name?.trim()
    if(!name||!p.url||!p.role)continue
    const key=name.toLowerCase()
    if(!uniquePeople.has(key))uniquePeople.set(key,{...p,stories:[]})
    uniquePeople.get(key).stories.push(story)
  }
  return [...uniquePeople.values()]
}
export function artwork(story,city){
  if(!isDetroit(city))return '/village.png'
  if(story.id==='stadium'||/AlumniFi|Detroit City FC|DCFC stadium/i.test(story.title+story.place))return '/field.png'
  if(['eastern','lunar'].includes(story.id)||/eastern market/i.test(story.title+story.place))return '/market.png'
  if(['council','neighborhoods','riverfront','delray','historic','business','yesdetroit'].includes(story.id))return '/river.png'
  return '/village.png'
}
export function storyOrder(profile,city,live){
  const list = ranked(profile,live,city)
  if(!live.length&&isDetroit(city)&&!profile.messages.length&&!profile.interests.length){
    const head = list.find(s=>s.id==='lunar') || list[0]
    return head?[head,...list.filter(s=>s!==head)]:[]
  }
  return list
}
