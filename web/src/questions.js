// A retrieved unknown can concern a personal preference, or something only the
// publisher can verify. Ask about only the former. Never fill the answer in.
const prompts = [
  [/build.out|remodel|change of use|scope of (?:work|construction)/i, /remodel|renovat|adding (?:an? )?(?:hood|oven)|no construction|no changes|plumbing|electrical work/i,
    'What changes do you plan to make to the space, if any?'],
  [/bedroom|unit sizes?|unit mix/i, /\b(?:studio|(?:one|two|three|four|\d+)[ -]?(?:bed|br)\w*)\b/i,
    'What size home would work for you? That can narrow which listings are worth checking.'],
  [/transit access|bus route|without a car|transportation|transit connection/i, /\b(?:\d+\s*(?:minutes?|mins?|hours?)|half an hour|bus (?:number |route )?\d+)\b/i,
    'How much travel time each way would work for you by transit?'],
  [/shift times|season dates|volunteer (?:hours|openings)|weekend hours|practice schedule/i, /\b(?:weekends?|weekdays?|evenings?|mornings?|afternoons?|saturdays?|sundays?|after work)\b/i,
    'Which days or times could you reliably give to this?'],
  [/how to join a partner|partner affiliation|participating (?:groups?|organizations?)/i, /\b(?:already (?:work|belong|partner)|member of|no affiliations?|not a member)\b/i,
    'Do you already work with a local business support group, or would you like help finding one?'],
  [/required licenses|business (?:license|registration)|holds? (?:a |the )?(?:license|permit)/i, /\b(?:licensed|unlicensed|have (?:a |my )?(?:license|permit)|no (?:license|permit))\b/i,
    'Are you already operating with a business license, or still planning your first application?'],
  [/stall fees|booth (?:fees|costs)|vendor (?:rules and )?fees/i, /\b(?:no fees|free only|shared booth|split a booth|no booth fee)\b/i,
    'Would you be open to sharing a booth, or should I look for options with no upfront fee?']
]

export function withPersonalQuestion(stories, profile) {
  if (stories.some(s => s.follow_up)) return stories
  const history = (profile.messages||[]).join('\n')
  const answers = (profile.messages||[]).map(m=>m.split('\nAnswer: ').at(-1)).join(' ')
  for(const [gap, already, question] of prompts) {
    if(already.test(answers)||history.includes(question)) continue
    const match=stories.find(s=>s.evidence==='live' && !s.earlierProfile && s.suitability!=='Mismatch'
      && !['Closed','Past'].includes(s.status) && s.facts?.length && s.unknowns?.some(item=>gap.test(item)))
    if(match) return stories.map(s=>s===match?{...s,follow_up:question,follow_up_origin:'research-gap'}:s)
  }
  return stories
}
