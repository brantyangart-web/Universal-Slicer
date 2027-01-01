import {raftProfile,easyReleaseRaft} from './raft.mjs'
import {tr} from './check-panel.mjs'

// Draw the section at equal X/Z scale. The deck continues beyond the left edge.
export function raftSection(s){
 const {height,flare,lip,shelf}=raftProfile({mode:'Resin',settings:{Resin:s}})
 const scale=Math.min(62/flare,50/(height+lip))
 const end=40+scale*flare,top=62-scale*(height+lip),deck=62-scale*height
 const start=end-scale*shelf
 const preset=Object.entries(easyReleaseRaft).every(([k,v])=>Math.abs(s[k]-v)<1e-6)
 const name=preset?tr('Easy-release','易拆底筏'):tr('Custom profile','自定义截面')
 const mm=v=>+v.toFixed(3)+' mm'
 return `<svg viewBox="0 0 112 76" aria-hidden="true">
  <path d="M6 62 V${deck} H${lip?40:end} ${lip?'L'+start+' '+top+' H'+end:''} L40 62 Z" fill="#615baa" stroke="#c8b8ff" stroke-width="1.4"/>
  <path d="M6 64 H106" fill="none" stroke="#8c789b" stroke-width="2"/>
  <path d="M40 ${deck} V62" fill="none" stroke="#d5c6ff" stroke-dasharray="2 2"/>
  ${lip?'<path d="M'+start+' '+top+' H'+end+'" fill="none" stroke="#ffbe33" stroke-linecap="round" stroke-width="3"/>':''}
 </svg><div><b>${name}</b>
 <span>${tr('Deck','底厚')} ${mm(height)} · ${tr('Rise','抬高')} ${mm(lip)}</span>
 <span>${tr('Flare','外扩')} ${mm(flare)} · <em>${tr('Lip','顶缘')} ${mm(lip?shelf:0)}</em></span></div>`
}
export function bindRaftSection($,s,number){
 if(!$('raftSection'))return
 for(const k of Object.keys(easyReleaseRaft)){
  const el=$(k)
  if(el)el.oninput=()=>{if(el.value!=='')$('raftSection').innerHTML=raftSection({...s,[k]:number(el)})}
 }
}
