import {nearBody} from './solids.mjs'
import {audit,postShapes,relation,arr,vec,makePost,ray,below,dims,trunkTop} from './geometry.mjs'
import {owner} from './plate.mjs'
import {raftProfile} from './raft.mjs'

import {directions,diagonals,landingRadii} from './plate-paths.mjs'
const empty=relation({posts:[]})
const EPS=.025
function clear(j,g,p,map=empty){
 // Test the foot at its fitted height only when the model clears
 // the entire raft. A low slot can otherwise gain a fictitious pad.
 if(j.mode==='Resin'&&j.autoRaft&&!j.raft&&!p.bridge&&!p.parent){
  const {height,lip}=raftProfile(j)
  if(g.boundingBox.min.z>height+lip)j={...j,raft:{}}
 }
 // A newly possible pencil-thin route is only useful with some free air
 // around the shaft. Keep explicit manual picks independent of this margin.
 const gap=j.reserve||(j.mode==='Resin'&&p.bridge&&!p.manual&&j.settings.Resin.smart!==0?Math.min(.10,j.settings.Resin.clearance||0):0)
 if(gap&&nearBody(g,postShapes(j,p,map),gap))return false
 return audit(j,g,[p],map).size===0
}

// Try natural thickness first. A narrower result is a per-process override,
// not a scale on the tip, penetration or separation distance.
import {shaftMinimum,applyPreset} from './strength.mjs'
function widths(j,p){
 if(j.mode==='Resin'&&p.fixedShaft&&p.manual&&p.grade)return [p]
 const s=j.settings[j.mode],natural=dims(j,p,empty).stem
 const min=Math.max(shaftMinimum(s,p.bridge,j.mode),j.mode==='FDM'?2.25*s.nozzle:p.bridge?vec(p.high).distanceTo(vec(p.low))/22:0)
 const list=[p]
 for(const fraction of [.6,.25,0]){
  const width=Math.round(1000*(min+(natural-min)*fraction))/1000
  if(width<natural-.015)list.push({...p,[j.mode+'Diameter']:Math.max(min,width)})
 }
 return list
}
function sized(j,g,p){
 let last=Infinity
 for(const q of widths(j,p)){
  const width=dims(j,q,empty).stem
  if(width>=last-.005)continue
  last=width
  if(clear(j,g,q))return q
 }
 return null
}
const shifted=(v,x,y,z=v[2])=>[v[0]+x,v[1]+y,z]
const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// Evaluate multiple junction heights on several trunks. A branch is only
// accepted if the resulting load does not thicken its parent into the model.
export function joinRoute(j,g,seed,posts,{reduce=true,links,only}={}){
 if(seed.bridge||seed.parent||seed.bend)return null
 const map=links||relation({posts})
 if(map.load.has(seed.id))return null
 const who=j.parts?owner(j,g,seed.tip):0
 const roots=[]
 const rise=j.mode==='FDM'?1.4:1.05
 for(const q of only?[only]:posts){
  if(q.id===seed.id||q.bridge||q.parent||map.load.get(q.id)>=6)continue
  const d=horizontal(trunkTop(q),seed.high)
  if(d>j.settings[j.mode].joinDistance||d<.35||seed.high[2]<=q.low[2]+.2)continue
  if(j.parts&&(q.owner??owner(j,g,q.tip))!==who)continue
  const drop=Math.max(seed.high[2]-trunkTop(q)[2]+.12,d*rise)
  const score=j.mode==='Resin'?Math.hypot(d,drop):d+.45*Math.max(0,seed.high[2]-trunkTop(q)[2])
  roots.push({q,d,score})
 }
 roots.sort((a,b)=>a.score-b.score)
 for(const {q,d} of roots.slice(0,6)){
  const n=map.load.get(q.id)||0
  map.load.set(q.id,n+1)
  const ok=clear(j,g,q,map)
  if(n)map.load.set(q.id,n);else map.load.delete(q.id)
  if(!ok)continue
  const span=trunkTop(q)[2]-q.low[2]
  if(span<=.3)continue
  const z0=Math.min(trunkTop(q)[2]-.12,seed.high[2]-d*rise)
  for(const z of [z0,z0-.75,z0-2]){
   if(z<=q.low[2]+.12)continue
   const branch={...seed,parent:q.id,fraction:(z-q.low[2])/span}
   if(j.mode==='Resin'&&reduce)branch.fineBranch=true
   for(const candidate of reduce?widths(j,branch):[branch]){
    if(clear(j,g,candidate,map))return candidate
   }
  }
 }
 return null
}

