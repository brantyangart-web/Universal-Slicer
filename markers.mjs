import {Matrix4} from 'three'
import {coverage} from './coverage.mjs'
import {arr,vec,ray} from './geometry.mjs'
import {owner} from './plate.mjs'

// A scan is an annotation on the job. Discarding a slice cache never discards
// its annotations. Keep runs in scan coordinates so they follow rigid placement.
export function recordScan(j,g,result){
 j.review={
  layer:j.settings[j.mode].layer,mode:j.mode,ignored:result.ignored||0,warnings:result.warnings,pitch:result.pitch,
  poses:j.parts.map(part=>part.pose.slice()),
  regions:result.items.map((point,i)=>({point,owner:owner(j,g,point),...result.areas[i]}))
 }
}
export function checkReview(j){
 const m=j.review
 const numbers=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
 for(const part of j.parts.flatMap(p=>[p,p.other]).filter(Boolean))if(part.solved!==undefined&&
    (!Array.isArray(part.solved)||!part.solved.every(p=>numbers(p,3))))throw Error('Invalid solved island locations.')
 for(const part of j.parts.flatMap(p=>[p,p.other]).filter(Boolean))if(part.scan)validate(part.scan)
 if(!m)return
 validate(m)
 function validate(m){
 if(!(Number.isFinite(m.layer)&&m.layer>0&&Number.isFinite(m.pitch)&&m.pitch>0&&
   Array.isArray(m.poses)&&m.poses.every(p=>numbers(p,16))&&Array.isArray(m.regions)&&m.regions.length<=3000&&
   m.regions.every(r=>Number.isInteger(r.owner)&&j.parts[r.owner]&&m.poses[r.owner]&&numbers(r.point,3)&&
     (r.pitch===undefined||Number.isFinite(r.pitch)&&r.pitch>0)&&
     Array.isArray(r.samples)&&r.samples.length<=8&&r.samples.every(s=>numbers(s,2))&&
     Array.isArray(r.runs)&&r.runs.length%3===0&&r.runs.every(Number.isFinite))))throw Error('Invalid scan markers.')
 }
}
// Store one anchor in the model's source coordinates. List ordinals and the
// grid origin are free to change on the next check.
export function markSolved(j,index,contact){
 const {point,owner:id}=j.review.regions[index],part=j.parts[id]
 const pose=contact?part.pose:j.review.poses[id]
 const anchor=vec(contact||point).applyMatrix4(new Matrix4().fromArray(pose).invert())
 part.solved??=[]
 part.solved.push(arr(anchor))
}
export function solvedPoints(part,pose=part?.pose){
 if(!part?.solved?.length)return []
 const transform=new Matrix4().fromArray(pose)
 return part.solved.map(p=>arr(vec(p).applyMatrix4(transform)))
}
// Only the connected footprint containing the accepted point can be skipped.
// A nearby detail, hole or separate layer must still be checked.
export function solvedCoverage(points){
 return ([x,y,z],runs,pitch,layer)=>{
  for(const [a,b,c] of points){
   if(c>z+1e-6||c<=z-layer+1e-6)continue
   const row=Math.round((b-y)/pitch),column=Math.round((a-x)/pitch)
   for(let k=0;k<runs.length;k+=3){
    if(runs[k]>row)break
    if(runs[k]===row&&column>=runs[k+1]&&column<=runs[k+2])return true
   }
  }
  return false
 }
}
// A scan pixel is inside the layer. The actual contact is the underside
// between that pixel and the previous slice, along the original scan axis.
function surfacePoint(j,g,id,transform,point,sites){
 const up=vec([0,0,1]).transformDirection(transform)
 for(const sample of [point,...sites]){
  // Approach from the empty side to find the outermost face even when
  // multiple shells overlap within one layer.
  const origin=vec(sample).addScaledVector(up,1e-6-j.review.layer)
  const hit=ray(g,arr(origin),arr(up),j.review.layer)
  if(!hit)continue
  const contact=arr(hit.point)
  if(owner(j,g,contact)===id)return contact
 }
 return null
}
export function visibleMarkers(j,links,errors,g){
 const items=[],sites=[],ids=[],contacts=[],m=j.review
 if(!m)return {items,sites,ids,contacts}
 const transforms=m.poses.map((pose,i)=>new Matrix4().fromArray(j.parts[i].pose).multiply(new Matrix4().fromArray(pose).invert()))
 const inverse=transforms.map(t=>t.clone().invert())
 const checks=new Map(),solved=m.poses.map((pose,i)=>solvedCoverage(solvedPoints(j.parts[i],pose)))
 for(const [index,region] of m.regions.entries()){
  const {point,owner:id,pitch=m.pitch}=region
  if(solved[id](point,region.runs,pitch,m.layer))continue
  const key=transforms[id].elements.join()
  if(!checks.has(key))checks.set(key,coverage(j.parts.length>1?{...j,posts:j.posts.filter(p=>p.owner===j.active)}:j,errors,links,inverse[id]))
  if(checks.get(key)(point,region.runs,pitch,m.layer))continue
  const transform=transforms[id]
  ids.push(index);items.push(arr(vec(point).applyMatrix4(transform)))
  sites.push(region.samples.map(([x,y])=>arr(vec([point[0]+x*pitch,point[1]+y*pitch,point[2]]).applyMatrix4(transform))))
  contacts.push(g?surfacePoint(j,g,id,transform,items.at(-1),sites.at(-1)):null)
 }
 return {items,sites,ids,contacts}
}
