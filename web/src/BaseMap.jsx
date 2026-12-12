import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './basemap.css';

const NEIGHBORHOODS = [
  ['CORKTOWN',42.3324,-83.0716], ['MEXICANTOWN',42.3212,-83.1025],
  ['MIDTOWN',42.3528,-83.0644], ['NEW CENTER',42.3699,-83.0771],
  ['EASTERN MARKET',42.3521,-83.0393], ['DOWNTOWN',42.333,-83.0434],
  ['WOODBRIDGE',42.3509,-83.083], ['NORTH END',42.383,-83.067],
  ['LAFAYETTE PARK',42.3405,-83.0202], ['WEST VILLAGE',42.3587,-82.9989],
  ['SOUTHWEST DETROIT',42.3083,-83.125], ['DELRAY',42.293,-83.1157],
  ['BOSTON EDISON',42.3798,-83.0924],
  ['WINDSOR',42.3047,-83.0268], ['BELLE ISLE',42.3427,-82.972],
];
const ROAD_LABELS = [
  ['Michigan Ave',42.3345,-83.0918,-12], ['Woodward Ave',42.3615,-83.066,-60],
  ['Gratiot Ave',42.365,-83.0264,-46], ['Grand River Ave',42.3618,-83.0924,32],
  ['W Vernor Hwy',42.3163,-83.1141,-5], ['Jefferson Ave',42.3444,-83.0017,-26],
  ['W Grand Blvd',42.369,-83.0891,0], ['W Warren Ave',42.3532,-83.101,0],
  ['Trumbull',42.344,-83.0707,-64], ['Cass Ave',42.3488,-83.0594,-61],
];

