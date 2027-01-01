import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {initPlate,addModels,activate,source} from './plate.mjs'
import {newJob,triangles,world,project,openProject} from './geometry.mjs'
import {switchProcess,exportPlate} from './processes.mjs'
import {workingJob,configFor} from './models.mjs'
import {grow} from './fdm-plan.mjs'
import {needsRebuild} from './fdm-mesh.mjs'
import {transferNumber,transferable} from './transfer-setting.mjs'

const raw=triangles(new BoxGeometry(16,8,1))
const job=initPlate(newJob('First',raw,12))
addModels(job,[{name:'Middle',raw},{name:'Last',raw}])
for(const i of [0,2]){
 activate(job,i)
 switchProcess(job,'FDM')
 job.settings.FDM.layer=i===0?.08:.1
 job.forest=grow(world(source(job,job.parts[i]),job.pose),workingJob(job),{action:'auto'})
 assert(job.forest.tips.length)
 if(i===2)switchProcess(job,'Resin')
}
activate(job,1)
const copy=(id,value,mode='FDM',ids=[0,2])=>transferNumber(job,ids,{mode,id,value})
const sourceBefore=structuredClone(job.settings)
const original=exportPlate(job,'FDM')
const initial=original.parts.map((_,i)=>configFor(original,i).forest.tips.map(t=>t.seat??t.top+configFor(original,i).settings.FDM.layer))
assert.deepEqual(copy('gap',-2),{changed:2,rebuild:0,created:0})
assert.equal(job.active,1)
assert.equal(job.mode,'Resin')
assert.equal(configFor(job,2).mode,'Resin')
assert.deepEqual(job.settings,sourceBefore)
function verify(gaps){
 const plate=exportPlate(initPlate(openProject(project(job))),'FDM')
 for(const [i,gap] of gaps.entries()){
  const c=configFor(plate,i)
  assert.equal(c.settings.FDM.gap,gap)
  assert(!needsRebuild(c))
  c.forest.tips.forEach((t,k)=>assert(Math.abs(t.top-initial[i][k]+gap*c.settings.FDM.layer)<1e-5))
 }
}
verify([-2,-2])
copy('tipPadding',.24)
verify([-3,-2])
copy('gap',0)
verify([0,0])
assert.equal(copy('treeLimit',7.8).rebuild,2)
assert.equal(configFor(job,0).treeOptions.limit,8)
assert.equal(job.parts[2].other.config.treeOptions.limit,8)
copy('nozzle',.6)
assert.equal(configFor(job,0).settings.FDM.stem,.6*3)
copy('tip',.2)
assert.equal(configFor(job,0).settings.FDM.tip,.2)
copy('spacing',4.5,'Resin')
copy('brushDiameter',8,'Resin')
copy('speckPitch',50,'Resin')
copy('tracerimSpacing',2.55,'Resin')
copy('supportLift',6,'Resin')
assert.equal(copy('gap',-1,'FDM',[1]).created,1)
const restored=initPlate(openProject(project(job)))
const resin=exportPlate(restored,'Resin')
for(const i of [0,2]){
 assert.equal(configFor(resin,i).settings.Resin.spacing,4.5)
 assert.equal(configFor(resin,i).islandFilter.microns,50)
 assert.equal(restored.parts[i].brushSettings.Resin.diameter,8)
 assert.equal(restored.parts[i].traceSettings.Resin.rimSpacing,2.55)
 assert.equal(resin.parts[i].pose[14],6.5)
}
assert.equal(restored.settings.FDM.gap,-1)
assert.equal(restored.mode,'Resin')
for(const id of ['diam','treeX','posx','mesh_wall','plate0'])assert(!transferable(job,id))
console.log('Signed gaps, fitted tree contacts, mixed layer heights, padding, tree options, brush, lift, saved layouts and independent processes passed')
