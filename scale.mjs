import {source} from './plate.mjs'
import {world} from './geometry.mjs'
import {configFor} from './models.mjs'
import {Box3} from 'three'

const pivot=({min,max})=>[(min.x+max.x)/2,(min.y+max.y)/2,min.z]
function adjust(pose,center,factor){
 const next=pose.slice()
 for(let k=0;k<3;k++)next[12+k]=center[k]+factor*(pose[12+k]-center[k])
 return next
}
function boxOf(raw,pose){return new Box3().setFromArray(world(raw,pose))}

// Scale the selection as one assembly about the bottom of its bounds. A
// dormant profile shares the mesh but retains its own placement on its bed.
export function scaleParts(j,ids,factor,boxFor){
 const set=new Set(ids),group=new Box3()
 if(!set.size||!Number.isFinite(factor)||factor<=0)throw Error('Invalid scale.')
 for(const i of set){
  const p=j.parts[i],value=(p.sourceScale||1)*factor
  if(!Number.isFinite(value)||value<1e-6||value>100000)throw Error('Scale is outside the supported range.')
  group.union(boxFor?boxFor(i):boxOf(source(j,p),p.pose))
 }
 const center=pivot(group),next=j.raw.slice()
 for(const i of set){
  const p=j.parts[i],raw=source(j,p),c=configFor(j,i)
  if(Array.isArray(p.pivotProfiles))for(const profile of p.pivotProfiles){
   if(Array.isArray(profile?.frame))for(let k=12;k<15;k++)profile.frame[k]*=factor
  }
  p.pose=adjust(p.pose,center,factor)
  if(i===j.active){j.pose=p.pose;j.review=undefined}
  c.forest=undefined;c.raft=null
  delete p.solved;delete p.scan
  if(p.other){
   const other=p.other
   other.pose=adjust(other.pose,pivot(boxOf(p.alternateRaw||raw,other.pose)),factor)
   other.posts=[];other.config.raft=null;other.config.forest=undefined
   delete other.solved;delete other.scan
  }
  if(p.alternateRaw)p.alternateRaw=p.alternateRaw.map(x=>x*factor)
  if(p.alternateShell?.wall)p.alternateShell.wall*=factor
  p.sourceScale=(p.sourceScale||1)*factor
  if(p.shellInfo?.wall)p.shellInfo.wall*=factor
  for(let k=p.offset,end=k+p.length;k<end;k++)next[k]*=factor
 }
 j.posts=j.posts.filter(p=>!set.has(p.owner)&&!set.has(p.anchorOwner))
 j.raw=next
}
export function scalePart(j,factor){scaleParts(j,[j.active],factor)}
