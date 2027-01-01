import {DoubleSide,Ray} from 'three'
import {nearBody} from './solids.mjs'
import {audit,relation,vec,startPoint,dims,trunkTop,postShapes} from './geometry.mjs'
import {raftProfile} from './raft.mjs'
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))

// Estimate material borne by a contact by distributing vertical columns
// to nearby undersides. This is a geometry proxy, not a resin force model.
// Nonzero winding counts overlaps once. An unpaired hit carries no volume.
export function loads(g,posts){
 const {min,max}=g.boundingBox,w=max.x-min.x,d=max.y-min.y
 const pitch=Math.max(.45,Math.sqrt(w*d/12500))
 const nx=Math.max(1,Math.ceil(w/pitch)),ny=Math.max(1,Math.ceil(d/pitch))
 const stepX=w/nx,stepY=d/ny,area=stepX*stepY
 const stats=new Map(posts.map(p=>[p.id,{area:0,volume:0}]))
 const bins=new Map(),size=5
 const cell=(x,y)=>Math.floor((x-min.x)/size)*1e5+Math.floor((y-min.y)/size)
 for(const p of posts){
  if(p.tipLink)continue
  const key=cell(...p.tip)
  if(!bins.has(key))bins.set(key,[])
  bins.get(key).push(p)
 }
 const diff=new Float64Array(130)
 const scale=127/Math.max(.1,max.z-min.z)
 let volume=0,peak=0,unassigned=0
 const ray=new Ray(vec([0,0,min.z-.01]),vec([0,0,1]))
 for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++){
  const x=min.x+(ix+.5)*stepX,y=min.y+(iy+.5)*stepY
  ray.origin.x=x;ray.origin.y=y
  const hits=g.boundsTree.raycast(ray,DoubleSide).sort((a,b)=>a.distance-b.distance)
  let winding=0,bottom
  for(const h of hits){
   if(!winding)bottom=h.point.z
   winding+=h.face.normal.z<0?1:-1
   const thickness=h.point.z-bottom
   if(winding||thickness<.005)continue
   volume+=thickness*area
   diff[Math.max(0,Math.round((bottom-min.z)*scale))]+=area
   diff[Math.min(129,Math.round((h.point.z-min.z)*scale)+1)]-=area
   const key=cell(x,y)
   let id=null,best=90
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    const near=bins.get(key+a*1e5+b)
    if(!near)continue
    for(const p of near){
     const [u,v,z]=p.tip
     const cost=(x-u)**2+(y-v)**2+(bottom-z)**2*(z>bottom?.65:.14)
     if(cost<best){id=p.id;best=cost}
    }
   }
   if(id===null){unassigned+=thickness*area;continue}
   const t=stats.get(id)
   t.volume+=thickness*area;t.area+=area
  }
 }
 let sum=0
 for(const x of diff){sum+=x;peak=Math.max(peak,sum)}
 return {stats,volume,peak,unassigned}
}