function candidate(seed,tip,anchor,j){
 const p=makePost({settings:j.settings,mode:j.mode,next:seed.id},tip,anchor,seed.manual)
 if(!p)return null
 const q={...seed,...p,size:seed.size}
 if(seed.manual&&seed.fixedShaft&&seed.grade&&seed.bridge!==p.bridge)return applyPreset(j,q,seed.grade)
 return q
}

// A stem may pass through an open gap beside the first downward hit. Sample
// the lower anchor on the displaced line instead of stretching both contacts.
export function route(j,g,seed,posts,{intent='auto',thorough=false,trees=false,allowJoin=true}={}){
 const tip=seed.tip,s=j.settings[j.mode],top=tip[2]-s.layer*Math.max(0,s.gap)
 if(top<=.08)return null
 const branches=allowJoin&&(intent==='bridge'||trees)
 const plate=intent!=='bridge',bridges=intent!=='plate'
 const anchor=below(g,tip)
 const straight=candidate(seed,tip,anchor,j)
 // An explicit two-surface placement prefers the local lower face.
 // Automatic placement with trees enabled prefers a shared trunk.
 if((!trees||j.mode==='FDM')&&bridges&&anchor&&straight&&top-anchor[2]<=3){
  const compact=sized(j,g,straight)
  if(compact)return compact
 }
 if(branches&&(!anchor||intent==='bridge')){
  const branch=joinRoute(j,g,seed,posts)
  if(branch)return branch
 }
 if(straight&&(anchor?bridges:plate)){
  const accepted=sized(j,g,straight)
  if(accepted)return accepted
 }
 if(anchor&&branches&&intent!=='bridge'){
  const branch=joinRoute(j,g,seed,posts)
  if(branch)return branch
 }
 // Seat compact bridges perpendicular to a sloping underside. Across a
 // narrow slot even a modest tilt can put a vertical stem through the wall.
 if(bridges&&thorough){
  const h=ray(g,shifted(tip,0,0,tip[2]-.006),[0,0,1],.012)
  if(h){
   const n=h.face.normal.clone()
   if(n.z>0)n.negate()
   const lower=ray(g,arr(vec(tip).addScaledVector(n,EPS)),arr(n),Math.min(5,top))
   if(lower&&n.z<-.45&&lower.point.z>.01){
    const q=candidate(seed,tip,arr(lower.point),j)
    if(q){
     const upper=vec(tip);upper.z=top
     q.high=arr(upper.clone().lerp(lower.point,.36))
     q.low=arr(upper.clone().lerp(lower.point,.64))
     const accepted=sized(j,g,q)
     if(accepted)return accepted
    }
   }
  }
 }
 // Prefer a slight offset that keeps a lower model contact fixed.
 if(straight&&anchor&&bridges){
  const reach=Math.min(top-straight.high[2],straight.low[2]-anchor[2])
  for(const r of [reach*.42,reach*.87]){
   for(const [x,y] of directions){
    const q={...straight,low:shifted(straight.low,x*r,y*r),high:shifted(straight.high,x*r,y*r)}
    const accepted=sized(j,g,q)
    if(accepted)return accepted
   }
  }
 }
 const radii=thorough?[.32,.65,1.05,1.55,2.2,3]:[.5,1.05]
 for(const r of radii){
  for(let i=0;i<directions.length;i+=thorough?1:2){
   const [x,y]=directions[i],dx=r*x,dy=r*y
   // Try shallow elbows first near a lip, then longer tapers that clear
   // the model by traveling farther down before meeting the shaft.
   const drops=thorough?[Math.max(.25,r*.72),Math.max(1.15,r*1.22),2.5]:[Math.max(.6,r)]
   for(const drop of drops){
    if(drop>top-.1||r>drop*(j.mode==='FDM'?.95:1.5))continue
    const high=shifted(tip,dx,dy,top-drop)
    const direction=vec(high).sub(vec(tip))
    if(ray(g,arr(vec(tip).addScaledVector(direction.clone().normalize(),EPS)),arr(direction),direction.length()-EPS))continue
    const floor=below(g,high)
    if(floor?!bridges:!plate)continue
    const q=candidate(seed,tip,floor,j)
    if(!q)continue
    q.high=high
    if(!floor){
     q.root=shifted(q.root,dx,dy)
     q.low=shifted(q.low,dx,dy,Math.min(q.low[2],high[2]*.5))
    }else{
     q.low[2]=floor[2]+Math.min(1.4,(high[2]-floor[2])*.48)
    }
    const accepted=sized(j,g,q)
    if(accepted)return accepted
    if(branches&&thorough&&i%3===0&&!floor){
     const branch=joinRoute(j,g,q,posts)
     if(branch)return branch
    }
   }
  }
 }
 return null
}

