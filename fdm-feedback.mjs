import {index,ray} from './geometry.mjs'
import {treeSettings,withContactGap} from './fdm-mesh.mjs'
import {inspect} from './fdm-auto.mjs'
import {fillPlate} from './fdm-plate.mjs'
import {printable} from './fdm-printable.mjs'
import {rescue} from './fdm-rescue.mjs'
import {solvedPoints} from './markers.mjs'

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const dirs=[[0,0],...[.12,.25,.38].flatMap(r=>Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4)*r,Math.sin(i*Math.PI/4)*r]))]

// Preserve all old tips, rows, sheets and links. This pass only appends
// new short contacts or independent cut-away routes in a worker copy.
export function augment(raw,j,spots){
 const s=treeSettings(j),g=index(raw),points=[]
 const before=inspect(j,g,raw)
 if(before.flags||!j.forest||s.plateOnly||!s.hybrid||s.gap>0||j.forest.stale)return null
 const old=[...j.forest.tips.map(t=>t.p),...j.posts.map(p=>p.tip),...solvedPoints(j.parts[0])]
 for(const [z,x,y] of spots.slice().sort((a,b)=>b[3]-a[3]).slice(0,400)){
  const options=[]
  for(const [u,v] of dirs){
   const a=[x+u,y+v,z-s.layer*.5]
   for(const sign of [-1,1]){
    const q=ray(g,a,[0,0,sign],sign>0?.13:1.2)
    if(!q||q.face.normal.z>-.06)continue
    const p=q.point.toArray()
    if(old.some(v=>dist(v,p)<.32)||points.some(v=>dist(v,p)<.4))continue
    options.push({p,cost:.55*q.distance+Math.hypot(u,v)+.1*q.face.normal.z})
   }
  }
  if(!options.length)continue
  const [first,...alt]=options.sort((a,b)=>a.cost-b.cost)
  points.push([...first.p,null,true,alt.slice(0,4).map(q=>q.p)])
  if(points.length>=Math.min(160,1000-j.forest.tips.length))break
 }
 const count=j.posts.length
 if(s.sticks&&j.treeOptions?.ribs!==false)rescue(j,g,{contacts:points.map(p=>p.slice(0,3))})
 const free=points.filter(p=>!j.posts.some(q=>dist(q.tip,p)<.28))
 const parts=j.forest.parts.map(p=>({kind:p.kind,raw:{rows:p.rows}})),tips=[],roots=[]
 const n=parts.length,v={...s,gap:0}
 // A rotated forest has oriented pads. Keep its existing local axes intact.
 if(!j.forest.yaw&&j.forest.tips.length<1000)fillPlate(g,free,v,parts,tips,roots)
 // A path repair must not append an unbraced free-standing pole to a
 // completed Sturdy layout. Retain the additions on existing hosts only.
 if(['sturdy','automatic'].includes(s.stability)&&roots.length){tips.length=0;roots.length=0}
 if(tips.length){
  const extra=parts.slice(n).map(({kind,raw,exit})=>({kind,exit,rows:raw.rows}))
  if(s.detail)printable(g,extra,v)
  const fresh={tips:tips.map(t=>({p:t.p.slice(0,3),rescue:true,top:t.top,exit:t.exit,stick:!!t.stick,post:!!t.post,contact:true})),parts:extra,signature:JSON.stringify(v)}
  const placed=s.gap?withContactGap(fresh,g,s.gap,s.layer):fresh
  j.forest={...j.forest,tips:[...j.forest.tips,...placed.tips],parts:[...j.forest.parts,...placed.parts],roots:j.forest.roots+roots.length,bases:j.forest.bases+roots.length}
 }
 const added=tips.length+j.posts.length-count
 if(!added||j.forest.tips.length>1000||j.forest.parts.length>40000)return null
 const after=inspect(j,g,raw)
 if(after.flags||after.left>before.left)return null
 return {forest:j.forest,posts:j.posts,next:j.next,added,left:after.left}
}

export function improves(before,after){
 for(const area of ['first','early','anchors'])if(before[area]&&after[area]?.pad<before[area].pad)return false
 if(after.incomplete>before.incomplete)return false
 return after.spots.length<before.spots.length&&after.area<=before.area+.00001&&
  after.retractions<=before.retractions*1.12&&(!after.warning||before.warning)
}
