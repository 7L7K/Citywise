import {useEffect,useLayoutEffect,useState,useRef,useMemo} from 'react'
import L from 'leaflet'
import {Store,Landmark,Users,Megaphone,MapPin,CalendarDays,Trees,GraduationCap,LibraryBig,Building2,ArrowUpRight,Plus,Minus,Navigation,List,Utensils,Volleyball,X} from 'lucide-react'
import BaseMap from './BaseMap'
import {isDetroit,isMapped,colors,filters,filterText,visibleStoryName} from './guide'
import './map-ui.css'

const mapColors={...colors,All:'#103d35','Heads up':'#b74b30'}
const byKind={Opportunity:Store,'Heads up':Megaphone,Community:Users,Decisions:Landmark}
const byName={stadium:Utensils,eastern:Store,lunar:CalendarDays,business:Building2,council:Landmark,neighborhoods:Landmark,dia:Landmark,riverfront:Trees,recreation:Volleyball,abford:Megaphone,techtown:GraduationCap,historic:LibraryBig,delray:Landmark}
export const iconFor=s=>byName[s?.id]||byKind[s?.category]||MapPin
const hasPoint=s=>isMapped(s)&&Math.abs(s.lat)<85.05113&&Math.abs(s.lng)<=180
const pointKey=s=>s.id+(s.lens?'::'+s.lens:'')

function fitDiscoveries(map,items,city){
  const points=items.filter(hasPoint).map(s=>[s.lat,s.lng])
  if(!points.length){map.setView([city.lat||42.3425,city.lng||-83.059],12,{animate:false});return}
  if(points.length===1){map.setView(points[0],13.5,{animate:false});return}
  const narrow=map.getSize().x<480
  map.fitBounds(L.latLngBounds(points),{
    paddingTopLeft:narrow?[34,112]:[62,104],
    paddingBottomRight:narrow?[34,72]:[78,70],
    maxZoom:13.5,animate:false,
  })
}

// Nearby discoveries share an anchored menu. Their source coordinates are never moved.
function groupPins(map,stories){
  const groups=[]
  const radius=map.getSize().x<480?29:32
  for(const story of stories){
    const p=map.latLngToContainerPoint([story.lat,story.lng])
    const group=groups.find(g=>Math.hypot(g.x-p.x,g.y-p.y)<radius)
    if(group){group.stories.push(story)}else{groups.push({x:p.x,y:p.y,stories:[story],key:pointKey(story)})}
  }
  return groups
}

