import {relation,vec,arr,dims,audit,postShapes,ray} from './geometry.mjs'
import {shaftMinimum} from './strength.mjs'
import {nearBody} from './solids.mjs'
import {raftProfile} from './raft.mjs'
import {proposedStick} from './stick.mjs'
import {exits,seedAt,context,enclosed} from './canopy.mjs'

// The host is always a plate tree. Never attach to a bridge that could
// disappear later in the same pass or create cycles in a saved project.
export function hostIndex(j,g,posts,o,interior=false){
 const r=raftProfile(j)
 if(!j.raft&&j.autoRaft&&g.boundingBox.min.z>r.height+r.lip)j={...j,raft:{}}
 j={...j,posts}
 const links=relation(j),bins=new Map(),used=new Map(),span=6
 const cell=(x,y)=>Math.floor(x/span)+32768*Math.floor(y/span)
 for(const p of posts){
  if(p.rootLink?.id)used.set(p.rootLink.id,(used.get(p.rootLink.id)||0)+1)
  if(p.manual||p.bridge&&(!interior||!o.chains||p.stick||p.rootLink||p.tipLink||p.tip[2]-p.root[2]>(o.hostLength??20)))continue
  const d=dims(j,p,links)
  if(d.trunk<(o.hostMin??.64)||p.parent&&links.byId.get(p.parent)?.manual)continue
  let shaft=0,elbows=0
  for(const body of postShapes(j,p,links)){
   const ball=body.kind==='Elbow'
   if(!ball&&body.kind!=='Shaft')continue
   const part=ball?elbows++:shaft++
   if(ball?o.elbows:body.length>.75&&body.axis.z>.45){
    const a=body.a,b=body.b||body.a
    const entry={a,b,p,part,d,body}
    for(let x=Math.floor(Math.min(a.x,b.x)/span);x<=Math.floor(Math.max(a.x,b.x)/span);x++)
     for(let y=Math.floor(Math.min(a.y,b.y)/span);y<=Math.floor(Math.max(a.y,b.y)/span);y++){
      const k=x+32768*y
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push(entry)
     }
   }
  }
 }
 function find(tip,slender=false){
  const hosts=new Set(),key=cell(...tip),candidates=[]
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(const m of bins.get(key+x+32768*y)||[])hosts.add(m)
  for(const {p,a,b,part,body,d} of hosts){
   const load=used.get(p.id)||0
   if(load>=(p.parent||p.bridge?1:3))continue
   if(body.radius){
    const dist=vec(tip).distanceTo(a)
    if(dist<.4||dist>(slender?4.5:6)||tip[2]-a.z<.23)continue
    const ref={id:p.id,kind:'Elbow',part,t:0}
    candidates.push({ref,root:arr(a),dist,score:dist+load*.5+.35,max:d.trunk})
    continue
   }
   const point=vec(tip),t=point.clone().sub(a).dot(body.axis)/body.length
   const bound=Math.min(.16,.2/body.length)
   let u=Math.min(1-bound,Math.max(bound,t))
   for(let k=0;k<3;k++){
    const pos=a.clone().lerp(b,u)
    const dist=Math.hypot(pos.x-tip[0],pos.y-tip[1])
    const target=tip[2]-Math.max(.6,dist*(slender?.5:.8)+(slender?0:.65))
    u=Math.max(bound,Math.min(u,(target-a.z)/(b.z-a.z)))
   }
   for(const drop of [0,.7,1.6,2.8]){
    const fraction=u-drop/(b.z-a.z)
    if(fraction<bound-.00001)break
    const root=a.clone().lerp(b,fraction)
    const dist=point.distanceTo(root)
    if(dist>(slender?4.6:6.3)||dist<.5||root.z>=tip[2]-.23)continue
    const ref={id:p.id,kind:'Shaft',part,t:fraction}
    if(!part&&!p.bridge&&!p.parent)ref.fromTop=body.length*(1-fraction)
    candidates.push({ref,root:arr(root),dist,score:dist+load*.5+(p.parent?.35:0),max:d.trunk})
   }
  }
  candidates.sort((a,b)=>a.score-b.score)
  return candidates
 }
 const book=q=>{const id=q.rootLink?.id;if(id)used.set(id,(used.get(id)||0)+1)}
 function twig(seed,small){
  for(const {ref,root,dist} of find(seed.tip,true).slice(0,24)){
   const axis=vec(root).sub(vec(seed.tip)).normalize()
   if(-axis.z<(o.rise??.4)||ray(g,arr(vec(seed.tip).addScaledVector(axis,.01)),arr(axis),dist-.013))continue
   for(const width of [Math.max(.32,dist/10),.23,...(o.detail&&dist<1.9?[.2]:[])]){
    if(width===.23&&dist>2.1)continue
    const q=proposedStick({...j,next:seed.id},g,[root,seed.tip],width,[ref,null],false,false,links)
    if(!q.post||q.error||q.warning)continue
    const p={...q.post,manual:false,reason:seed.reason,grade:'Light'}
    book(p)
    return p
   }
  }
 }
 function limb(seed,rays){
  const choices=[]
  for(const {ref,root,dist,score,max} of find(seed.tip).slice(0,18)){
   for(const {high,width,quality} of rays){
    const v=vec(high).sub(vec(root)),len=v.length()
    if(v.z<.27||v.z<Math.hypot(v.x,v.y)*(o.slope??.9)||len<.45)continue
    choices.push({ref,root,high,d:Math.min(width,max*(o.ratio??.92)),score:score+.4*len+1.2*quality})
   }
  }
  choices.sort((a,b)=>a.score-b.score)
  // Try other attachment directions before accepting a limb inside the
  // resin clearance margin. Keep the first valid route as a fallback.
  let fallback
  for(const {ref,root,high,d} of choices.slice(0,28)){
   const min=Math.max(shaftMinimum(j.settings.Resin,true,j.mode),vec(root).distanceTo(vec(high))/22)
   if(d<min)continue
   const low=arr(vec(root).lerp(vec(high),.33))
   const q={...seed,root,high,low,rootLink:ref,anchorOwner:seed.owner,bridge:true,grade:'Light'}
   for(const width of [d,min]){
    q.ResinDiameter=width
    if(audit(j,g,[q],links).size)continue
    if(nearBody(g,postShapes(j,q,links),j.settings.Resin.clearance)){
     if(!fallback&&!nearBody(g,postShapes(j,q,links),.10))fallback={...q}
     continue
    }
    book(q);return q
   }
  }
  if(fallback){book(fallback);return fallback}
 }
 return {twig,limb}
}

