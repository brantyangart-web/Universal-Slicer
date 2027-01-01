import assert from 'node:assert/strict'
import {sample} from './taper-trials.mjs'
import {forestMesh,needsRebuild} from './fdm-mesh.mjs'
import {initPlate} from './plate.mjs'
import {index,project,openProject} from './geometry.mjs'
import {clearRows} from './fdm-clearance.mjs'
import {grow} from './fdm-plan.mjs'

const part=(j,kind)=>j.forest.parts.find(p=>p.kind===kind)
const base=j=>part(j,'stem').rows[1][3]
for(const layer of [.08,.1,.16,.2]){
 for(const [height,tilt,offset] of [[10,35,0],[40,35,0],[40,35,10],[40,55,10]]){
  const {job:off}=sample(height,tilt,offset,false,layer)
  const {job:on,raw}=sample(height,tilt,offset,true,layer)
  assert.deepEqual(on.forest.tips,off.forest.tips)
  assert.deepEqual(part(on,'tip'),part(off,'tip'))
  if(height===10)assert.deepEqual(forestMesh(on.forest),forestMesh(off.forest))
  else assert(base(on)>base(off))
  if(offset){
   const [low,high]=part(on,'branch').rows
   assert(low[3]>high[3]&&high[3]>1.2)
   assert(low[3]<=part(on,'stem').rows.at(-1)[3]+1e-6)
   assert(base(on)>low[3])
  }
  const stored=initPlate(openProject(project(on)))
  assert(!needsRebuild(stored))
  assert.deepEqual(forestMesh(stored.forest),forestMesh(on.forest))
  stored.treeOptions.reinforce=false
  assert(needsRebuild(stored))
  const reset=grow(raw,stored,{action:'rebuild'})
  assert.deepEqual(forestMesh(reset),forestMesh(off.forest))
 }
 const {job,raw}=sample(40,35,0,true,layer,true)
 assert(base(job)>1.2&&base(job)<base(sample(40,35,0,true,layer).job))
 assert(clearRows(index(raw),part(job,'stem').rows,job.treeOptions.side))
}
console.log('Short and tall trunks, angled elbows, restricted clearance, unchanged tips, persistence and opt-out passed')
