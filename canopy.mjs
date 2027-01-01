import {relation,vec,arr,ray,below,dims,audit,makePost,trunkTop} from './geometry.mjs'
import {obstruction,nearBody} from './solids.mjs'
import {postShapes} from './geometry.mjs'
import {raftProfile} from './raft.mjs'

const xy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const dirs=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const shift=(a,d,r,z)=>[a[0]+d[0]*r,a[1]+d[1]*r,z]
export function context(j,g,posts,options={}){
 const s=j.settings.Resin,r=raftProfile(j)
 const job=!j.raft&&j.autoRaft&&g.boundingBox.min.z>r.height+r.lip?{...j,raft:{}}:j
 const floor=job.raft?r.height+r.footHeight:0
 const roots=posts.filter(p=>!p.parent&&!p.bridge)
 const links=relation({posts})
 const checked=new Map()
 function clear(q){return !audit(job,g,[q],links).size&&!nearBody(g,postShapes(job,q,links),s.clearance)}
 function capacity(q){
  const n=links.load.get(q.id)||0
  if(n>=(options.capacity??6))return false
  if(checked.get(q.id)?.n===n)return checked.get(q.id).ok
  links.load.set(q.id,n+1)
  const d=dims(j,q,links),height=trunkTop(q)[2]-q.low[2]
  const ok=d.trunk>=(options.guard??0)&&(height<=d.trunk*(options.aspect||30)||n===0&&height<=d.trunk*34)&&clear(q)
  if(n)links.load.set(q.id,n);else links.load.delete(q.id)
  checked.set(q.id,{n,ok})
  return ok
 }
 function accept(q){
  links.byId.set(q.id,q)
  if(q.parent)links.load.set(q.parent,(links.load.get(q.parent)||0)+1)
  else if(!q.bridge)roots.push(q)
 }
 return {j,g,job,posts,roots,links,options,s,floor,clear,capacity,accept}
}

// Try directions in the empty half-space of the contact. A clear ray
// only admits a candidate. Every solid is subsequently volume tested.
import {shaftMinimum} from './strength.mjs'
export function exits(c,seed,small=false,bridge=false){
 const {g,s,options,links,job}=c
 const p=seed.tip,hit=ray(g,[p[0],p[1],p[2]-.006],[0,0,1],.012)
 const n=hit?.face.normal.clone()
 if(n?.z>0)n.negate()
 const rays=[]
 const top=p[2]-Math.max(0,s.gap)*s.layer
 const min=shaftMinimum(s,bridge,job.mode),w=Math.max(min,s.stem*.68)
 const explore=options.escape??1
 const samples=[[0,1.4],[.62,1.26],[1.15,.94]]
 if(explore>0)samples.push([.25,.58],[.55,.52])
 if(explore>=2||small)samples.push([.81,.45],[.18,.3],[0,.43])
 function offer(high,dist){
  const delta=vec(high).sub(vec(p))
  if(delta.z>=-.06||high[2]<.07)return
  const len=delta.length()
  delta.normalize()
  if(n&&n.dot(delta)<-.1)return
  if(ray(g,arr(vec(p).addScaledVector(delta,.018)),arr(delta),len-.018))return
  // A radius test rejects an elbow before examining more costly shafts.
  const nearest=g.boundsTree.closestPointToPoint(vec(high),{},0,w*.5+.016)
  const width=nearest?Math.min(w,nearest.distance*2-.028):w
  if(width<min)return
  const q={...seed,high,bridge,ResinDiameter:min}
  const tip=postShapes(job,q,links).filter(v=>v.kind==='Upper taper'||v.kind==='Elbow')
  if(obstruction(g,tip,true))return
  const quality=dist+.7*(1-(n?n.dot(delta):-delta.z))+.35*(w-width)
  rays.push({high,width,quality})
 }
 if(n&&n.z<-.24){
  for(const d of [1.4,.7])offer(arr(vec(p).addScaledVector(n,d)),d<1?.7:0)
 }
 for(const [r,d] of samples){
  for(let i=0;i<(r?16:1);i+=explore>=2?1:2)offer(shift(p,dirs[i],r,top-d),Math.max(0,1.4-Math.hypot(d,r)))
 }
 return rays.sort((a,b)=>a.quality-b.quality)
}

