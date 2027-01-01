// Adapted from the local FDM Lab experiment.
import {engine,grid} from './slice.mjs'
import {ray,triangles} from './geometry.mjs'
const cache=new WeakMap()
// Use the same layer origin as the desktop layer preview. Keep the full
// XY footprint, since a single long island may already have an off-center tip.
export function islands(g,s){
 const prev=cache.get(g)
 if(prev?.layer===s.layer)return prev.list
 const raw=triangles(g),shift=0
 for(let i=2;i<raw.length;i+=3)raw[i]-=shift
 const layout=grid([raw],s.layer,.12)
 if(layout.n*layout.w*layout.h>350000000)throw Error('Model too large for the island scan at this layer height.')
 const scan=engine([raw],layout).scan()
 if(scan.total>scan.items.length)throw Error('Too many islands for this scan.')
 const list=scan.items.map(([x,y,h],i)=>{
  const z=h+shift
  const hit=ray(g,[x,y,z],[0,0,-1],s.layer+.001)
  return {p:hit?.point.toArray()??[x,y,z],z,pitch:scan.pitch,runs:scan.areas[i].runs,hit:!!hit}
 })
 cache.set(g,{layer:s.layer,list})
 return list
}
export function covered(area,tips,s){
 const {p:[x,y],pitch,runs,z}=area
 return tips.some(t=>{
  if(t.top>z||z-t.top>(s.gap+2.5)*s.layer)return false
  const dx=t.p[0]-x,dy=t.p[1]-y
  for(let k=0;k<runs.length;k+=3){
   const a=runs[k+1]*pitch,b=runs[k+2]*pitch
   if(Math.hypot(dy-runs[k]*pitch,dx-Math.min(b,Math.max(a,dx)))<s.tip/2+pitch*.71)return true
  }
  return false
 })
}
export function missing(g,s,p){return islands(g,s).filter(a=>!covered(a,p.tips,s))}