export default function CityMap({city,items,selected,filter,onFilter,onSelect,onList,highlight,mode,personalized,mobileOpen,returnView}){
  const [map,setMap]=useState(null)
  const [tick,setTick]=useState(0)
  const [hover,setHover]=useState(null)
  const [openGroup,setOpenGroup]=useState(null)
  const [mapFailed,setMapFailed]=useState(false)
  const previousView=useRef(null)
  const current=useRef({items,city,selected});current.current={items,city,selected}
  const mapped=useMemo(()=>{
    const unique=new Map(items.filter(hasPoint).map(s=>[pointKey(s),s]))
    if(selected&&hasPoint(selected))unique.set(pointKey(selected),selected)
    return [...unique.values()]
  },[items,selected])
  const pointSignature=mapped.map(s=>`${pointKey(s)}@${s.lat},${s.lng}`).sort().join('|')
  const groups=useMemo(()=>map?groupPins(map,mapped):[],[map,mapped,tick])
  const citywide=items.filter(s=>!hasPoint(s))
  const approximate=mapped.some(s=>s.approximate)

  useEffect(()=>{
    if(!map)return
    let frame
    const refresh=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>setTick(t=>t+1))}
    const close=()=>setOpenGroup(null)
    const resize=()=>{if(!current.current.selected)fitDiscoveries(map,current.current.items,current.current.city)}
    const updateStatus=()=>setMapFailed(map.getContainer().dataset.tiles==='unavailable'&&!isDetroit(city))
    const observer=new MutationObserver(updateStatus)
    observer.observe(map.getContainer(),{attributes:true,attributeFilter:['data-tiles']})
    map.on('move zoom zoomend moveend resize viewreset',refresh)
    map.on('click dragstart zoomstart',close)
    map.on('resize',resize)
    updateStatus()
    return()=>{observer.disconnect();cancelAnimationFrame(frame);map.off('move zoom zoomend moveend resize viewreset',refresh);map.off('click dragstart zoomstart',close);map.off('resize',resize)}
  },[map,city])

  useLayoutEffect(()=>{
    if(!map)return
    map.invalidateSize({animate:false})
    setOpenGroup(null);setHover(null)
    if(selected&&hasPoint(selected)){
      if(!previousView.current)previousView.current={center:map.getCenter(),zoom:map.getZoom()}
      map.setView([selected.lat,selected.lng],Math.max(14,map.getZoom()),{animate:false})
    }else if(previousView.current&&returnView===true){
      map.setView(previousView.current.center,previousView.current.zoom,{animate:false});previousView.current=null
    }else{
      previousView.current=null
      fitDiscoveries(map,items,city)
    }
    setTick(t=>t+1)
  },[map,city.label,filter,pointSignature,selected?.id,mobileOpen,returnView])

  const openStory=story=>{setOpenGroup(null);onSelect?.(story)}
  const reset=()=>{if(map){setOpenGroup(null);fitDiscoveries(map,items,city)}}
  const size=map?.getSize()

  return <section className={'map-wrap cw-map'+(mobileOpen?' map-expanded':'')} aria-label={`Discoveries in ${city.name}`}>
    <BaseMap onReady={setMap}/>
    <div className="cw-map-filters filters" aria-label="Filter discoveries">{filters.map(f=><button key={f} type="button" className={'cw-map-filter pill'+(filter===f?' active':'')} aria-pressed={filter===f} onClick={()=>onFilter?.(f)}><span className="cw-map-dot" style={{background:mapColors[f]}}/>{filterText(f)}</button>)}</div>
    <div className="cw-map-markers markers">
      {groups.map((group,index)=>{
        const {stories,x,y,key}=group
        const active=stories.some(s=>selected&&pointKey(selected)===pointKey(s))
        const emphasized=stories.some(s=>highlight===s.id)
        const hovered=hover===key
        const opened=openGroup===key
        const story=stories.find(s=>selected&&pointKey(selected)===pointKey(s))||stories[0]
        const Icon=stories.length>1?MapPin:iconFor(story)
        const area=stories.length===1&&story.approximate
        const reverse=x>(size?.x||700)/2
        const featured=stories.some(s=>['stadium','eastern','abford'].includes(s.id))||index===0
        const label=stories.length>1?`${stories.length} discoveries nearby`:visibleStoryName(story)
        const menuWidth=(size?.x||700)<600?225:265
        const menuLeft=Math.max(8,Math.min(x+5,(size?.x||700)-menuWidth-28))-x+18
        const outside=x<-30||y<-30||x>(size?.x||700)+30||y>(size?.y||700)+30
        if(outside)return null
        return <div key={key} className={'cw-pin-holder'+(active?' is-selected':'')+(emphasized||hovered?' is-highlighted':'')+(opened?' is-open':'')+(reverse?' reverse':'')+(area?' is-area':'')} style={{left:x,top:y,'--pin':mapColors[story.category]||'#103d35'}}>
          <button type="button" className="cw-pin" aria-label={stories.length>1?`Explore ${stories.length} discoveries near ${story.place}`:`View ${story.title}${area?' · approximate area':''}`} aria-pressed={active} aria-expanded={stories.length>1?opened:undefined} onClick={()=>stories.length>1?setOpenGroup(opened?null:key):openStory(story)} onMouseEnter={()=>setHover(key)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(key)} onBlur={()=>setHover(null)}>
            <span className="cw-pin-symbol"><Icon size={20} strokeWidth={1.7}/>{stories.length>1&&<span className="cw-pin-count">{stories.length}</span>}</span>
            {(featured||hovered||emphasized||active)&&!opened&&<span className="cw-pin-tag">{area&&<small>Area</small>}<span>{label}</span><ArrowUpRight size={13}/></span>}
          </button>
          {opened&&<div className={'cw-map-cluster'+(y>(size?.y||700)-220?' rise':'')} style={{left:menuLeft,right:'auto'}} role="group" aria-label="Nearby discoveries"><div className="cw-map-cluster-heading"><span>Discoveries nearby</span><button type="button" aria-label="Close nearby discoveries" onClick={()=>setOpenGroup(null)}><X size={15}/></button></div>{stories.map(s=>{const GroupIcon=iconFor(s);return <button type="button" className="cw-map-cluster-story" key={pointKey(s)} onClick={()=>openStory(s)}><GroupIcon size={17} style={{color:mapColors[s.category]}}/><span><strong>{visibleStoryName(s)}</strong><small>{s.title}</small></span><ArrowUpRight size={14}/></button>})}</div>}
        </div>
      })}
    </div>
    {mapFailed&&<div className="cw-map-notice">The map is unavailable. Open any discovery from the list.</div>}
    {citywide.length>0&&<button className="cw-map-citywide" type="button" onClick={onList}><List size={15}/>{citywide.length} citywide {citywide.length===1?'discovery':'discoveries'}</button>}
    {approximate&&<div className="cw-map-precision">Dashed rings mark approximate areas</div>}
    <div className="cw-map-controls map-controls"><div><button type="button" aria-label="Zoom in" onClick={()=>map?.zoomIn(1)}><Plus size={19}/></button><button type="button" aria-label="Zoom out" onClick={()=>map?.zoomOut(1)}><Minus size={19}/></button></div><div><button type="button" aria-label="Recenter map" title="Show all mapped discoveries" onClick={reset}><Navigation size={17}/></button></div></div>
    {mobileOpen&&<button type="button" className="cw-map-close" onClick={onList}><X size={16}/>Back to discoveries</button>}
  </section>
}
