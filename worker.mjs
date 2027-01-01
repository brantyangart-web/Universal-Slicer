import {loopField} from './loop-field.mjs'
import {reviewBalance} from './pull-review.mjs'
import {pullMap,pressureCut} from './pull-map.mjs'
import {resinAngles} from './resin-pose.mjs'
import {pathInput,starts} from './fdm-paths.mjs'
import {deposition} from './fdm-deposition.mjs'
import {augment} from './fdm-feedback.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {comparePoses} from './fdm-pose.mjs'
import {rescue} from './fdm-rescue.mjs'
import {index} from './geometry.mjs'
import {grow} from './fdm-plan.mjs'
import {search} from './orientation.mjs'
import {grid,engine} from './slice.mjs'
import {coverage} from './coverage.mjs'
import {solvedCoverage} from './markers.mjs'
import {generate,updateSupports} from './planner.mjs'
import {hollowLayer} from './hollow-layer.mjs'
import {traceSession} from './trace.mjs'
import {routePaint} from './surface.mjs'
import {trySticks} from './stick.mjs'
import {refit} from './contact-fit.mjs'
import {layerMetrics,contactMetrics} from './print-check.mjs'
let slices,prepared,tracer
self.onmessage=({data:m})=>{
  const {id,op}=m
  function send(data,transfer=[]){self.postMessage({id,op,...data},transfer)}
  try{
    if(op==='balancePull'){
      const result=reviewBalance(m.raw,m.job,{scenario:m.scenario,steps:m.fine?30000:320,width:m.fine?360:208},progress=>send({progress}))
      send({result})
    }else if(op==='pull'){
      const result=pullMap(m.raw,m.job,{scenario:m.scenario,steps:m.fine?30000:320,width:m.fine?360:208,errors:m.errors,progress:value=>send({progress:value}),visual:true})
      send({result},[result.projection.values.buffer])
    }else if(op==='pathFile'){
      const result=pathInput(m.raw,m.job)
      send({result},[result.file])
    }else if(op==='pathRead'){
      if(!m.forest)send({result:starts(m.bytes,m.offset)})
      else{
       const {points,struts,...result}=deposition(m.bytes,m.offset,m.forest,m.layer,m.low)
       send({result})
      }
    }else if(op==='pathFill'){
      send({result:augment(m.raw,m.job,m.spots)})
    }else if(op==='autoFdm'){
      send({result:routeAuto(m.job,m.raw,progress=>send({progress}))})
    }else if(op==='compareResin'){
      send({result:resinAngles(m.raw,m.job,m.lift,m.tilt,progress=>send({progress}),m.pull)})
    }else if(op==='compareFdm'){
      send({result:comparePoses(m.raw,m.job,m.lift,m.tilt,progress=>send({progress}),5)})
    }else if(op==='forest'){
      send({result:grow(m.raw,m.job,m.edit,progress=>send({progress}))})
    }else if(op==='orient'){
      send({result:search(m.raw,m.mode,m.lift,m.tilt,m.angle)})
    }else if(op==='refit'){
      send({result:refit(m.job,index(m.raw))})
    }else if(op==='update'){
      send({result:updateSupports(m.raw,m.job,progress=>send({progress}))})
    }else if(op==='sticks'&&m.job.mode==='FDM'&&!m.job.treeOptions?.plateOnly){
      const details=rescue(m.job,index(m.raw),m,progress=>send({progress}))
      send({result:{...details,count:details.placed,posts:m.job.posts,next:m.job.next,warnings:0}})
    }else if(op==='sticks'){
      send({result:trySticks(m.raw,m.job,m.contacts,progress=>send({progress}))})
    }else if(op==='trace'){
      if(m.raw)tracer=traceSession(m.raw,m.posts)
      send({result:tracer(m.options)})
    }else if(op==='paint'){
      send({result:routePaint(m.raw,m.job,m.tips,progress=>send({progress}),m.grade)})
    }else if(op==='generate'){
      send({result:generate(m.raw,m.job,progress=>send({progress}),m.action,m.markers,m.sites,m.markerLayer,m.markerOwners)})
    }else if(op==='prepare'){
      const covered=m.job&&coverage(m.job,m.errors),solved=solvedCoverage(m.solved||[])
      const skip=m.solved?.length?(...args)=>solved(...args)||covered?.(...args):covered
      const layout=grid(m.arrays,m.layer,.085,m.pose)
      const resin=m.job?.mode==='Resin'
      prepared={job:m.job,errors:m.errors,raw:m.arrays[0],layout}
      slices=engine(m.arrays,layout,skip,m.limit,resin)
      send({result:layout})
    }else if(op==='scan'){
      const {layout,job,raw,errors}=prepared
      const {measure,stats}=layerMetrics(layout)
      const result=slices.scan(progress=>send({progress}),null,null,measure)
      stats.warnings=result.warnings
      stats.truncated=result.total>result.items.length
      result.stats=stats
      if(job)result.contacts=contactMetrics(job,job.mode==='Resin'?index(raw):null,errors,undefined,stats)
      send({result})
    }else if(m.hollow?.measured){
      const {mask,warnings}=slices.section(m.i),roles=mask.slice()
      send({result:{roles,warnings}},[roles.buffer])
    }else{
      const result=m.hollow?hollowLayer(slices.section,prepared.layout,m.i,m.hollow):slices.preview(m.i)
      if(m.pullScenario&&!m.hollow)pressureCut(prepared.layout,result,m.pullScenario)
      const transfer=[result.pixels.buffer,result.roles.buffer]
      if(m.lineWidth&&!m.hollow&&!m.pullScenario){
       result.loops=loopField(prepared.layout,result.roles,m.lineWidth)
       transfer.push(result.loops.buffer)
      }
      send({result},transfer)
    }
  }catch(e){send({error:e.message})}
}
