import {audit,dims,relation,trunkTop,vec} from './geometry.mjs'
import {raftProfile} from './raft.mjs'
import {dependencies} from './anchors.mjs'

// Target ~1 mm of narrowing beyond the joint's outermost point. Measuring
// center to contact alone misses the much larger balls on loaded trunks.
// Lengthen only where the contact, foot and whole branch path remain valid.
export function refineTapers(j,g,prior,added){
 if(j.mode!=='Resin'||!added.length)return 0
 const posts=prior.concat(added),links=relation({posts}),children=new Map()
 const pinned=new Set(prior.flatMap(dependencies))
 for(const p of posts)if(p.parent){
  if(!children.has(p.parent))children.set(p.parent,[])
  children.get(p.parent).push(p)
 }
 const raft=raftProfile(j)
 const floor=j.raft||j.autoRaft&&g.boundingBox.min.z>raft.height+raft.lip?raft.height+raft.footHeight:0
 const job=floor&&!j.raft?{...j,raft:{}}:j
 let changed=0
 for(const p of added){
  if(p.stick||p.rootLink||p.tipLink||pinned.has(p.id))continue
  const radius=dims(j,p,links).trunk/2
  const goal=Math.min(2.4,Math.max(p.taperBase?2:1.4,radius+1.05))
  const extra=(a,b)=>{
   const xy=Math.hypot(a[0]-b[0],a[1]-b[1])
   // Lowering the joint keeps the existing shaft and contact XY fixed.
   return Math.max(0,Math.sqrt(Math.max(0,goal*goal-xy*xy))-Math.abs(a[2]-b[2]))
  }
  const top=extra(p.high,p.tip),base=p.bridge?extra(p.low,p.root):0
  if(top+base<.02)continue
  const parent=links.byId.get(p.parent)
  const min=p.bridge?p.low[2]:parent?parent.low[2]+.12:p.bend?.[2]??Math.max(p.low[2],floor)
  const room=p.high[2]-min-(p.bridge?Math.max(.08,Math.min(2*radius,.2*(p.tip[2]-p.root[2]))):.12)
  if(room<.02)continue
  const dependents=children.get(p.id)||[]
  for(const portion of [1,.75,.5,.25]){
   const fraction=portion*Math.min(1,room/(top+base))
   const q={...p,high:p.high.slice(),low:p.low.slice()}
   q.high[2]-=fraction*top
   q.low[2]+=fraction*base
   if(parent){
    // Keep at least the original upward slope on a shared branch.
    const height=trunkTop(parent)[2]-parent.low[2]
    if(height<=0)continue
    q.fraction-=fraction*top/height
    if(q.fraction*height<.12)continue
   }
   links.byId.set(p.id,q)
   const ok=!audit(job,g,[q,...dependents],links).size
   links.byId.set(p.id,p)
   if(!ok)continue
   Object.assign(p,q);changed++;break
  }
 }
 return changed
}
