// Previously researched project perspectives, checked December 12, 2026.
// These illustrate different questions about one project. Live investigations
// remain separate and must never be labeled as completed by this selector.
const agreement = 'https://detroitmi.gov/sites/detroitmi.localhost/files/2025-11/DCFC%20Stadium%20Community%20Benefits%20PDD%20Report%20and%20Cover%20Letter.pdf'
const club = 'https://www.detcityfc.com/news/2025/11/25/city-council-approves-alumnifi-field/'
const state = 'https://www.michigan.gov/egle/newsroom/mi-environment/2026/11/05/detroit-city-football-club'
const operator = 'https://www.alumnififield.com/ovg-hospitality-announced-as-exclusive-food-and-beverage-provider/'
const suppliers = 'https://www.oakviewgroup.com/supplier-diversity/'
const contact = 'https://www.detcityfc.com/club/contact-us/'
const p37 = agreement + '#page=37'
const p38 = agreement + '#page=38'
const source = (title,url) => ({title,url})
const fact = (text,url) => ({text,url})
const relation = (from,to,relation,url) => ({from,to,relation,url})

export function stadiumPerspectives(originalStory = {}) {
  const base = {
    ...originalStory,
    id:'stadium', project:'AlumniFi Field', place:'Corktown',
    lat:originalStory.lat ?? 42.3299, lng:originalStory.lng ?? -83.0845,
    approximate:true, location_label:'Approximate AlumniFi Field development area',
    evidence:'previous', checked_at:'December 12, 2026', when:null, until:null,
    research_note:'Previously researched project perspectives · December 12, 2026',
  }
  return [
    {
      ...base, lens:'Local suppliers', category:'Opportunity', status:'Check first',
      title:'Who is choosing the stadium’s local suppliers?',
      summary:'A community commitment leads to OVG, the operator preparing the food program. Check eligibility before registering.',
      why:'If you want local customers, identifying the operator gives you a specific organization to approach while requirements develop.',
      date:'Stadium planned for spring 2028',
      details:[
        'The connection runs from the project’s local business provisions to its named hospitality operator, then to that operator’s supplier process. Each step has its own source below.',
        'This is a developing lead. The general supplier network is a separate process from selection for this stadium. Ask about the stadium program before spending time preparing an application.'
      ],
      facts:[
        fact('The agreement includes Detroit-based vendors in at least half of outside vendor opportunities for five years after opening.',p37),
        fact('DCFC selected OVG to run AlumniFi Field’s food and beverage program, including Detroit food providers.',operator),
        fact('OVG’s diversity portal requires at least 51% ownership and management by listed underrepresented groups. Registration requests applicable certifications and can lead to bid invitations.',suppliers)
      ],
      unknowns:['Whether stadium-specific vendor applications are open','Stadium selection dates, fees and requirements','Whether your business qualifies for the separate supplier diversity network'],
      people:[{name:'Oak View Group',role:'Hospitality operator and supplier program',url:operator},{name:'Detroit City FC',role:'Developer responsible for community commitments',url:p37}],
      sources:[source('City agreement · Vendor provision, page 37',p37),source('Stadium · Operator announcement',operator),source('OVG · Supplier eligibility and process',suppliers)],
      connections:[relation('Detroit City FC','Oak View Group','Selected to run food and beverage at AlumniFi Field',operator),relation('Oak View Group','Supplier diversity network','Operates registration and potential bid invitation process',suppliers)],
      action:{label:'Check supplier eligibility',url:suppliers},
      question:'Who manages local vendor selection for AlumniFi Field? Could you share the expected selection dates, requirements and options for businesses outside the supplier diversity program?',
      tags:['Small business','Food','Local government'],
    },
    {
      ...base,lens:'Housing',category:'Decisions',status:'Check first',
      title:'The housing figures changed. What do they mean?',
      summary:'An earlier release described 76 affordable homes. A later state update describes 104 total homes with 68 income-restricted.',
      why:'If housing or neighborhood change matters to you, comparing the published plans gives you a precise question for the project team.',
      date:'Housing forecast · March 2029',when:null,when_month:'2029-03',
      details:[
        'These figures use different affordability descriptions. They do not establish that a promise was broken or explain which agreement currently governs the project.',
        'Ask for the amended housing documents and restriction terms, then compare the same categories. The listed occupancy month is a project forecast, not an application opening.'
      ],
      facts:[
        fact('The November 25, 2025 club release described 76 affordable units for households earning 40–80% of area median income.',club),
        fact('The November 5, 2026 state update describes 104 homes, including 68 for households earning 60–80% of area median income.',state),
        fact('The state update forecasts occupancy for the mixed-use building in March 2029.',state)
      ],
      unknowns:['Why the published unit counts and affordability descriptions differ','Which amended housing restrictions apply','Application dates, rent levels and your eligibility'],
      people:[{name:'Detroit City FC',role:'Project developer and earlier housing announcement',url:club},{name:'Michigan EGLE',role:'Grant agency publishing the later mixed-use update',url:state}],
      sources:[source('DCFC · November 25, 2025 approved project description',club),source('Michigan EGLE · November 5, 2026 housing update',state),source('DCFC · Project contact route',contact)],
      connections:[relation('Michigan EGLE','AlumniFi Field mixed-use development','Awarded a $1 million brownfield grant for the housing and commercial component',state)],
      action:{label:'Ask the project team for updated plans',url:contact},
      question:'I am following housing at the AlumniFi Field development. The 2025 club release and November 2026 state update give different unit counts and affordability ranges. Which revised housing documents and restrictions apply, and when will application information be published?',
      tags:['Housing','Local government','New in town'],
      time_note:'March 2029 is the published forecast month. No exact occupancy day or application opening has been confirmed.',
    },
    {
      ...base,lens:'Youth pathways',category:'Community',status:'Upcoming',
      title:'A stadium commitment with a route for Detroit youth',
      summary:'The agreement describes school-linked mentorship and a neighborhood mini-pitch. Participation details still need confirmation.',
      why:'The participation process and its organizers remain useful questions for anyone following the youth commitment.',
      date:'Mini-pitch commitment · Dec 31, 2028',when:'2028-12-31',
      details:[
        'These are commitments to future programs and facilities. A funding promise alone does not provide a place for a student or a reservation for a team.',
        'Ask the club to connect you with the school or community staff coordinating delivery. A basketball coach could explore the sports-career pathway without assuming that a soccer facility serves their program.'
      ],
      facts:[
        fact('DCFC commits to mentorship with Detroit Public Schools Community District for Detroit high-school-aged youth, beginning by stadium opening.',p37),
        fact('The agreement commits at least $100,000 for a mini-pitch in the impact area, completed by December 31, 2028.',p38)
      ],
      unknowns:['Mentorship intake dates, capacity and selection','Which staff are currently coordinating with schools','Mini-pitch location, delivery status and community booking process'],
      people:[{name:'Detroit City FC',role:'Developer committing to deliver youth benefits',url:p37},{name:'Detroit Public Schools Community District',role:'Named partner for the planned mentorship program',url:p37}],
      sources:[source('City agreement · Youth mentorship, page 37',p37),source('City agreement · Mini-pitch deadline, page 38',p38),source('DCFC · Community contact route',contact)],
      connections:[relation('Detroit City FC','Detroit Public Schools Community District','Committed to develop a youth mentorship program together',p37)],
      action:{label:'Ask about the youth pathway',url:contact},
      question:'I would like to understand the stadium’s mentorship and mini-pitch commitments. Who is coordinating the school partnership, when will students be able to participate, and how can community coaches contribute?',
      tags:['Sports','Education','Community'],
    },
    {
      ...base,lens:'Local arts',category:'Opportunity',status:'Check first',
      title:'A public-art commitment worth asking about early',
      summary:'The stadium’s community package includes local-history installations. Artist selection and commissions remain unconfirmed.',
      why:'For an artist or cultural organization, a documented allocation gives you a focused starting point for asking who commissions the work.',
      date:'Part of the planned development',
      details:[
        'An announced budget supports asking about the commissioning process. It does not establish that an artist call is open or that any individual qualifies.',
        'Ask who is curating the installations, how community voices are represented and whether a public selection process will be announced.'
      ],
      facts:[fact('The club’s approved-project announcement includes $50,000 for artistic and cultural installations honoring area history and Southwest Hospital.',club)],
      unknowns:['Curator, commissioning process and application dates','Selection criteria, artist compensation and project scope','Whether a public call is planned or already completed'],
      people:[{name:'Detroit City FC',role:'Developer publishing the cultural investment commitment',url:club}],
      sources:[source('DCFC · Approved community benefits, November 25, 2025',club),source('DCFC · Contact the club',contact)],
      connections:[relation('Detroit City FC','Local-history art installations','Announced a $50,000 cultural investment commitment',club)],
      action:{label:'Ask about artist selection',url:contact},
      question:'I am interested in the AlumniFi Field art installations honoring neighborhood history and Southwest Hospital. Who is coordinating artist selection, is a public call planned, and how can local artists or cultural organizations learn the scope and timing?',
      tags:['Arts & culture','Small business','Community'],
    },
  ]
}