/** A real map instance is returned to the parent for markers, controls and city changes. */
export default function BaseMap({ onReady }) {
  const container = useRef(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const map = L.map(node, {
      center: [42.348, -83.065], zoom: 12, minZoom: 3, maxZoom: 18,
      zoomControl: false, attributionControl: false, preferCanvas: true,
      zoomSnap: .5, zoomDelta: .5, scrollWheelZoom: true,
      keyboard: true, fadeAnimation: true, worldCopyJump: true,
    });
    map.getContainer().setAttribute('aria-label', 'Interactive map of your city');
    const attribution = L.control.attribution({ prefix: false, position: 'bottomright' }).addTo(map);
    const onlineAttribution = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>';
    const localAttribution = '<a href="https://data.detroitmi.gov" target="_blank" rel="noreferrer">City of Detroit open data</a> · Great Lakes hydrography';
    let mode = null;
    const pane = (name,z) => { map.createPane(name); map.getPane(name).style.zIndex = z; map.getPane(name).style.pointerEvents = 'none'; };
    pane('onlineBase',150); map.getPane('onlineBase').style.filter='saturate(.35) brightness(1.04)'; pane('localLand', 160); pane('localWater', 165); pane('localParks', 170);
    pane('localRoadCasing',175); pane('localRoads',180); pane('localLabels',190);
    const local = L.layerGroup().addTo(map);
    const labels = L.layerGroup();
    const roads = [];
    let active = true;
    let localAvailable = true;
    let tileSuccess = 0;
    const online = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, minZoom: 3, crossOrigin: 'anonymous',
      keepBuffer: 2, updateWhenIdle: true, pane:'onlineBase',
    });
    // Detroit has a real, locally stored vector map. Other cities use online tiles.
    const inDetroit = () => {
      const c=map.getCenter(); return localAvailable && c.lat>42.25 && c.lat<42.46 && c.lng>-83.25 && c.lng<-82.91 && map.getZoom()>=11;
    };
    const syncLayers = () => {
      if (inDetroit()) {
        node.dataset.map='local';
        if(!map.hasLayer(online)) online.addTo(map);
        if(!map.hasLayer(local)) map.addLayer(local);
        if(!map.hasLayer(labels)) map.addLayer(labels);
        if(mode !== 'local'){if(mode===null)attribution.addAttribution(onlineAttribution);attribution.addAttribution(localAttribution);mode='local';}
      } else {
        node.dataset.map='online';
        if(!map.hasLayer(online)) online.addTo(map);
        if(map.hasLayer(local)) map.removeLayer(local);
        if(map.hasLayer(labels)) map.removeLayer(labels);
        if(mode !== 'online'){attribution.removeAttribution(localAttribution);if(mode===null)attribution.addAttribution(onlineAttribution);mode='online';}
      }
      const z=map.getZoom();
      node.classList.toggle('city-map-detailed',z>=14);
      node.classList.toggle('city-map-wide',z<12);
      for(const {layer,kind,casing} of roads) layer.setStyle(roadStyle(kind,z,casing));
    };
    online.on('tileload',()=>{tileSuccess++;node.dataset.tiles='online';});
    online.on('tileerror',()=>{if(tileSuccess===0) node.dataset.tiles='unavailable';});
    Promise.all(['roads','parks','water','boundary'].map(name=>fetch(`/map/${name}.json`).then(r=>{
      if(!r.ok) throw new Error(`Map data ${name} unavailable`);return r.json();
    }))).then(([streetData,parks,water,boundary])=>{
      if(!active)return;
      L.geoJSON(boundary,{pane:'localLand',style:{stroke:false,fillColor:'#f5f1e7',fillOpacity:1},interactive:false}).addTo(local);
      L.geoJSON(water,{pane:'localWater',style:{color:'#94c8d8',weight:.7,fillColor:'#aad6e4',fillOpacity:1},interactive:false}).addTo(local);
      L.geoJSON(parks,{pane:'localParks',style:{color:'#c0ceb1',weight:.5,fillColor:'#cbd6bd',fillOpacity:.85},interactive:false}).addTo(local);
      for(const kind of ['local','major','highway']){
        for(const casing of [true,false]){
          const data={type:'FeatureCollection',features:streetData.features.filter(f=>f.properties.kind===kind)};
          const layer=L.geoJSON(data,{pane:casing?'localRoadCasing':'localRoads',style:roadStyle(kind,map.getZoom(),casing),interactive:false,smoothFactor:1.1}).addTo(local);
          roads.push({layer,kind,casing});
        }
      }
      for(const [label,lat,lng] of NEIGHBORHOODS) L.marker([lat,lng],{pane:'localLabels',interactive:false,keyboard:false,icon:L.divIcon({className:'city-map-label',html:`<span>${label}</span>`,iconSize:[180,24],iconAnchor:[90,12]})}).addTo(labels);
      for(const [label,lat,lng,rotate] of ROAD_LABELS) L.marker([lat,lng],{pane:'localLabels',interactive:false,keyboard:false,icon:L.divIcon({className:'city-map-street',html:`<span style="transform:rotate(${rotate}deg)">${label}</span>`,iconSize:[150,22],iconAnchor:[75,11]})}).addTo(labels);
      L.marker([42.343,-83.062],{pane:'localLabels',interactive:false,keyboard:false,icon:L.divIcon({className:'city-map-cityname',html:'<span>Detroit</span>',iconSize:[220,70],iconAnchor:[110,35]})}).addTo(labels);
      L.marker([42.3238,-83.027],{pane:'localLabels',interactive:false,keyboard:false,icon:L.divIcon({className:'city-map-river',html:'<span>Detroit River</span>',iconSize:[220,36],iconAnchor:[110,18]})}).addTo(labels);
      node.dataset.map='local'; syncLayers();
    }).catch(()=>{
      if(!active)return;
      localAvailable=false;syncLayers();
    });
    map.on('moveend zoomend',syncLayers);
    syncLayers();
    const observer = new ResizeObserver(()=>map.invalidateSize({animate:false}));
    observer.observe(node);
    ready.current?.(map);
    return ()=>{active=false;observer.disconnect();ready.current?.(null);map.remove();};
  }, []);
  return <div ref={container} className="city-base-map" />;
}

function roadStyle(kind,z,casing){
  const scale=Math.pow(1.17,z-12);
  const width=kind==='highway'?4.3:kind==='major'?2.7:1.15;
  return {color:casing?(kind==='highway'?'#d4c6a8':'#e4e0d7'):(kind==='highway'?'#eddfbe':'#fffefa'),weight:(width+(casing?.8:0))*scale,opacity:1,lineCap:'round',lineJoin:'round',interactive:false};
}
