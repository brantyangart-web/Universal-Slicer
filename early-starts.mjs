import {ray} from './geometry.mjs'
import {fittedPads} from './fdm-clearance.mjs'

const xy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const directions=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
const up=[0,0,1]

// A new island may survive the layer test on one tip but have no leverage
// against rocking. Sample the underside outward from its first contact.
// Use only continuous uphill paths on the same visible patch. A flat floor,
// a neighboring disconnected surface or the far side of a ledge won't do.
export function earlyStarts(g,points,s,posts,skipped,targets){
 const added=[],seen=[],flanks=[]
 const step=Math.max(.10,s.nozzle*.4),space=Math.max(.24,s.tip*.75,s.nozzle)
 const window=Math.max(.65,10*s.layer),reach=Math.max(4,Math.min(6,window*4))
 const seeds=targets.filter(p=>p[4]&&p[2]>1.7).sort((a,b)=>a[2]-b[2])
 const padSettings={...s,fin:false}
 const budget=Math.min(72,800-points.length)
 for(const seed of seeds){
  if(added.length>=budget||seen.length>=96)break
  if(skipped.some(q=>xy(seed,q)<.4&&Math.abs(seed[2]-q[2])<.4))continue
  if(seen.some(p=>xy(p,seed)<1.6&&Math.abs(seed[2]-p[2])<window))continue
  const nearby=points.concat(added).filter(q=>xy(seed,q)<2.6&&Math.abs(q[2]-seed[2])<=window)
  if(nearby.some(q=>q[2]<seed[2]-.2))continue
  const sites=[]
  for(const p of nearby)if(!sites.some(q=>xy(q,p)<space))sites.push(p)
  const first=sites.length<3
  seen.push(seed)
  const candidates=[],sides=[]
  let rising=0,descending=0,wide=0
  for(const [u,v] of directions){
   let last=seed[2],rise=0
   for(let k=1;k<=Math.ceil(5.5/step);k++){
    const x=seed[0]+u*k*step,y=seed[1]+v*k*step
    const h=ray(g,[x,y,.001],up,seed[2]+6.5)
    if(!h)break
    const p=h.point.toArray(),dz=p[2]-seed[2]
    if(dz<-.18){descending++;break}
    if(p[2]<last-.12||p[2]-last>step*8||Math.abs(h.face.normal.z)<.13)break
    last=p[2]
    if(k*step<=Math.max(1.6,space*2.1)+step)rise=Math.max(rise,dz)
    if(k===Math.ceil(Math.max(.8,3*s.nozzle)/step)&&dz<=3)wide++
    if(dz<.05||k*step<space||skipped.some(q=>xy(p,q)<.4&&Math.abs(p[2]-q[2])<.4))continue
    if(posts.some(q=>xy(p,q.tip)<space&&Math.abs(p[2]-q.tip[2])<window))continue
    if(dz>=1.4&&k*step>=Math.max(.55,space)&&Math.abs(h.face.normal.z)<.98)sides.push({p,u,v,dz})
    if(dz<=reach&&k*step<=Math.max(1.6,space*2.1)+step)candidates.push({p,u,v,dz})
   }
   if(rise>=Math.max(.28,2*s.layer))rising++
  }
  if(rising<4||descending>3)continue
  if(sides.length)flanks.push({seed,sides})
  if(!first)continue
  // Short waits matter more than a wide triangle several dozen layers
  // later. Reward transverse spread so the third pad isn't on the same line.
  // A point that widens quickly in most directions is carrying a growing
  // footprint. Add a third shoulder around it instead of a one-sided pair.
  const goal=wide>=9&&rising>=9?4:3
  const chosen=[seed,...sites.filter(p=>xy(seed,p)>=space)]
  const pads=chosen.slice()
  for(let attempt=0;attempt<28&&chosen.length<goal&&added.length<budget;attempt++){
   let best,score=-Infinity
   for(const c of candidates){
    if(c.tried)continue
    const {p,dz}=c
    let distance=Infinity
    for(const q of chosen)distance=Math.min(distance,xy(q,p))
    if(distance<space)continue
    let transverse=0
    if(chosen.length>1){
     const [a,b]=chosen
     transverse=Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/xy(a,b)
     if(transverse<space*.6)continue
    }
    let alignment=-1
    for(const q of chosen.slice(1))alignment=Math.max(alignment,((q[0]-seed[0])*c.u+(q[1]-seed[1])*c.v)/xy(seed,q))
    const scoreHere=Math.min(distance,space*1.45)+Math.min(transverse,space*1.4)-dz*1.5-alignment*.65
    if(scoreHere>score){score=scoreHere;best=c}
   }
   if(!best)break
   best.tried=true
   const {p,u,v}=best
   const pad=fittedPads(g,p,padSettings).find(end=>p[2]-end[2]-s.layer*s.gap<.04)
   if(!pad||pads.some(q=>xy(pad,q)<Math.max(s.tip+.04,s.nozzle*1.2)))continue
   pads.push(pad)
   // Splay the feet away from the apex. Keep ordinary trunk strength
   // even where only small contact pads fit side by side.
   const run=Math.max(.35,s.shaft+.24-xy(pad,seed))
   const offset=[u*run,v*run]
   // Slots after XYZ are offset, island flag, alternatives, dedicated
   // trunk, and slope-fitted early pad (routed by fillPlate).
   added.push([...p,offset,false,null,true,true])
   chosen.push(p)
  }
 }
 // Reserve first contacts before spending any routes on higher bands.
 // Each band samples the growing cross-section in the build direction.
 // Start on the side carrying the largest projected overhang, then widen
 // the support polygon around the centroid of the sampled footprint.
 const limit=Math.min(800-points.length,added.length+96)
 const occupied=[...points,...added,...posts.map(q=>q.tip)]
 for(const height of [2.5,5.25])for(const {seed,sides} of flanks){
  if(added.length>=limit)return added
  const rim=new Map()
  for(const c of sides){
   const error=Math.abs(c.dz-height)
   if(error>1.15||error>=(rim.get(c.u+','+c.v)?.error??Infinity))continue
   rim.set(c.u+','+c.v,{...c,error})
  }
  if(rim.size<3)continue
  const edge=[...rim.values()]
  const center=[0,1].map(i=>edge.reduce((a,c)=>a+c.p[i],0)/edge.length)
  const radius=Math.max(...edge.map(c=>xy(c.p,seed)))
  const spacing=Math.max(.68,space*1.35,Math.min(1.65,radius*.62))
  const local=occupied.filter(p=>xy(p,seed)<=radius+spacing&&Math.abs(p[2]-seed[2]-height)<1.4)
  const selected=[]
  for(const p of local)if(xy(p,seed)>.45*radius&&!selected.some(q=>xy(q,p)<spacing))selected.push(p)
  while(selected.length<3&&edge.length&&added.length<limit){
   const score=c=>{
    const spread=Math.min(radius*2,...selected.map(p=>xy(c.p,p)))
    const lean=(center[0]-seed[0])*c.u+(center[1]-seed[1])*c.v
    return spread+.35*xy(c.p,seed)+.4*lean-c.error*.55
   }
   edge.sort((a,b)=>score(b)-score(a))
   const {p,u,v}=edge[0]
   edge.shift()
   if(occupied.some(q=>xy(q,p)<spacing&&Math.abs(q[2]-p[2])<1.5))continue
   const pad=fittedPads(g,p,padSettings).find(end=>p[2]-end[2]-s.layer*s.gap<.055)
   if(!pad)continue
   const run=Math.max(.5,Math.min(1.4,s.shaft*.8))
   added.push([...p,[u*run,v*run],false,null,true,true])
   occupied.push(p);selected.push(p)
  }
 }
 return added
}