export function shared(c,seed,rays){
 const {j,g,s,roots,links,options}=c
 const max=s.joinDistance*(options.range??1.5),slope=options.slope??.9
 const hosts=[]
 for(const host of roots){
  if( host.id===seed.id||host.manual&&options.noManual)continue
  const t=trunkTop(host),dist=xy(t,seed.tip)
  if(dist>max+1.5||t[2]-host.low[2]<.35||seed.tip[2]<host.low[2]+.4)continue
  const fall=Math.max(dist*slope,seed.tip[2]-t[2]-.9)
  if(fall>max*1.8)continue
  const load=links.load.get(host.id)||0
  const score=Math.hypot(dist,fall)+load*.42
  hosts.push({host,score,t})
 }
 hosts.sort((a,b)=>a.score-b.score)
 const proposals=[]
 for(const {host,t,score} of hosts.slice(0,12)){
  if(!c.capacity(host))continue
  const span=t[2]-host.low[2],lo=Math.max(host.low[2],c.floor)+.12
  for(const exit of rays){
   const {high}=exit,dist=xy(high,t)
   if(dist>max)continue
   const join=Math.min(t[2]-.1,high[2]-Math.max(.4,dist*slope))
   if(join<=lo)continue
   for(const z of [join,join-.85,join-2.5]){
    if(z<=lo)break
    const fraction=(z-host.low[2])/span
    const w=vec(host.low).lerp(vec(t),fraction),a=vec(high).sub(w),len=a.length()
    if(len>max*1.9||a.z<Math.hypot(a.x,a.y)*slope-.01)continue
    const maxThin=len/(options.slender??19)
    if(maxThin>exit.width+.001)continue
    const cost=.5*score+.6*len+2*exit.quality+.3*(join-z)
    proposals.push({cost,exit,host,fraction,w,len,a,maxThin})
   }
  }
 }
 proposals.sort((a,b)=>a.cost-b.cost)
 let tests=0
 for(const {exit,host,fraction,w,len,a,maxThin} of proposals.slice(0,options.limit||135)){
  if(ray(g,arr(w),arr(a),len))continue
  const min=Math.max(s.minStem,maxThin)
  const q={...seed,parent:host.id,fraction,high:exit.high,fineBranch:true}
  for(const width of exit.width>min+.08?[exit.width,min]:[exit.width]){
   q.ResinDiameter=width
   if(c.clear(q))return q
  }
  if(++tests>22)break
 }
}

