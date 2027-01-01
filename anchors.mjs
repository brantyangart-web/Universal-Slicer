import {stickRadius} from './solids.mjs'
import {configFor} from './models.mjs'
import {arr,vec,postShapes,relation} from './geometry.mjs'

// Reference an editable primitive, never a triangle index. Re-meshing and
// changing diameters leave this attachment on the same part of the host.
const kinds=['Shaft','Elbow','Upper taper','Lower taper','Foot','Stick','Join']
export const hosts=p=>[p.rootLink?.id,p.tipLink?.id].filter(id=>id!=null)
export function dependencies(p){
 const ids=hosts(p)
 if(p.parent)ids.push(p.parent)
 return ids
}
export function dependsOn(links,id,ancestor){
 const todo=[id],seen=new Set()
 while(todo.length){
  const next=todo.pop()
  if(next===ancestor)return true
  const p=links.byId.get(next)
  if(!p||seen.has(next))continue
  seen.add(next);todo.push(...dependencies(p))
 }
 return false
}
// Delete only connectors whose anchoring support also disappeared.
export function withConnectors(posts,removed){
 const ids=new Set(removed),children=new Map()
 for(const p of posts)for(const id of hosts(p)){
  if(!children.has(id))children.set(id,[])
  children.get(id).push(p.id)
 }
 for(const id of ids)for(const child of children.get(id)||[])ids.add(child)
 return ids
}
export function validateLinks(j){
 const links=relation(j)
 for(const p of j.posts)for(const ref of [p.rootLink,p.tipLink]){
  if(ref===undefined)continue
  if(ref?.kind==='Tree'){
   if(!p.bridge||p.parent||ref.id!==undefined||!Number.isInteger(ref.part)||ref.part< -1||ref.part>40000||
      !Number.isInteger(ref.row)||ref.row<0||ref.row>14||!Number.isFinite(ref.t)||ref.t<0||ref.t>1)throw Error('Invalid tree attachment.')
   continue
  }
  const host=links.byId.get(ref?.id)
  if(!host||host.owner!==p.owner||!p.bridge||p.parent||!kinds.includes(ref.kind)||
    !Number.isInteger(ref.part)||ref.part<0||ref.part>2||!Number.isFinite(ref.t)||ref.t<0||ref.t>1||
    dependsOn(links,host.id,p.id))throw Error('Invalid support attachment.')
 }
}
// A reference follows a section, so translating or stretching a tree
// moves its connectors without another nearest-surface search.
export function treePick(forest,point){
 let best=null,score=Infinity
 if(!forest)return null
 for(const [part,{rows,kind}] of forest.parts.entries()){
  if(kind==='tie'||kind==='raft'||kind==='web')continue
  for(let row=0;row<rows.length-1;row++){
   const a=rows[row],b=rows[row+1]
   if(point.z<a[2]-.02||point.z>b[2]+.02)continue
   const t=Math.min(1,Math.max(0,(point.z-a[2])/(b[2]-a[2])))
   const center=vec(a).lerp(vec(b),t),dist=center.distanceTo(point)
   if(dist>=score)continue
   const ext=i=>((a[i]||0)*(1-t)+(b[i]||0)*t)*.5
   const yaw=forest.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw)
   const x=point.x-center.x,y=point.y-center.y
   if(Math.hypot(Math.max(0,Math.abs(c*x+s*y)-ext(4)),Math.max(0,Math.abs(c*y-s*x)-ext(5)))>ext(3)+.015)continue
   best={point:center,ref:{kind:'Tree',part,row,t}};score=dist
  }
 }
 return best
}
// A rebuild can change section indices. Only reattach where material
// still exists. Otherwise keep the visible connector and flag it in Review.
export function setForest(j,forest){
 j.forest=forest
 for(const p of j.posts)if(p.owner===j.active)for(const k of ['tip','root']){
  if(p[k+'Link']?.kind!=='Tree')continue
  p[k+'Link']=treePick(forest,vec(p[k]))?.ref||{kind:'Tree',part:-1,row:0,t:0}
 }
}
// Automatic branches on a plate rod keep a fixed distance below the
// upper joint. A change in lift or raft height stretches only the base.
// Also store the current fraction for older project readers.
export function linkPoint(j,links,ref,owner,refreshFraction){
 if(ref.kind==='Tree'){
  const rows=configFor(j,owner).forest?.parts[ref.part]?.rows
  return rows?.[ref.row+1]?vec(rows[ref.row]).lerp(vec(rows[ref.row+1]),ref.t):null
 }
 const host=links.byId.get(ref.id)
 if(!host||host.owner!==owner)return null
 const s=postShapes(j,host,links).filter(q=>q.kind===ref.kind)[ref.part]
 if(!s)return null
 if(ref.kind==='Shaft'&&!ref.part&&!host.parent&&!host.bridge&&Number.isFinite(ref.fromTop)){
  const t=Math.max(0,Math.min(1,1-ref.fromTop/s.length))
  if(refreshFraction&&Math.abs(t-ref.t)>1e-12)refreshFraction(t)
  return s.a.clone().lerp(s.b,t)
 }
 return s.radius?s.a.clone():s.a.clone().lerp(s.b,ref.t)
}
// Snap through the visible wall to the centerline so the two solids overlap.
// Auto braces are regenerated, and intentionally have no persistent targets.
export function supportPick(j,links,id,point,exclude){
 const host=links.byId.get(id)
 if(!host||host.owner!==j.active||exclude!=null&&dependsOn(links,id,exclude))return null
 const counts={}
 let best=null,score=Infinity
 for(const s of postShapes(j,host,links)){
  if(!kinds.includes(s.kind))continue
  const part=counts[s.kind]||0
  counts[s.kind]=part+1
  const along=s.radius?0:point.clone().sub(s.a).dot(s.axis)
  const t=s.radius?0:Math.max(0,Math.min(1,along/s.length))
  const center=s.radius?s.a.clone():s.a.clone().lerp(s.b,t)
  const radius=s.radius||stickRadius(s,t)
  const dist=point.distanceTo(center)
  if(!s.radius&&Math.abs(along-t*s.length)>.025||dist>radius+.025)continue
  const cost=Math.abs(dist-radius)
  if(cost<score){score=cost;best={point:center,ref:{id,kind:s.kind,part,t}}}
 }
 return best
}
// Resolve hosts before dependents, including sticks attached to other sticks.
// During drags return only posts that actually need to be re-meshed.
export function syncLinks(j,links=relation(j)){
 const changed=[],seen=new Set()
 function update(p){
  if(!p||seen.has(p.id))return
  seen.add(p.id)
  let moved=false
  for(const key of ['root','tip']){
   const ref=p[key+'Link']
   if(!ref)continue
   update(links.byId.get(ref.id))
   const point=linkPoint(j,links,ref,p.owner,t=>{p[key+'Link']={...ref,t}})
   if(!point||point.distanceToSquared(vec(p[key]))<1e-16)continue
   const joint=key==='root'?'low':'high'
   if(!p.stick)p[joint]=arr(vec(p[joint]).add(point.clone().sub(vec(p[key]))))
   p[key]=arr(point);moved=true
  }
  if(!moved)return
  if(p.stick)p.low=p.high=arr(vec(p.root).lerp(vec(p.tip),.5))
  changed.push(p)
 }
 for(const p of j.posts)if(p.rootLink||p.tipLink)update(p)
 return changed
}
