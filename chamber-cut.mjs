import {Matrix4} from 'three'

// The lasso edits the proposed void in source coordinates. The outer shell,
// other voids and all existing support geometry are left untouched.
export function trimChambers(M,original,cuts,own,batch=false){
 const next=original.slice(),groups=new Map()
 for(const {id,polygon,frame,length,ceiling,pose} of cuts){
  if(!Number.isInteger(id)||!next[id]||!Array.isArray(polygon)||polygon.length<3||polygon.length>1024||
   !polygon.every(p=>p.length===2&&p.every(Number.isFinite))||
   frame?.length!==16||!frame.every(Number.isFinite)||!Number.isFinite(length)||length<=0)throw Error('Invalid lasso.')
  // CrossSection accepts positively wound outlines. Drag in either direction.
  const area=polygon.reduce((sum,[x,y],i)=>{
   const q=polygon[(i+1)%polygon.length]
   return sum+x*q[1]-y*q[0]
  },0)
  if(Math.abs(area)<1e-6)throw Error('Draw a wider loop.')
  const section=own(new M.CrossSection([area<0?polygon.slice().reverse():polygon]))
  let cutter=own(own(section.extrude(length)).transform(frame))
  if(Number.isFinite(ceiling))cutter=own(cutter.trimByPlane([0,0,-1],-ceiling))
  if(pose)cutter=own(cutter.transform(new Matrix4().fromArray(pose).invert().toArray()))
  const key=batch?id:Symbol()
  if(!groups.has(key))groups.set(key,{id,tools:[]})
  groups.get(key).tools.push(cutter)
 }
 for(const {id,tools} of groups.values()){
  // Overlapping marks cut once. Resolve the connected pockets only after
  // every marked neck on this chamber has been removed.
  const cutter=tools.length===1?tools[0]:own(M.Manifold.union(tools))
  const before=next[id],remainder=own(before.body.subtract(cutter))
  if(remainder.status()!=='NoError')throw Error('Could not cut this outline.')
  // A narrow stroke across a neck may disconnect several pockets. Keep
  // only the largest connected void so those pockets cannot trap resin.
  const parts=remainder.decompose().map(own)
  let body,volume=0
  for(const part of parts){
   const v=part.volume()
   if(v>volume){volume=v;body=part}
  }
  if(!body||volume<1e-7)throw Error('Lasso covers the whole chamber.')
  if(!batch&&before.volume-volume<Math.max(1e-7,before.volume*1e-10))throw Error('Lasso missed this chamber.')
  next[id]={body,volume}
 }
 return next
}

