import {Matrix4,Quaternion,Vector3} from 'three'
import {world,index,meshGeometry,supports} from './geometry.mjs'
import {grid,engine} from './slice.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {search} from './orientation.mjs'
import {routeAuto} from './fdm-auto.mjs'

// Candidate evaluation deliberately uses an extra raster phase and no
// contact credit. A missing raster start therefore remains part of the
// cost even when the intended contact is within the review tolerance.
export function probe(job,raw,phase=0){
 const layer=job.settings.FDM.layer,arrays=job.forest?[raw,supports(job)]:[raw]
 const layout=grid(arrays,layer,.085,job.pose)
 layout.x0+=phase*layout.pitch;layout.y0+=phase*layout.pitch
 const scan=engine(arrays,layout,null,areaLimit(filterSettings(job))).scan()
 const big=scan.areas.filter(a=>a.runs.reduce((n,v,i,r)=>n+(i%3===2?v-r[i-1]+1:0),0)*layout.pitch**2>.04).length
 return {total:scan.total,big,warnings:scan.warnings}
}
const up=new Vector3(0,0,1)
export function candidatePose(src,pose,dir,lift,target){
 const rot=new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(...dir).normalize(),up))
 rot.multiply(new Matrix4().fromArray(pose))
 const box=meshGeometry(world(src,rot.elements)).boundingBox
 const d=target.clone().sub(box.getCenter(new Vector3()))
 d.z=lift-box.min.z
 return rot.premultiply(new Matrix4().makeTranslation(...d.toArray())).toArray()
}

export function quality(info,phase,cost){
 return info.flags*10000+Math.max(0,info.left-9)*4+info.left+
 .28*phase.total+phase.big+.09*(info.placed||0)+.12*(info.exceptions||0)+.015*info.blocked+.006*info.tips+.06*info.trunks+3*cost
}

export function betterPose(a,b){
 if(a.info.flags!==b.info.flags)return a.info.flags<b.info.flags
 if((a.info.left<10)!==(b.info.left<10))return a.info.left<10
 return a.score<b.score
}

// Explicit pose search only. This is separate from growing at an existing
// placement. Search never commits a pose or mutates the caller's profile.
export function comparePoses(src,job,lift,tilt=180,progress=()=>{},depth=4,starting=false){
 const raw=world(src,job.pose),box=meshGeometry(raw).boundingBox
 const center=box.getCenter(new Vector3())
 // The original file may have a broad underside exactly aligned with
 // one of its own axes even after several rotations on the plate.
 const matrix=new Matrix4().fromArray(job.pose)
 const axes=[[1,0,0],[0,1,0],[0,0,1]].flatMap(v=>{
  const axis=new Vector3(...v).transformDirection(matrix)
  return [axis.toArray(),axis.negate().toArray()]
 })
 const options=search(raw,'FDM',lift,tilt,job.settings.FDM.angle,axes)
 const base=Math.max(1,options.best.cost),first=starting?options.best:options.original
 const attempts=[]
 let winner
 function local(v){
  const pose=candidatePose(src,job.pose,v.up,lift,center)
  return {...job,posts:[],forest:null,review:null,pose,parts:[{...job.parts[0],pose,solved:[]}]}
 }
 function evaluate(v){
  const j=local(v),model=world(src,j.pose)
  try{
   const plan=routeAuto(j,model,()=>{},true),phase=probe(j,model,.5)
   const score=quality(plan.info,phase,v.cost/base)
   const record={up:v.up,cost:v.cost,info:plan.info,phase,score}
   attempts.push(record)
   // The first layout is the user's starting orientation. Never
   // recommend a regression in uncovered regions for a cheaper layout.
   const baseline=attempts[0]?.info
   if(baseline&&plan.info.flags>=baseline.flags&&plan.info.left>baseline.left)return
   if(!winner||betterPose(record,winner.record))winner={...plan,pose:j.pose,score,record}
  }catch(e){attempts.push({up:v.up,failure:e.message})}
 }
 evaluate(first)
 progress(.1)
 const initial=winner?.info
 if(!initial||initial.left>2||initial.placed>22||winner.record.phase.big>=3){
  const poses=[]
  const choices=options.candidates.filter(v=>v!==first)
  for(const [i,v] of choices.entries()){
   progress(.1+.32*i/choices.length)
   const j=local(v)
   try{
    const p=probe(j,world(src,j.pose))
    poses.push({v,rank:p.total+p.big+.08*p.warnings+v.cost*.02})
   }catch{}
  }
  const next=poses.sort((a,b)=>a.rank-b.rank).slice(0,depth)
  // If a dense layout is dominated by tiny internal ribs, include a
  // candidate based on every source axis even on a complex hollow shell.
  if(initial?.left>=80||initial?.placed>500){
   const sourceChoices=poses.filter(({v})=>axes.some(a=>new Vector3(...v.up).dot(new Vector3(...a))>.999999))
   for(const q of sourceChoices.slice(0,3))if(!next.includes(q))next.push(q)
  }
  for(const [i,{v}] of next.entries()){
   progress(.42+.55*i/next.length)
   evaluate(v)
  }
 }
 if(!winner)throw Error(attempts[0].failure||'No clear FDM tree routes. Previous layout kept.')
 progress(1)
 return {...winner,attempts}
}