// A plate-only request never calls the bridge or joining fallback. Try a
// straight stem and short offset elbows first. In deeper recesses keep the
// taper short, add a diagonal shoulder and land on a clear vertical column.
export function plateRoute(j,g,seed,{thorough=true}={}){
 if(!seed||seed.bridge||seed.parent)return null
 const direct=route(j,g,seed,[],{intent:'plate',thorough,allowJoin:false})
 if(direct||j.mode!=='Resin')return direct
 const tip=seed.tip,top=tip[2],raft=raftProfile(j)
 const floor=Math.max(seed.low[2]+.18,(j.raft||j.autoRaft)?raft.height+raft.footHeight+.1:0)
 if(top<floor+1)return null
 // A path that's blocked at the upper taper can't be rescued by changing
 // the foot. Cull those directions once before probing landing radii.
 const rays=[]
 const offsets=[[0,1.2],[.6,.72],[1.15,1.25],[.3,.4]]
 if(thorough)offsets.push([.8,.48],[1.6,1.1],[0,.35])
 for(const [x,y] of thorough?[...directions,...diagonals]:directions){
  for(const [tilt,drop] of offsets){
   const high=shifted(tip,x*tilt,y*tilt,top-drop)
   const axis=vec(high).sub(vec(tip)).normalize()
   if(ray(g,arr(vec(tip).addScaledVector(axis,EPS)),arr(axis),Math.hypot(tilt,drop)-EPS))continue
   rays.push({high,x,y,tilt})
  }
 }
 // Test the whole shaft, elbow balls, contact taper and flared foot on
 // every finalist. Centerline tests only prune impossible alternatives.
 const radii=landingRadii(thorough)
 let attempts=0
 for(const radius of radii){
  if(radius>top-floor+1)break
  for(const {high,x,y,tilt} of rays){
   const run=radius-tilt
   if(run<.45)continue
   for(const slope of thorough?(run<3.6?[1.02,1.55,.76,.55]:[1.02,1.55,.76]):[1.02,.8]){
    const z=high[2]-run*slope
    if(z<floor)continue
    const bend=shifted(tip,x*radius,y*radius,z)
    const delta=vec(bend).sub(vec(high))
    if(ray(g,high,arr(delta),delta.length())||below(g,bend))continue
    const q={...seed,high,bend,root:[bend[0],bend[1],0],low:[bend[0],bend[1],seed.low[2]]}
    const accepted=sized(j,g,q)
    if(accepted)return accepted
    if(++attempts>=(thorough?220:24))return null
   }
  }
 }
 return null
}

// Convert in place by ID. Build a clean plate record so no lower model
// anchor, stick diameter, branch link or old collision exemption survives.
export function toPlate(j,g,p){
 if(!p||p.tipLink||(!p.bridge&&!p.parent)||p.owner!==j.active)return null
 const seed=makePost({...j,next:p.id},p.tip,null,true)
 if(!seed)return null
 seed.owner=p.owner
 seed.reason=p.reason==='Stick'?'Manual':p.reason
 seed.size=p.size
 if(!p.stick)for(const k of ['ResinDiameter','FDMDiameter','contact','contactDepth'])if(p[k])seed[k]=p[k]
 if(p.bridge&&j.mode==='Resin')seed.contact=p.bridgeTip===undefined?.15:p.bridgeTip/seed.size
 return plateRoute(j,g,seed)
}

// Islands start with a vertical post irrespective of the tree preference.
// Keep the tip pinned while searching. Prefer a small full-size displacement
// to thinning a long unsupported trunk, then try a bridge or branch.
export function islandRoute(j,g,seed,posts){
 if(clear(j,g,seed))return seed
 const shiftedPosts=[seed],s=j.settings[j.mode],top=seed.tip[2]-s.layer*Math.max(0,s.gap)
 for(const offset of [.35,.75,1.2,1.8,2.6]){
  const drop=Math.max(offset*(j.mode==='FDM'?1.25:.85),Math.min(1.4,top*.28))
  if(top-drop<=seed.low[2]+.03)continue
  for(const [x,y] of directions){
   const dx=x*offset,dy=y*offset
   const high=shifted(seed.high,dx,dy,top-drop)
   if(below(g,high))continue
   const q={...seed,root:shifted(seed.root,dx,dy),low:shifted(seed.low,dx,dy),high}
   if(clear(j,g,q))return q
   shiftedPosts.push(q)
  }
 }
 for(const reduced of widths(j,seed).slice(1)){
  const key=j.mode+'Diameter'
  for(const q of shiftedPosts){
   const thinner={...q,[key]:reduced[key]}
   if(clear(j,g,thinner))return thinner
  }
 }
 // Include very shallow paths near a lip and inclined lower contacts.
 return route(j,g,seed,posts,{intent:'bridge',thorough:true,allowJoin:j.trees,trees:j.trees})
}