const signals = [
  ['Local suppliers', /\b(?:food|baker\w*|bakery|cater\w*|restaurant|vendor\w*|supplier\w*|small business|business owner|entrepreneur\w*|customers?)\b/gi],
  ['Housing', /\b(?:housing|rent\w*|homeowner\w*|affordable|neighbou?rhood|new in town|newcomer|moved|local government|traffic|parking)\b/gi],
  ['Youth pathways', /\b(?:coach\w*|parent\w*|children|kids|youth|school\w*|basketball|mentorship)\b/gi],
  ['Local arts', /\b(?:artist\w*|public art|arts|mural\w*|cultural organi[sz]ation\w*)\b/gi],
]
function answerOnly(message) {
  return String(message).split(/\nAnswer:\s*/i).at(-1)
}
function cleaned(text) {
  return String(text).replace(/\b(?:not interested in|no longer interested in|don['’]t (?:want|need|have|own|run|coach)|do not (?:want|need|have|own|run|coach)|not focused on|not looking for|not (?:a|an)|without)\s+.*?(?=\b(?:but|however|although)\b|[.!?;\n]|$)/gi,' ')
}
function lensIn(text,removed=[]) {
  let winner, at=-1
  const suppressed=new Set(removed)
  for(const [lens,re] of signals) {
    if((lens==='Local suppliers'&&(suppressed.has('Small business')||suppressed.has('Food')))
      ||(lens==='Youth pathways'&&(suppressed.has('Sports')||suppressed.has('Education')))
      ||(lens==='Housing'&&suppressed.has('Housing'))
      ||(lens==='Local arts'&&suppressed.has('Arts & culture')))continue
    for(const match of cleaned(text).matchAll(re)) {
      if(match.index>at) { at=match.index; winner=lens }
    }
  }
  return winner
}
export function stadiumFor(profile = {}, originalStory = {}) {
  const versions=stadiumPerspectives(originalStory)
  const removed=profile.removed||[]
  let selected
  for(const message of [...(profile.messages || [])].reverse()) {
    selected=lensIn(answerOnly(message),removed)
    if(selected) break
  }
  selected ||= lensIn((profile.interests || []).join(' '),removed)
  if(!selected)return {...originalStory,id:'stadium',lens:'Community overview',
    title:'Follow the stadium community commitments',
    summary:'Published commitments cover housing, local suppliers and youth programs. Read the records for current details.',
    why:'This is general city research. Its relevance to your circumstances has not been established.',
    question:'Where can I find current updates on delivery of the stadium community commitments?',
    tags:['Local government'],general:true}
  return versions.find(story=>story.lens===selected)
}
