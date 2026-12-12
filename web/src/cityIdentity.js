export const legacyKeyFor = city => 'citywise.v2.'+city.country+'.'+city.label
const coordinate = value => Number.isFinite(Number(value)) ? Number(value).toFixed(4) : ''
export function cityId(city) {
  if(!city) return ''
  if(city.country==='US'&&!city.ambiguous) return ['US',city.name||city.label?.split(',')[0],city.region||city.label?.split(',').at(-1)?.trim()].join('|')
  return [city.country,city.region||'',coordinate(city.lat),coordinate(city.lng)].join('|')
}
export const sameCity = (a,b) => !!a && !!b && cityId(a)===cityId(b)
export const keyFor = city => city.country==='US'&&!city.ambiguous ? legacyKeyFor(city) : legacyKeyFor(city)+'.'+cityId(city)