// Search for a bent route whose vertical section has clear line of sight
// to the plate. Keep long runs stout, including the horizontal shoulder.
export function rooted(c,seed,rays){
 const {g,s,options,floor}=c
 const max=options.reach??7.5,top=seed.tip
 if(top[2]<floor+.5)return
 const slope=options.slope??.9
 const next=[]
 for(const r of [0,.8,1.5,2.35,3.45,4.8,6.4,8.25,10.5]){
  if(r>max)break
  for(let k=0;k<(r?16:1);k++){
   const p=shift(top,dirs[k],r,0)
   // Start at the bottom, so a blocked column is culled once per landing.
   const end=ray(g,p,[0,0,1],top[2])
   const limit=Math.min(top[2]-.3,end?end.point.z-.35:Infinity)
   if(limit<=floor+.22)continue
   let n=0
   for(const exit of rays){
    const {high,width,quality}=exit,dx=xy(p,high)
    const z=Math.min(limit,high[2]-dx*slope)
    if(z<=Math.max(floor,seed.low[2])+.25||high[2]-z>Math.max(2,dx*2.25))continue
    const bend=[p[0],p[1],z],len=Math.hypot(dx,high[2]-z)
    const min=Math.max(s.minStem,len/16,z/(options.aspect||30))
    if(min>width)continue
    const cost=r+.5*len+2*quality+2*(1-width)
    next.push({cost,high,bend,p,width,min,dx})
    if(++n===6)break
   }
  }
 }
 let tests=0
 for(const {p,high,bend,width,min,dx} of next.sort((a,b)=>a.cost-b.cost).slice(0,120)){
  if(dx>.001){
   const d=vec(high).sub(vec(bend))
   if(ray(g,bend,arr(d),d.length()))continue
  }
  const q={...seed,root:p,low:[p[0],p[1],seed.low[2]],high}
  if(dx>.001)q.bend=bend
  for(const v of [width,min]){
   q.ResinDiameter=v
   if(c.clear(q))return q
  }
  if(++tests>=20)break
 }
}
export function seedAt(j,p){
 const q=makePost({...j,next:p.id},p.tip,null,false)
 if(!q)return
 return {...q,owner:p.owner??0,reason:p.reason,contact:p.contact||j.settings.Resin.tip}
}
// A closed chamber has no clear route to the plate. Keep its existing
// short internal bridge rather than forcing a long path through a wall.
// The probes only prune optional reroutes; they never skip a contact.
const sky=Array.from({length:22},(_,i)=>{
 const z=((i*13)%22+.5)/11-1,r=Math.sqrt(1-z*z)
 return [r*Math.cos(i*2.4),r*Math.sin(i*2.4),z]
})
export function enclosed(g,p){
 const center=arr(vec(p.low).lerp(vec(p.high),.5))
 return sky.every(d=>ray(g,center,d))
}

// Reroute single tall feet from low load to high. Recompute capacity
// after each adoption. Only a root without children can be removed.
export function consolidate(j,g,prior,added,o={}){
 if(!o.merge||!j.trees||j.plateOnly)return
 const c=context(j,g,prior.concat(added),o)
 const list=Array.from(added.entries()).filter(([,p])=>!p.bridge&&!p.manual&&!p.parent&&!p.replaces)
 list.sort((a,b)=>a[1].tip[2]-b[1].tip[2])
 for(const [i,p] of list){
  const height=p.high[2]-c.floor
  if(height<(o.shortest??6)||c.links.load.has(p.id))continue
  const seed=seedAt(j,p)
  if(!seed)continue
  const rays=exits(c,seed)
  if(!rays.length)continue
  const q=shared(c,seed,rays)
  if(!q)continue
  const host=c.links.byId.get(q.parent)
  const joint=vec(host.low).lerp(vec(trunkTop(host)),q.fraction)
  if(joint.distanceTo(vec(q.high))>height*o.merge)continue
  added[i]=q;c.roots.splice(c.roots.indexOf(p),1);c.accept(q)
 }
}
export function canopy(j,g,prior,added,options={}){
 if(!j.trees||j.plateOnly||!added.some(p=>p.bridge))return
 const c=context(j,g,prior.concat(added),options)
 const list=Array.from(added.entries()).filter(([,p])=>p.bridge&&!p.manual&&!p.stick&&!p.replaces)
 list.sort((a,b)=>b[1].tip[2]-a[1].tip[2])
 const pending=[]
 for(const [i,p] of list){
  if(options.cavities&&enclosed(g,p))continue
  const seed=seedAt(j,p)
  if(!seed)continue
  const rays=exits(c,seed)
  if(!rays.length)continue
  const branch=shared(c,seed,rays)
  if(branch){added[i]=branch;c.accept(branch)}
  else pending.push({i,p,seed,rays})
 }
 if(!options.plate)return
 const first=c.roots.length
 for(const {i,p,seed,rays} of pending){
  let q=c.roots.length>first?shared(c,seed,rays):null
  if(!q&&p.tip[2]-p.root[2]>=(options.minGap??1))q=rooted(c,seed,rays)
  if(q){added[i]=q;c.accept(q)}
 }
}