export function graft(j,g,prior,added,o={}){
 if(!o.graft||!j.trees||j.plateOnly)return
 const posts=prior.concat(added),c=context(j,g,posts,o)
 const hosts=hostIndex(j,g,posts,o)
 for(const [i,p] of added.entries()){
  if(!p.bridge||p.stick||p.manual||p.replaces||p.rootLink||p.tipLink)continue
  if(o.cavities&&enclosed(g,p))continue
  const seed=seedAt(j,p)
  if(!seed)continue
  const q=hosts.limb(seed,exits(c,seed,false,true))||(o.twig&&hosts.twig(seed))
  if(q)added[i]=q
 }
 if(o.chains){
  // Only established two-contact bridges can carry a second, smaller
  // contact. Never replace a host after its first connection.
  const roots=prior.concat(added)
  const pocket=hostIndex(j,g,roots,o,true),map=relation({posts:roots})
  const pinned=new Set(roots.flatMap(q=>[q.rootLink?.id,q.tipLink?.id]))
  for(const [i,p] of added.entries()){
   if(!p.bridge||p.stick||p.manual||p.replaces||p.rootLink||p.tipLink||pinned.has(p.id))continue
   if(dims(j,p,map).trunk>=(o.hostMin??.64)||o.shell&&enclosed(g,p))continue
   const q=pocket.twig(p)
   if(!q)continue
   added[i]=q
   pinned.add(q.rootLink.id)
  }
 }
}
