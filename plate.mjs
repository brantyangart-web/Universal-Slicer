import {shiftForest} from './fdm-mesh.mjs'
import {syncLinks,withConnectors} from './anchors.mjs'
import {changeBed,configuration,configFor,defaultSupportLift} from './models.mjs'
import * as T from 'three'
import {join,world,newJob,meshGeometry,closest,vec,raftFit,arr,supports,trunkTop} from './geometry.mjs'

// Keep source vertices contiguous. Only the small directory of poses is copied by undo.
export function initPlate(j){
 j.supportLift??=defaultSupportLift
 if(!j.parts){j.parts=[{name:j.name,pose:j.pose,length:j.raw.length}];j.active=0}
 let offset=0
 for(const part of j.parts){
  if(typeof part.name!=='string'||!Array.isArray(part.pose)||part.pose.length!==16||!part.pose.every(Number.isFinite)||
     !Number.isSafeInteger(part.length)||part.length<9||part.length%9)throw Error('Invalid plate model.')
  part.offset=offset;offset+=part.length
  if(part.sourceScale!==undefined&&(!Number.isFinite(part.sourceScale)||part.sourceScale<=0||part.sourceScale>100000))throw Error('Invalid stored model scale.')
  if(part.shellInfo&&(!Number.isSafeInteger(part.shellInfo.sealed)||part.shellInfo.sealed<0||
      part.shellInfo.wall!==undefined&&(!Number.isFinite(part.shellInfo.wall)||part.shellInfo.wall<=0)))throw Error('Invalid shell data.')
  if(part.shellInfo?.innerFaces!==undefined){
   const n=part.shellInfo.innerFaces
   if(!Number.isSafeInteger(n)||n<=0||n*9>=part.length)delete part.shellInfo.innerFaces
  }
  if(!part.original){
   const box=bounds(j.raw,part)
   part.original={name:part.name,min:arr(box.min),max:arr(box.max)}
  }
 }
 if(offset!==j.raw.length||!Number.isInteger(j.active)||!j.parts[j.active])throw Error('Invalid plate directory.')
 const split=j.parts.length>1&&!j.perModel&&!!j.raft
 j.perModel=true
 for(const [id,part] of j.parts.entries()){
  delete part.checked
  if(part.config)part.config.mode??=j.mode
  if(id!==j.active&&!part.config)part.config=structuredClone({...configuration(j),forest:undefined,raft:null,autoRaft:true})
 }
 // Split old plate-wide checklists once. A scan belongs to one part from
 // here on, even when parts share the same name or their bounds overlap.
 if(j.review&&j.review.regions?.some(r=>r.owner!==j.active)){
  for(const [id,part] of j.parts.entries()){
   const scan={...j.review,regions:j.review.regions.filter(r=>r.owner===id)}
   if(id!==j.active)part.scan=scan
  }
  j.review={...j.review,regions:j.review.regions.filter(r=>r.owner===j.active)}
 }
 activate(j,j.active)
 if(split)for(const [id] of j.parts.entries())configFor(j,id).raft=raftFit(j,id)
 return j
}
export function activate(j,i){
 const part=j.parts[i]
 if(i!==j.active&&j.parts[j.active]){
  j.parts[j.active].config=configuration(j)
  j.parts[j.active].scan=j.review
  j.review=part.scan
  delete part.scan
 }
 if(part.config){
  changeBed(j,part.config.mode)
  Object.assign(j,configuration(part.config))
  delete part.config
 }
 j.active=i;j.pose=part.pose;j.name=part.name
}
export function source(j,part){return j.raw.subarray(part.offset,part.offset+part.length)}
export function assembled(j){
 const pieces=j.parts.map(p=>world(source(j,p),p.pose))
 return pieces.length===1?pieces[0]:join(pieces)
}
export function addModels(j,files,right=meshGeometry(assembled(j)).boundingBox.max.x){
 const buffers=[j.raw]
 for(const {name,raw} of files){
  const pose=newJob(name,raw,j.supportLift).pose,box=meshGeometry(raw).boundingBox
  // Leave room for two default raft margins and flares.
  pose[12]=right+10-box.min.x
  right=pose[12]+box.max.x
  buffers.push(raw);j.parts.push({name,pose,length:raw.length})
 }
 j.raw=join(buffers)
 initPlate(j)
 activate(j,j.parts.length-1)
}
// Keep the other process's exact surface before the first local FDM edit.
// All buffers are immutable so history entries can share them.
export function thickenPart(j,raw){
 const p=j.parts[j.active]
 if(j.mode!=='FDM'||p.length!==raw.length)throw Error('Thickening needs the current FDM model.')
 if(!p.alternateRaw){
  p.alternateRaw=source(j,p).slice()
  p.alternateShell=structuredClone(p.shellInfo)
 }
 replacePart(j,p.name,raw,true)
}
export function replacePart(j,name,raw,processed=false){
 const part=j.parts[j.active]
 if(!processed){
  if(part.sourceScale)raw=raw.map(x=>x*part.sourceScale)
  delete part.shellInfo;delete part.alternateRaw;delete part.alternateShell
 }
 // A revision may introduce a new island at an old dismissed location.
 delete part.solved
 delete part.scan
 j.review=undefined
 if(j.forest)j.forest={...j.forest,stale:true}
 if(part.other&&!part.alternateRaw){
  delete part.other.solved;delete part.other.scan
  if(part.other.config.forest)part.other.config.forest={...part.other.config.forest,stale:true}
 }
 j.raw=join([j.raw.subarray(0,part.offset),raw,j.raw.subarray(part.offset+part.length)])
 part.length=raw.length;part.name=name;initPlate(j)
}
// Keep existing indices stable. The first piece takes the active slot,
// and all new parts inherit the source frame and independent settings.
export function splitPart(j,pieces){
 if(!Array.isArray(pieces)||pieces.length<2||pieces.some(p=>!p.raw?.length||p.raw.length%9))throw Error('Invalid split result.')
 const id=j.active,parent=j.parts[id],buffers=j.parts.map(p=>source(j,p))
 const cfg=c=>({...configuration(c),forest:undefined,raft:null,layerMoves:undefined})
 const names=new Set(j.parts.map(p=>p.name.toLowerCase()))
 const stem=parent.name.replace(/\.(stl|obj)$/i,'')
 const other=parent.other
 const partFor=(piece,i)=>{
  let n=i+1,name
  do{name=stem+' - '+(n++)+'.stl'}while(names.has(name.toLowerCase()))
  names.add(name.toLowerCase())
  const part={name,pose:parent.pose.slice(),manualGrades:structuredClone(parent.manualGrades),fdmGrades:structuredClone(parent.fdmGrades),traceSettings:structuredClone(parent.traceSettings),brushSettings:structuredClone(parent.brushSettings),length:piece.raw.length,sourceScale:parent.sourceScale,colorTag:parent.colorTag,
   shellInfo:piece.shellInfo,alternateRaw:piece.alternateRaw,alternateShell:piece.alternateShell}
  if(i)part.config=structuredClone(cfg(j))
  if(other)part.other={pose:other.pose.slice(),config:structuredClone(cfg(other.config)),posts:[]}
  return part
 }
 const parts=pieces.map(partFor)
 j.parts[id]=parts[0];buffers[id]=pieces[0].raw
 for(let i=1;i<parts.length;i++){j.parts.push(parts[i]);buffers.push(pieces[i].raw)}
 const removed=withConnectors(j.posts,j.posts.filter(p=>p.owner===id||p.anchorOwner===id).map(p=>p.id))
 j.posts=j.posts.filter(p=>!removed.has(p.id))
 j.forest=undefined;j.raft=null;j.review=undefined;j.layerMoves=undefined
 j.raw=join(buffers)
 initPlate(j)
}
// Compact a multi-delete once. Reindex owners and both profiles' annotations
// together, even when the active model is among the removed parts.
export function removeParts(j,ids){
 const removed=new Set(ids),old=j.active,keep=[],remap=new Map()
 j.parts.forEach((p,i)=>{if(!removed.has(i)){remap.set(i,keep.length);keep.push(p)}})
 if(!keep.length)throw Error('No remaining models.')
 const posts=list=>list.filter(p=>remap.has(p.owner)&&(p.anchorOwner==null||remap.has(p.anchorOwner))).map(p=>{
  p.owner=remap.get(p.owner)
  if(p.anchorOwner!=null)p.anchorOwner=remap.get(p.anchorOwner)
  return p
 })
 const active=remap.get(old)??Math.min(old,keep.length-1)
 activate(j,[...remap.keys()][active])
 j.posts=posts(j.posts)
 function scan(s){
  return s&&{...s,poses:s.poses.filter((_,i)=>remap.has(i)),
   regions:s.regions.filter(r=>remap.has(r.owner)).map(r=>({...r,owner:remap.get(r.owner)}))}
 }
 j.review=scan(j.review)
 for(const p of keep){
  if(p.scan)p.scan=scan(p.scan)
  if(p.other){
   p.other.posts=posts(p.other.posts)
   if(p.other.scan)p.other.scan=scan(p.other.scan)
  }
 }
 j.raw=join(keep.map(p=>source(j,p)))
 j.parts=keep;j.active=active
 initPlate(j)
}
export function removePart(j){removeParts(j,[j.active])}
export function setPose(j,pose){
 j.parts[j.active].pose=pose;j.pose=pose
}
export function bounds(a,p){
 const b=new T.Box3()
 return b.setFromArray(a.subarray(p.offset,p.offset+p.length))
}
export function owner(j,g,point){
 if(Number.isInteger(g.userData.part))return g.userData.part
 if(j.parts.length===1)return 0
 const hit=closest(g,point)
 // closestPointToPoint already returns the original triangle index.
 const offset=9*hit.faceIndex
 return j.parts.findIndex(p=>p.offset+p.length>offset)
}
export function assignOwners(j,g){
 const byId=new Map(j.posts.map(p=>[p.id,p]))
 for(const p of j.posts){
  if(!j.parts[p.owner])p.owner=owner(j,g,p.tip)
  if(p.bridge)p.anchorOwner=p.owner
 }
 for(const p of j.posts)if(p.parent&&byId.get(p.parent)?.owner!==p.owner)p.parent=0
}
export function placementDelta(j,pose){
 if(pose.slice(0,12).every((v,i)=>v===j.pose[i])){
  return new T.Matrix4().makeTranslation(...[12,13,14].map(i=>pose[i]-j.pose[i]))
 }
 return new T.Matrix4().fromArray(pose).multiply(new T.Matrix4().fromArray(j.pose).invert())
}
// Keep the same sampling phase relative to the plate. The displacement,
// rather than the absolute height, is a multiple of the current layer.
export function liftDelta(j,dz,minimum=false){
 if(j.layerMoves===false||!j.forest&&!j.posts.some(p=>p.owner===j.active||p.anchorOwner===j.active))return dz
 const layer=j.settings[j.mode].layer
 return (minimum?Math.ceil((dz-1e-5)/layer):Math.round(dz/layer))*layer
}
// Use the world-space minimum after all rotations and replacements. An
// explicit height edit can lower a part, automatic placement can only lift.
export function keepHeight(j){
 return j.mode==='FDM'&&j.keepHeight===true
}
export function supportLiftDelta(j,bottom,explicit=false){
 if(!explicit&&keepHeight(j,bottom))return 0
 const dz=(j.supportLift??defaultSupportLift)-bottom
 if(Math.abs(dz)<1e-5||!explicit&&dz<0)return 0
 return liftDelta(j,dz,true)
}
export function raiseModel(j,dz){
 if(!dz)return
 const pose=j.pose.slice()
 pose[14]+=dz
 moveModel(j,pose)
}
// Contacts follow surfaces. Plate trunks keep their vertical orientation and
// elbow length, rotating their horizontal offsets around the upper contact.
export function movePost(p,index,delta){
 const move=a=>arr(vec(a).applyMatrix4(delta))
 const q={...p}
 if(p.owner===index){
  q.tip=move(p.tip)
  if(p.bridge)q.high=move(p.high)
  else{
   const shift=vec(q.tip).sub(vec(p.tip))
   const yaw=Math.atan2(delta.elements[1],delta.elements[0])
   for(const k of p.bend?['root','low','bend','high']:['root','low','high']){
    const offset=vec(p[k]).sub(vec(p.tip)).applyAxisAngle(new T.Vector3(0,0,1),yaw)
    q[k]=arr(offset.add(vec(q.tip)))
    if(k==='low'||k==='root')q[k][2]=p[k][2]
   }
   // A routed shoulder can be shorter than 0.05 mm. Only adjust its
   // upper elbow if lowering the model pushed the bend into the foot.
   if(q.bend&&q.bend[2]<q.low[2]+.05&&shift.z<0){
    q.bend[2]=q.low[2]+.05
    q.high[2]=Math.max(q.high[2],q.bend[2]+.05)
   }
   if(q.high[2]<q.low[2]+.05&&shift.z<0){
    q.low[2]=Math.max(.01,Math.min(q.low[2],q.tip[2]*.25))
    q.high[2]=Math.max(q.low[2]+.01,q.tip[2]*.65)
   }
  }
 }
 if(p.bridge&&p.owner===index){q.root=move(p.root);q.low=move(p.low)}
 return q
}
export function movedPosts(j,delta){
 const posts=j.posts.map(p=>movePost(p,j.active,delta))
 const old=new Map(j.posts.map((p,i)=>[p.id,i]))
 for(const p of posts){
  if(!p.parent||p.owner!==j.active||!old.has(p.parent))continue
  const i=old.get(p.parent),before=j.posts[i],after=posts[i]
  // Fractions on a stretching trunk would drag every joint down the shaft.
  // Keep its offset below the top elbow until the foot limits a downward move.
  const height=trunkTop(after)[2]-after.low[2]
  if(height===trunkTop(before)[2]-before.low[2])continue
  const offset=(1-p.fraction)*(trunkTop(before)[2]-before.low[2])
  if(height>0)p.fraction=Math.max(0,Math.min(1,1-offset/height))
 }
 syncLinks({...j,posts})
 return posts
}
export function moveModel(j,pose){
 const delta=placementDelta(j,pose)
 const horizontal=pose[14]===j.pose[14]&&pose.slice(0,12).every((v,i)=>v===j.pose[i])
 if(j.forest){
  const m=delta.elements
  if(Math.abs(m[10]-1)>1e-7)throw Error('Tilt requires new FDM routes.')
  j.forest=shiftForest(j.forest,m[12],m[13],m[14],Math.atan2(m[1],m[0]))
 }
 j.posts=movedPosts(j,delta)
 setPose(j,pose)
 if(horizontal&&j.raft?.outline){
  j.raft.outline=j.raft.outline.map(([x,y])=>[x+delta.elements[12],y+delta.elements[13]])
 }else if(j.raft)j.raft=raftFit(j)
}
export function shiftLayout(j,offsets){
 const active=j.active
 for(const [i,[dx,dy]] of offsets.entries()){
  activate(j,i)
  const pose=j.pose.slice()
  pose[12]+=dx;pose[13]+=dy
  moveModel(j,pose)
 }
 activate(j,active)
}
export function originalFrame(j){
 const part=j.parts[j.active],posts=j.posts.filter(p=>p.owner===j.active)
 const inverse=new T.Matrix4().fromArray(part.pose).invert()
 const model=source(j,part)
 const a=supports({...j,parts:undefined,posts})
 const objects=a.length?[model,world(a,inverse.elements)]:[model]
 return part.sourceScale?objects.map(raw=>raw.map(x=>x/part.sourceScale)):objects
}
