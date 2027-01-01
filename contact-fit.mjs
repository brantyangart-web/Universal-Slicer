import {audit,dims,ray,relation,postShapes,braceShapes,startPoint,vec} from './geometry.mjs'
import {nearBody} from './solids.mjs'
import {innerWalls} from './interior.mjs'
import {directions} from './plate-paths.mjs'
import {loads} from './resin-load.mjs'
import {raftProfile} from './raft.mjs'
import {shaftMinimum,strength} from './strength.mjs'
import {hosts} from './anchors.mjs'

// Distinguish contact size from support strength. All lengths in mm.
// A type override is per model. Keep the load test independent for warnings.
export const substantial=({peak,volume})=>peak>=600||volume>=14000
export const baseMode=(s,load)=>s.purpose===2||(!s.purpose&&substantial(load))
export function contactEnds(j,links){
 const ends=[],bins=new Map()
 function insert(p,xyz,d,top){
  const [x,y,z]=xyz.map(v=>Math.floor(v/.65))
  const end={p,xyz,d,top,nearest:Infinity,overlap:false}
  for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)for(let c=z-1;c<=z+1;c++){
   const bin=bins.get(a+','+b+','+c)
   if(!bin)continue
   for(const e of bin){
    if(p===e.p)continue
    const delta=distance(e.xyz,xyz)
    end.nearest=Math.min(end.nearest,delta)
    e.nearest=Math.min(e.nearest,delta)
    if(delta<(d+e.d)/2)e.overlap=end.overlap=true
   }
  }
  const key=[x,y,z].join(',')
  if(!bins.has(key))bins.set(key,[])
  bins.get(key).push(end);ends.push(end)
 }
 for(const p of j.posts){
  const {tip}=dims(j,p,links)
  if(!p.tipLink)insert(p,p.tip,tip,true)
  if(p.bridge&&!p.rootLink)insert(p,p.root,tip,false)
 }
 return ends
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
function roomy(g,[x,y,z]){
 let hits=0
 for(let i=0;i<12;i+=2){
  const [u,v]=directions[i]
  const h=ray(g,[x+u*.72,y+v*.72,z-.8],[0,0,1],1.6)
  if(h&&h.face.normal.z<-.35)hits++
 }
 return hits>=5
}
function withRaft(j,g){
 const r=raftProfile(j)
 return !j.raft&&j.autoRaft&&g.boundingBox.min.z>r.height+r.lip?{...j,raft:{}}:j
}
export function fitContacts(j,g,prior,added,load){
 const job=withRaft({...j,posts:prior.concat(added)},g),links=relation(job),s=j.settings.Resin
 const types=j.resinTypes||strength
 const base=baseMode(s,load),targets=new Set(added),strong=[],pinned=new Set(job.posts.flatMap(hosts))
 const {min,max}=g.boundingBox,zone=min.z+(max.z-min.z)*.38
 const ends=contactEnds(job,links).filter(e=>e.top&&!e.p.bridge&&!e.p.stick)
 // Reserve space around larger anchors already placed by hand.
 for(const e of ends)if(!targets.has(e.p)&&e.d>=.29)strong.push(e)
 let changed=0
 ends.sort((a,b)=>a.xyz[2]-b.xyz[2])
 for(const e of ends){
  const {p,xyz,nearest}=e
  if(!targets.has(p)||pinned.has(p.id)||p.size<=0)continue
  // Miniatures keep light contacts even when the trunk bears several branches.
  const light=types.Light.contact
  let d=light===strength.Light.contact?Math.min(e.d,s.tip,.2,nearest<.65?.16:.2):Math.min(light,nearest<.65?.16:light)
  let shoulder=types.Light.shoulder,anchor=false
  if(base&&xyz[2]<=zone&&nearest>=.8&&roomy(g,xyz)){
   // Spread early anchors in XY. Avoid putting heavy tips on thin details,
   // bridges, or multiple contacts on top of one another.
   let room=Infinity
   for(const other of strong)room=Math.min(room,Math.hypot(other.xyz[0]-xyz[0],other.xyz[1]-xyz[1]))
   if(room>=2.2){
    const type=!p.parent&&room>=4?types.Heavy:types.Medium
    d=type.contact;shoulder=type.shoulder;anchor=true
   }
  }
  const q={...p,contact:d/p.size,taperBase:shoulder}
  if(audit(job,g,[q],links).size){
   if(d>=e.d||d>=.29)continue
   // A smaller end shortens the intentional contact allowance. Keep a
   // valid original contact if reducing it would fail that stricter test.
   q.contact=e.d/p.size
   if(audit(job,g,[q],links).size)continue
  }
  if(anchor||d>=.29)strong.push(e)
  if(Math.abs(e.d-d)>.0001||p.taperBase!==shoulder)changed++
  Object.assign(p,q)
 }
 return {changed,base}
}

