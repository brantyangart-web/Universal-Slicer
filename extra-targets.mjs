import {grid,engine} from './slice.mjs'
import {ray} from './geometry.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {solvedCoverage,solvedPoints} from './markers.mjs'

// Move only the sampling lattice. Do not move the part, alter the review
// filter, or add a second target inside the same nozzle footprint.
export function extraTargets(raw,g,j,s,points){
 const solved=solvedCoverage(solvedPoints(j.parts?.[j.active]))
 const sep=.7*s.nozzle
 for(const phase of [.25,.75]){
  const layout=grid([raw],s.layer,.085,j.pose)
  layout.x0+=phase*layout.pitch;layout.y0+=phase*layout.pitch
  const scan=engine([raw],layout,null,areaLimit(filterSettings(j))).scan()
  for(const [i,p] of scan.items.entries()){
   const {runs,samples}=scan.areas[i]
   if(solved(p,runs,scan.pitch,s.layer))continue
   const options=[]
   for(const [u,v] of [[0,0],...samples]){
    const hit=ray(g,[p[0]+u*scan.pitch,p[1]+v*scan.pitch,p[2]-s.layer-.001],[0,0,1],s.layer+.002)
    if(hit&&hit.point.z>s.gap*s.layer+.1)options.push(hit.point.toArray())
   }
   if(!options.length)continue
   const q=options.shift()
   if(!points.some(t=>Math.abs(t[2]-q[2])<sep&&Math.hypot(t[0]-q[0],t[1]-q[1])<sep))points.push([...q,null,true,options])
  }
 }
}
