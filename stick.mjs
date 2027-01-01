import {linkPoint} from './anchors.mjs'
import {audit,dims,vec,arr,stickSize,ray,index,postShapes,relation} from './geometry.mjs'
import {obstruction} from './solids.mjs'
import {owner} from './plate.mjs'
import {configFor} from './models.mjs'
import {applyPreset,resizeResin} from './strength.mjs'

// A stick has a straight shaft and short contact tapers. Its midpoint is derived from
// the endpoints, never an independently draggable elbow.
export function midpoint(post){
 post.low=post.high=arr(vec(post.root).lerp(vec(post.tip),.5))
 return post
}
// Manual stick placement and snaps may override a clearance warning. The
// full audit still records it for Review, cleanup and STL export.
export function stickCollision(issue){
 return issue==='Stick intersects model'||issue==='Stick inside model'
}
// Deliberate manual overrides stay visible to Review. A missing anchor,
// invalid span or impossible FDM gap must never produce an empty solid.
export function connectorWarning(issue){
 return issue==='Exceeds maximum branch tilt'||/ (intersects|inside) model$/.test(issue)
}

export function articulatedStick(j,p){
 if(!p.stick||!p.bridge)return
 const config=configFor(j,p.owner),mode=config.mode||j.mode,s=config.settings[mode]
 const size=dims(j,p,relation(j))
 const next={...p,manual:true,stick:false,reason:'Bridge',fixedShaft:true,
  [mode+'Diameter']:size.stem,bridgeTip:size.tip}
 if(!fitBridge(next,p.fdmPreset?{...s,...p.fdmPreset}:s)||next.high[2]-next.low[2]<.03)return
 return next
}
export function dragElbow(p,orig,lower,dz,s){
 const gap=p.tipLink?0:Math.max(0,p.fdmPreset?.gap??s.gap)*s.layer
 const key=lower?'low':'high'
 const min=lower?p.root[2]+.04:p.low[2]+.03
 const max=lower?p.high[2]-.03:p.tip[2]-gap-.04
 if(max<=min)return false
 p[key][2]=Math.max(min,Math.min(max,orig[key][2]+dz))
 return true
}

function fitBridge(post,s){
 const {root,tip,rootLink,tipLink}=post
 const gap=tipLink?0:s.layer*Math.max(0,s.gap)
 const span=tip[2]-root[2]-gap
 if(!(tipLink&&rootLink)&&span<.08)return false
 const reach=Math.min(1.4,span*.28)
 // Use an elbow at each model face and a full-width join inside each host.
 post.low=[root[0],root[1],root[2]+reach]
 post.high=[tip[0],tip[1],tip[2]-gap-reach]
 if(rootLink)post.low=arr(vec(root).lerp(vec(tipLink?tip:post.high),.25))
 if(tipLink)post.high=arr(vec(tip).lerp(vec(rootLink?root:post.low),.25))
 return true
}

// Work from the initial pose on every pointer event. An elbow follows its
// contact until the gap gets too small, then both elbows fit the new span.
export function moveBridgeEnd(p,orig,key,point,ref,s){
 if(orig.fdmPreset)s={...s,...orig.fdmPreset}
 const link=key+'Link',joint=key==='root'?'low':'high'
 const next={...orig,[key]:point,[link]:ref}
 if(next.tip[2]<next.root[2]||vec(next.tip).distanceTo(vec(next.root))<.05)return false
 const gap=next.tipLink?0:s.layer*Math.max(0,s.gap)
 next[joint]=arr(vec(orig[joint]).add(vec(point).sub(vec(orig[key]))))
 if(ref||orig[link]||next.high[2]<=next.low[2]+.02||
    next.low[2]<=next.root[2]||next.high[2]>=next.tip[2]-gap){
  if(!fitBridge(next,s))return false
 }
 if(p.fdmPads&&next.tip[2]-next.root[2]<=gap+.001)return false
 p[key]=point;p.low=next.low.slice();p.high=next.high.slice()
 if(ref)p[link]=ref
 else delete p[link]
 return true
}