// A margin failure is an advisory. It must never invalidate a support for
// coverage, silently displace a saved contact, or bypass the hard mesh audit.
export function tightPosts(j,g,errors=new Map(),links=relation(j)){
 const hits=[]
 if(j.mode!=='Resin'||!j.settings.Resin.clearance)return hits
 for(const p of j.posts){
  if(p.stick||errors.has(p.id))continue
  const shapes=postShapes(j,p,links).concat(braceShapes(j,p,links))
  const gap=j.settings.Resin.clearance
  let kind=nearBody(g,shapes,gap)
  if(!kind)continue
  const inner=innerWalls(j,g,p,links)
  if(inner)kind=nearBody(g,shapes,gap,inner)
  if(kind)hits.push({id:p.id,kind,urgent:!!nearBody(g,shapes,.10,inner)})
 }
 return hits.sort((a,b)=>Number(b.urgent)-Number(a.urgent))
}
export function easeTrunks(j,g,prior,added,auto=false){
 const requested=j.settings.Resin.clearance
 if(!requested||!added.length)return 0
 const job=withRaft({...j,posts:prior.concat(added)},g),links=relation(job)
 const fixed=new Set(job.posts.flatMap(hosts)),children=new Map()
 for(const p of job.posts)if(p.parent){
  if(!children.has(p.parent))children.set(p.parent,[])
  children.get(p.parent).push(p)
 }
 for(const p of prior)if(p.parent)fixed.add(p.parent)
 let moved=0
 for(const p of added){
  if(p.stick||p.tipLink||p.rootLink||fixed.has(p.id)||!nearBody(g,postShapes(job,p,links),requested))continue
  const deps=children.get(p.id)||[]
  if(deps.some(c=>fixed.has(c.id)))continue
  let margin=requested
  function accept(q){
   if(nearBody(g,postShapes(job,q,links),margin))return false
   links.byId.set(p.id,q)
   const ok=!audit(job,g,[q,...deps],links).size&&deps.every(c=>{
    const base=startPoint(c,links)
    return c.high[2]>base[2]&&Math.hypot(c.high[0]-base[0],c.high[1]-base[1])<=1.35*(c.high[2]-base[2])&&!nearBody(g,postShapes(job,c,links),margin)
   })
   links.byId.set(p.id,p)
   if(ok){Object.assign(p,q);moved++}
   return ok
  }
  // Keep both contact points and the host fraction. Move the elbow or
  // translate the trunk, retaining a printable upward path and a short tip.
  const orig=vec(p.high).distanceTo(vec(p.tip))
  search:for(margin of [requested,...[.22,.12].filter(x=>x<requested-.02)]){
   // Never trade a better existing clearance for a smaller fallback.
   if(!nearBody(g,postShapes(job,p,links),margin))break
   for(const offset of [margin+.06,.23,.65,1,1.4,1.8]){
   for(const [u,v] of directions){
    const shift=([x,y,z])=>[x+u*offset,y+v*offset,z]
    const high=shift(p.high)
    if(distance(p.tip,high)>Math.max(2.65,orig)||Math.hypot(p.tip[0]-high[0],p.tip[1]-high[1])>1.25*(p.tip[2]-high[2]))continue
    const q={...p,high}
    if(!p.parent){
     q.low=shift(p.low)
     if(p.bend)q.bend=shift(p.bend)
     if(!p.bridge)q.root=shift(p.root)
     else if(distance(p.root,q.low)>2.65||Math.hypot(p.root[0]-q.low[0],p.root[1]-q.low[1])>1.25*(q.low[2]-p.root[2]))continue
    }else{
     const a=startPoint(p,links)
     if(Math.hypot(a[0]-high[0],a[1]-high[1])>1.35*(high[2]-a[2]))continue
    }
    if(accept(q))break search
   }
   }
   // A bridge in a narrow cavity often has no room for a common XY shift.
   // Try each joint independently. Leave both model contacts fixed.
   if(auto&&p.bridge&&!p.manual&&!deps.length){
    // Prefer a centered vertical span when both short tapers are too close.
    const a=vec(p.root),b=vec(p.tip),span=b.z-a.z
    if(span>=.9&&span<=4.8&&Math.hypot(b.x-a.x,b.y-a.y)<=span){
     for(const fraction of [.42,.35,.28]){
      const low=a.clone().lerp(b,fraction),high=b.clone().lerp(a,fraction)
      if(low.distanceTo(a)>2.65)continue
      if(accept({...p,low:low.toArray(),high:high.toArray()}))break search
     }
    }
    for(const top of [true,false]){
     const joint=top?p.high:p.low,contact=top?p.tip:p.root
     for(const dz of [.2,.5,0])for(const offset of [0,.25,.55]){
      if(!offset&&!dz)continue
      for(const [u,v] of offset?directions:[[0,0]]){
       const end=[joint[0]+u*offset,joint[1]+v*offset,joint[2]+(top?-dz:dz)]
       const q={...p,[top?'high':'low']:end}
       const rise=q.high[2]-q.low[2]
       if(rise<.12||Math.hypot(q.high[0]-q.low[0],q.high[1]-q.low[1])>1.25*rise)continue
       if(distance(contact,end)>2.65||Math.hypot(contact[0]-end[0],contact[1]-end[1])>1.25*Math.abs(contact[2]-end[2]))continue
       if(accept(q))break search
      }
     }
    }
   }
   // At a narrow opening first try lowering the elbow, then a reduced
   // stem. Never thin a user's saved shaft or a shared load-bearing trunk.
   if(!p.bridge&&!p.parent&&!deps.length){
    for(const drop of [.35,.7,1]){
     const high=[p.high[0],p.high[1],p.high[2]-drop]
     if(high[2]<=(p.bend||p.low)[2]+.15||distance(p.tip,high)>2.7)continue
     if(accept({...p,high}))break search
    }
   }
   if(auto&&!deps.length&&!p.manual){
    const width=dims(job,p,links).stem
    const min=Math.max(shaftMinimum(j.settings.Resin,p.bridge,j.mode),
     p.bridge?distance(p.high,p.low)/22:(p.high[2]-startPoint(p,links)[2])/28)
    for(const w of [width*.85,min]){
     if(w<min||w>width-.015)continue
     if(accept({...p,ResinDiameter:w}))break search
    }
   }
  }
 }
 return moved
}
export function refit(j,g){
 if(j.mode!=='Resin')throw Error('Resin only')
 // Derived reinforcement is rebuilt by refresh() after the worker commits.
 for(const p of j.posts){delete p.ties;delete p.wideBase}
 const result=fitContacts(j,g,[],j.posts,loads(g,j.posts))
 const moved=easeTrunks(j,g,[],j.posts)
 return {...result,moved,posts:j.posts}
}