// Establish a safe plate route first. Consolidation is a separate step:
// the branch and the thicker shared trunk must both pass clearance.
export function automaticRoute(j,g,seed,posts,{island=false,thorough=true,join=j.trees,batch=false}={}){
 if(j.mode==='Resin'&&j.settings.Resin.smart!==0&&!j.reserve&&j.settings.Resin.clearance){
  // Search for a full air channel first. Tight channels remain available
  // for an island that cannot otherwise be supported. Review reports them.
  const preferred=automaticRoute({...j,reserve:j.settings.Resin.clearance},g,seed,posts,{island,thorough:false,join,batch})
  if(preferred)return preferred
 }
 if(j.mode==='Resin'&&j.plateOnly)return plateRoute(j,g,seed,{thorough})
 const candidate=island?islandRoute(j,g,seed,posts):
  route(j,g,seed,posts,{intent:'plate',thorough})||
  route(j,g,seed,posts,{intent:'bridge',thorough,allowJoin:join,trees:join})
 if((batch&&j.mode==='Resin')||!candidate||!join||candidate.bridge||candidate.parent)return candidate
 return joinRoute(j,g,candidate,posts)||candidate
}

// Fill gaps from existing plate trunks only, without moving any foot.
export function branchRoute(j,g,seed,posts,links=relation({posts})){
 const s=j.settings[j.mode]
 let best=joinRoute(j,g,seed,posts,{links})
 if(!best){
  const top=seed.tip[2]-Math.max(0,s.gap)*s.layer
  const choices=posts.filter(q=>!q.bridge&&!q.parent&&horizontal(trunkTop(q),seed.tip)<=s.joinDistance)
   .sort((a,b)=>horizontal(trunkTop(a),seed.tip)-horizontal(trunkTop(b),seed.tip)).slice(0,4)
  // A shorter, inclined taper can escape the lip of a narrow slot.
  outer:for(const q of choices){
   const d=horizontal(trunkTop(q),seed.tip)
   if(d<.35)continue
   for(const drop of [.55,.95,1.4]){
    const f=Math.min(.55,drop/d)
    const high=shifted(seed.tip,(trunkTop(q)[0]-seed.tip[0])*f,(trunkTop(q)[1]-seed.tip[1])*f,top-drop)
    best=joinRoute(j,g,{...seed,high},posts,{links,only:q})
    if(best)break outer
   }
  }
 }
 return best
}

// Islands are discovered bottom-up. A trunk suitable for an early contact
// may only appear much later. Reconsider new bridges against the finished
// forest, leaving prior contacts, manual sticks and their anchors alone.
export function refineTrees(j,g,prior,added){
 if(j.mode!=='Resin'||j.plateOnly||!j.trees||!added.length)return
 if(j.settings.Resin.smart!==0)j={...j,reserve:j.settings.Resin.clearance}
 const posts=prior.concat(added)
 const links=relation({posts})
 function commit(i,p){
  added[i]=posts[i+prior.length]=p
  links.byId.set(p.id,p)
  links.load.set(p.parent,(links.load.get(p.parent)||0)+1)
 }
 for(const [i,p] of added.entries()){
  if(!p.bridge||p.stick||p.replaces)continue
  const seed=candidate(p,p.tip,null,j)
  if(!seed)continue
  const best=branchRoute(j,g,seed,posts,links)
  if(best)commit(i,best)
 }
 // Process from the highest feasible elbow down, so low island contacts
 // no longer commit all their taller neighbors to long, parallel branches.
 const roots=prior.filter(p=>!p.bridge&&!p.parent).concat(added.filter(p=>links.load.has(p.id)))
 const fresh=Array.from(added.entries()).filter(([,p])=>!p.bridge&&!p.parent&&!links.load.has(p.id))
 fresh.sort((a,b)=>b[1].high[2]-a[1].high[2])
 for(const [i,p] of fresh){
  const branch=joinRoute(j,g,p,roots,{links})
  if(branch)commit(i,branch)
  else roots.push(p)
 }
 // A later root can still take a stem with no children of its own.
 for(const [i,p] of fresh){
  if(added[i].parent||links.load.has(p.id))continue
  const branch=joinRoute(j,g,p,posts,{links})
  if(branch)commit(i,branch)
 }
}