export function proposedStick(j,g,points,diameter=0,refs=[],bridge=false,rib=false,existing=null,sizing={}){
 if(!points[0]||!points[1])return {}
 if(refs[0]?.id!=null&&refs[0].id===refs[1]?.id)return {error:'Choose two different supports.'}
 const links=existing||relation(j)
 const [a,b]=points.map((point,i)=>refs[i]?linkPoint(j,links,refs[i],j.active)?.toArray():point)
 if(!a||!b)return {error:'Pick a visible support on this model.'}
 const [root,tip,rootLink,tipLink]=a[2]<=b[2]?[a,b,...refs]:[b,a,refs[1],refs[0]]
 const length=vec(root).distanceTo(vec(tip))
 if(length<.05)return {error:'Choose two points at least 0.05 mm apart.'}
 const who=tipLink?j.active:owner(j,g,tip),config=configFor(j,who),mode=config.mode||j.mode
 const post=midpoint({
  id:j.next,owner:who,anchorOwner:rootLink?j.active:owner(j,g,root),tip:tip.slice(),root:root.slice(),
  parent:0,manual:true,bridge:true,stick:true,size:1,reason:'Stick'
 })
 if(who!==post.anchorOwner)return {error:'Choose endpoints on the same model.'}
 if(mode==='FDM'){
  post.fdmPads=true
  if(sizing.fdmPreset)post.fdmPreset=sizing.fdmPreset
  if(rib){post.rib=true;post.reverse=rib%2===0;post.compact=rib>2;post.relief=rib>4;post.wideRib=rib<7&&config.treeOptions?.detail!==false}
  if(!bridge&&!diameter)post.FDMDiameter=Math.max(.3,1.6*config.settings.FDM.nozzle)
 }
 if(rootLink)post.rootLink=rootLink
 if(tipLink)post.tipLink=tipLink
 if(bridge){
  const s=config.settings[mode]
  post.stick=false;post.size=s.scale;post.reason='Bridge'
  if(!fitBridge(post,post.fdmPreset?{...s,...post.fdmPreset}:s))return {error:'Too little height'}
  if(mode==='FDM'&&diameter>0){
   post[mode+'Diameter']=diameter
   post[mode+'Diameter']=dims(j,post,links).stem
  }
 }else if(mode==='FDM'&&diameter>0)post[mode+'Diameter']=stickSize(mode,config.settings[mode],diameter).stem
 if(mode==='Resin'){
  applyPreset(j,post,sizing.grade)
  if(sizing.tip>0)resizeResin(j,post,'contact',sizing.tip)
  if(diameter>0)resizeResin(j,post,'shaft',diameter)
 }
 const issue=audit(j,g,[post],links).get(post.id)
 return connectorWarning(issue)?{post,length,warning:issue}:{post,length,error:issue}
}

// Probe downward from the island, stopping at the first surface. Never
// jump over an intervening shell to find a more convenient lower anchor.
const fan=[0,20,38,54,68].flatMap((angle,i)=>{
 const n=i?8*i:1,r=angle*Math.PI/180
 return Array.from({length:n},(_,k)=>{
  const a=(k+.5*(i%2))*2*Math.PI/n
  return [Math.cos(a)*Math.sin(r),Math.sin(a)*Math.sin(r),-Math.cos(r)]
 })
})

export function trySticks(raw,j,contacts,progress=()=>{}){
 const g=index(raw),fdm=j.mode==='FDM',s=j.settings[j.mode]
 const posts=j.posts.slice(),map=relation(j)
 let warnings=0
 for(const [i,tip] of contacts.entries()){
  progress(i/contacts.length)
  if(!tip||posts.some(p=>vec(p.tip).distanceToSquared(vec(tip))<.08**2))continue
  const paths=[]
  for(const dir of fan){
   if(fdm&&-dir[2]<.75)continue
   const start=arr(vec(tip).addScaledVector(vec(dir),.004))
   const hit=ray(g,start,dir,6)
   if(!hit||hit.point.z<.01||tip[2]-hit.point.z<Math.max(.09,s.layer*Math.max(0,s.gap)+.06))continue
   const incidence=-hit.face.normal.dot(vec(dir))
   if(incidence<.08)continue
   paths.push({root:arr(hit.point),score:hit.distance*(1.8+.8*dir[2])+.3*(1-incidence)})
  }
  paths.sort((a,b)=>a.score-b.score)
  let best,near
  for(const {root} of paths){
   for(const width of fdm?[Math.max(.3,2.4*s.nozzle),Math.max(.3,1.6*s.nozzle)]:[.3,.2]){
    const {post,error,warning}=proposedStick(j,g,[root,tip],width)
    if(error||!post||post.owner!==j.active||post.anchorOwner!==j.active)continue
    if(!warning){best=post;break}
    // Only a shallow side graze may be proposed for manual review. The
    // center and inner core must be clear. Keep the ordinary orange flag.
    if(!fdm&&!near&&width===.2&&warning==='Stick intersects model'){
     const core=postShapes(j,post,map).map(p=>({...p,r0:p.r0*.45,r1:p.r1*.45}))
     if(!obstruction(g,core))near=post
    }
   }
   if(best)break
  }
  if(!best&&near){best=near;warnings++}
  if(best){
   best.manual=false
   posts.push(best);j.next++
  }
 }
 return {posts,count:posts.length-j.posts.length,next:j.next,warnings}
}
