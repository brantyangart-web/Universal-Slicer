import {setForest,syncLinks} from './anchors.mjs'
import {index,checkedSupports,audit,relation} from './geometry.mjs'
import {recordScan,visibleMarkers,solvedCoverage,solvedPoints} from './markers.mjs'
import {coverage} from './coverage.mjs'
import {grid,engine} from './slice.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {grow} from './fdm-plan.mjs'
import {rescue} from './fdm-rescue.mjs'
import {treeSettings,automaticOptions} from './fdm-mesh.mjs'
import {stabilize} from './fdm-stability.mjs'

// Re-create only unedited automatic additions. A manual child also pins
// the parent it needs. All operations use the active model's working job.
export function retained(posts){
 const linked=new Set(posts.flatMap(q=>[q.parent,q.tipLink?.id,q.rootLink?.id]))
 return posts.filter(p=>p.manual||linked.has(p.id)||p.bridge&&!p.rib||p.parent)
}

export function inspect(job,g,raw,{x=0,y=0,pitch=.085}={}){
 const links=relation(job),errors=audit(job,g,job.posts,links)
 const layer=job.settings.FDM.layer,arrays=[raw,checkedSupports(job,errors)]
 const solved=solvedCoverage(solvedPoints(job.parts[0])),covered=coverage(job,errors,links)
 const layout=grid(arrays,layer,pitch,job.pose)
 layout.x0+=x*layout.pitch;layout.y0+=y*layout.pitch
 const result=engine(arrays,layout,(...args)=>solved(...args)||covered(...args),areaLimit(filterSettings(job))).scan()
 recordScan(job,g,result)
 const visible=visibleMarkers(job,links,errors,g)
 return {...visible,flags:errors.size,left:visible.items.length+result.total-result.items.length,outline:result.warnings}
}

// Use a worker-local job so cancellation cannot commit half a layout.
export function routeAuto(job,raw,progress=()=>{},evaluate=false){
 const opts=job.treeOptions=automaticOptions(job)
 job.posts=retained(job.posts)
 let forest=grow(raw,job,{action:'auto'},p=>progress(.64*p))
 setForest(job,forest)
 syncLinks(job,relation(job))
 let initial,after,details={},surface
 // Keep automatic ribs from anchoring on the top of a seated model.
 const ribs=!opts.plateOnly&&opts.sticks!==false&&opts.ribs!==false&&!raw.some((z,i)=>i%3===2&&z<=.0001)
 if(evaluate||ribs){
  const g=surface=index(raw)
  initial=inspect(job,g,raw)
  if(ribs){
   details=rescue(job,g,initial,p=>progress(.7+.1*p))
   if(opts.detail!==false){
    const shifted=inspect(job,g,raw,{x:.5,y:.5})
    const extra=rescue(job,g,shifted,p=>progress(.83+.12*p))
    for(const k of ['placed','exceptions','tabs','risks'])details[k]+=extra[k]
   }
  }
  if(evaluate)after=details.placed?inspect(job,g,raw):initial
 }
 if(opts.stability&&!opts.plateOnly){
  const g=surface||index(raw)
  // This pass only appends parts and changes diameters. Preserve links
  // to the original sections instead of snapping them to nearby braces.
  forest=stabilize(g,forest,treeSettings(job),{posts:job.posts,skipped:solvedPoints(job.parts[0])})
  job.forest=forest
  if(evaluate)after=inspect(job,g,raw)
 }
 progress(1)
 const info={...details,initial:initial?.left,left:after?.left,flags:after?.flags,outline:after?.outline,unmapped:after?.contacts.filter(p=>!p).length,
  tips:forest.tips.length,blocked:forest.blocked,trunks:forest.roots}
 return {forest,posts:job.posts,next:job.next,info}
}
