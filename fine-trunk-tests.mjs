import assert from 'node:assert/strict'
import fs from 'node:fs'
import {BoxGeometry,Matrix4} from 'three'
import {newJob,triangles,join,stl,readMesh,index,project,openProject} from './geometry.mjs'
import {initPlate} from './plate.mjs'
import {switchProcess} from './processes.mjs'
import {updateProfileNumber} from './transfer-setting.mjs'
import {printerChoice,readDefaults,withDefaults} from './printer-defaults.mjs'
import {grow} from './fdm-plan.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {automaticOptions,treeSettings,needsRebuild,forestMesh} from './fdm-mesh.mjs'
import {chooseType} from './fdm-types.mjs'

const roof=z=>triangles(new BoxGeometry(14,8,1).translate(0,0,z+.5))
function setup(raw,z,layer){
 const job=initPlate(newJob('Nozzle',raw,z))
 switchProcess(job,'FDM')
 job.settings.FDM.layer=layer
 updateProfileNumber(job,'nozzle',.2)
 job.treeOptions=automaticOptions(job)
 return job
}
const stems=f=>f.parts.filter(p=>p.kind==='stem')
function check(f){
 assert(stems(f).length)
 for(const p of stems(f)){
  assert(!p.sheet)
  assert(p.rows.every(row=>row[3]>=1.2))
 }
}
const coupon=[]
for(const layer of [.08,.1])for(const [z,dx] of [[10,0],[25,0],[40,0],[40,10],[60,10]]){
 const raw=roof(z),j=setup(raw,z,layer)
 assert.equal(j.settings.FDM.stem,1.2)
 assert.equal(j.settings.FDM.tip,.3)
 const stored=readDefaults({mode:'FDM',FDM:printerChoice(j,true)})
 assert.equal(withDefaults(initPlate(newJob('reload',raw)),stored).settings.FDM.stem,1.2)
 const add={action:'add',point:[0,0,z],solo:true}
 j.forest=grow(raw,j,add)
 if(dx)j.forest=grow(raw,j,{action:'offset',id:0,offset:[dx,0]})
 const f=j.forest,stem=stems(f)[0]
 check(f)
 assert.equal(f.tips.length,1)
 assert.equal(f.tips[0].top,z-layer)
 assert.equal(f.parts.find(p=>p.kind==='tip').rows.at(-1)[3],.3)
 assert(stem.rows[1][3]>stem.rows[2][3])
 if(dx){
  const branch=f.parts.find(p=>p.kind==='branch'&&!p.role)
  assert(branch.rows.every(r=>r[3]>=1.2))
  assert(branch.rows[0][3]<=stem.rows[2][3]+1e-7)
 }
 const mesh=forestMesh(f)
 assert.deepEqual(readMesh(stl(mesh),'part.stl'),mesh)
 assert(!index(raw).boundsTree.intersectsGeometry(index(mesh),new Matrix4()))
 const saved=initPlate(openProject(project(j)))
 assert(!needsRebuild(saved))
 assert.deepEqual(forestMesh(saved.forest),mesh)
 if(layer===.1&&z<=40){
  const copy=mesh.slice()
  for(let i=0;i<copy.length;i+=3)copy[i]+=coupon.length*11-20
  coupon.push(copy)
 }
}
const raw=roof(9),job=setup(raw,9,.1)
job.settings.FDM.stem=.6
job.treeOptions.reinforce=false
job.forest=grow(raw,job,{action:'add',point:[0,0,9],solo:true})
assert.equal(stems(job.forest)[0].rows[2][3],.6)
const original=forestMesh(job.forest).slice()
job.treeOptions.reinforce=true
assert(needsRebuild(job))
assert.deepEqual(forestMesh(job.forest),original)
check(grow(raw,job,{action:'rebuild'}))
job.forest=undefined
for(const grade of ['Light','Medium','Heavy']){
 job.settings.FDM=chooseType(job.settings.FDM,grade)
 const tip=job.settings.FDM.tip
 const f=grow(raw,job,{action:'paint',contacts:[[-3,0,9],[0,0,9],[3,0,9]]})
 check(f)
 assert(f.parts.filter(p=>p.kind==='tip').every(p=>p.rows.at(-1)[3]===tip))
 assert(f.tips.every(t=>Math.abs(t.top-9+job.settings.FDM.gap*.1)<1e-5))
}
const automatic=routeAuto(setup(raw,9,.1),raw).forest
check(automatic)
assert(automatic.parts.some(p=>p.kind==='web'))
const print=stl(join(coupon))
if(process.argv.includes('--coupon'))fs.writeFileSync('FDM tests/Trunks/0.2 mm trunk test.stl',new Uint8Array(print))
console.log('0.2 mm manual, angled, painted and automatic trunks, walls, STL, grades and rebuilt projects passed')