import {strength,gradeOf,shaftMinimum} from './strength.mjs'
export function sizeResin(j,g,prior,added,o={}){
 if(!added.length||j.mode!=='Resin'||o.grade===false)return
 const posts=prior.concat(added),links=relation({posts}),s=j.settings.Resin
 const {stats,volume,peak,unassigned}=loads(g,posts)
 const r=raftProfile(j)
 const job=!j.raft&&j.autoRaft&&g.boundingBox.min.z>r.height+r.lip?{...j,raft:{}}:j
 const height=Math.max(1,g.boundingBox.max.z-g.boundingBox.min.z)
 const mass=clamp(Math.max(Math.sqrt(volume/12000),Math.sqrt(peak/480)),.15,2.4)
 const protectedIds=new Set(prior.flatMap(p=>[p.parent,p.rootLink?.id,p.tipLink?.id]))
 const children=new Map()
 for(const p of posts)if(p.parent){
  if(!children.has(p.parent))children.set(p.parent,[])
  children.get(p.parent).push(p)
 }
 for(const p of added.slice().sort((a,b)=>Number(!!a.parent)-Number(!!b.parent))){
  if(p.manual||p.stick||p.replaces||protectedIds.has(p.id))continue
  const types=j.resinTypes||strength
  if(p.bridge){
   // Keep the original route when a custom bridge would enter the model.
   if(j.resinTypes){
    const natural=dims(j,p,links),grade=gradeOf(p,natural),type=types[grade]
    const q={...p}
    if(type.bridge!==strength[grade].bridge)q.ResinDiameter=Math.max(type.bridge,shaftMinimum(s,true,'Resin'))
    if(type.bridgeTip!==strength[grade].bridgeTip)q.bridgeTip=type.bridgeTip
    if((q.ResinDiameter!==p.ResinDiameter||q.bridgeTip!==p.bridgeTip)&&!audit(job,g,[q],links).size&&
       (dims(j,q,links).trunk<=natural.trunk||!nearBody(g,postShapes(job,q,links),s.clearance)))Object.assign(p,q,{grade})
   }
   continue
  }
  const a=stats.get(p.id),deps=children.get(p.id)||[]
  const base=startPoint(p,links)
  const low=clamp(1-(p.tip[2]-g.boundingBox.min.z)/(height*.3),0,1)
  const len=p.parent?vec(p.high).distanceTo(vec(base)):trunkTop(p)[2]-p.low[2]
  const burden=deps.reduce((v,q)=>v+stats.get(q.id).volume,0)
  const area=clamp(a.area/9,0,2),weight=clamp(a.volume/100,0,2.5)
  const score=(.44*weight+.27*area+.25*mass+.42*low+.085*Math.min(deps.length,5)+.12*Math.min(burden/135,2))
  const tall=!p.parent&&len>Math.max(18,s.stem*21)
  const sharedHeavy=!p.parent&&(deps.length>=4||burden>250)
  const boost=o.tough&&(sharedHeavy||tall&&len>26&&mass>.75)
  const grade=boost||score>=(o.heavy??1.15)&&(!p.parent||a.volume>=65)?'Heavy':
   score<(o.light??.55)&&!deps.length&&!tall?'Light':'Medium'
  const natural=dims(j,p,links)
  const scale=s.stem/strength.Light.shaft
  const broad=a.area>2.1||a.volume>50
  // Class already accounts for branch load. Do not multiply again in dims().
  const custom=types[grade].shaft!==strength[grade].shaft
  const width=custom?types[grade].shaft:strength[grade].shaft*scale
  const target=Math.max(s.minStem,width,Math.min(len/(p.parent?18:28),scale*1.60))
  const desired=grade==='Heavy'&&broad?Math.max(s.tip,s.low,Math.min(.38,s.tip*(o.tipUp??1.43))):
   grade==='Light'?Math.max(.15,Math.min(s.tip,s.tip*(o.tipDown??.8))):s.tip
  const intended=grade==='Light'&&natural.tip<=s.tip?desired:Math.max(natural.tip,desired)
  const contact=Math.min(.20,s.tip,intended)
  let stem=!custom&&grade==='Light'&&len<10?Math.min(target,natural.trunk):target
  // The angled bottom ring must start inside the host, including when the
  // host was thinned to get through a slot. Otherwise its lower edge can
  // print in mid-air before the first layer where the two shafts meet.
  if(p.parent){
   const parent=links.byId.get(p.parent)
   if(parent){
    const bound=dims(j,parent,links).trunk*(o.ratio??.84)
    stem=Math.min(stem,Math.max(s.minStem,bound))
   }
  }
  p.grade=grade
  // Enlarge only in available space. Manual width overrides and the
  // attachment positions are never changed by this pass.
  fit:for(const tip of o.tough&&natural.tip!==contact?[contact,natural.tip]:[contact]){
   for(const fraction of [1,.5,.2,0]){
   const q={...p,fixedShaft:true,ResinDiameter:natural.trunk+fraction*(stem-natural.trunk),contact:tip}
   if(!audit(job,g,[q],links).size&&
      (q.ResinDiameter<=natural.trunk||!nearBody(g,postShapes(job,q,links),s.clearance))){
    p.ResinDiameter=q.ResinDiameter;p.fixedShaft=true
    if(Math.abs(q.contact-natural.tip)>.001)p.contact=q.contact
    break fit
   }
   }
  }
 }
 return {volume,peak,unassigned}
}
