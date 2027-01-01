import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,triangles,index,project,openProject,supports} from './geometry.mjs'
import {initPlate} from './plate.mjs'
import {switchProcess} from './processes.mjs'
import {grow} from './fdm-plan.mjs'
import {applyDetailDefaults,treeSettings,needsRebuild,withContactGap} from './fdm-mesh.mjs'
import {chooseType,fitTypes,presets,editType,appliedType} from './fdm-types.mjs'
import {printerChoice,readDefaults,withDefaults} from './printer-defaults.mjs'
const raw=triangles(new BoxGeometry(18,12,1).translate(0,0,12.5)),g=index(raw)
const flat=()=>initPlate(newJob('Test',raw,12))
const legacy=flat()
legacy.settings.FDM.gap=0
legacy.settings.FDM.contactPresets={Heavy:{tip:.8,gap:-1}}
const old=initPlate(openProject(project(legacy))).settings.FDM
assert.equal(old.gap,0)
assert.equal(presets(old).Heavy.gap,-1)
for(const layer of [.08,.1]){
 const j=flat()
 switchProcess(j,'FDM');applyDetailDefaults(j)
 assert.equal(appliedType(j.settings.FDM),'Medium')
 assert.equal(j.settings.FDM.gap,1)
 j.settings.FDM.layer=layer
 const paint={action:'paint',contacts:[[-4,0,12],[0,0,12],[4,0,12]]}
 const caps=f=>f.parts.filter(p=>p.kind==='tip'||p.kind==='stick').map(p=>p.rows.at(-1))
 for(const [name,tip,gap] of [['Light',.3,1],['Medium',.6,1],['Heavy',.8,0],['Medium',.6,1]]){
  j.settings.FDM=chooseType(j.settings.FDM,name)
  const f=grow(raw,j,paint)
  assert.equal(f.tips.length,3)
  assert(caps(f).every(r=>r[3]===tip&&Math.abs(12-gap*layer-r[2])<1e-5))
  if(name==='Light')assert(caps(f).every(r=>!r[4]&&!r[5]))
  j.forest=f
  assert(!needsRebuild(j))
  assert(supports(j).every(Number.isFinite))
  j.forest=null
 }
 const base=j.forest=grow(raw,j,paint)
 const custom=new Map([[0,{name:'Light',tip:.27,gap:1}],[2,{name:'Heavy',tip:.85,gap:-1}]])
 j.forest=fitTypes(base,g,treeSettings(j),custom)
 assert.deepEqual(caps(j.forest)[1],caps(base)[1])
 const check=f=>{
  for(const t of f.tips){
   const x=t.p[0]
   assert.equal(t.override?.name,x<0?'Light':x>0?'Heavy':undefined)
   assert(Math.abs(t.top-(12-(x>0?-1:1)*layer))<1e-5)
  }
 }
 check(j.forest)
 j.forest=grow(raw,j,{action:'rebuild'})
 check(j.forest)
 const back=initPlate(openProject(project(j)))
 check(back.forest)
 assert.deepEqual(supports(j),supports(back))
 const shifted=withContactGap(j.forest,g,2,layer)
 for(const t of shifted.tips.filter(t=>t.override))assert.equal(t.top,12-t.override.gap*layer)
 j.settings.FDM=chooseType(j.settings.FDM,'Light')
 const live=j.settings.FDM,original=supports(j)
 editType(live,'Light','tip',.24);editType(live,'Light','gap',2)
 assert.equal(appliedType(live),null)
 assert.equal(live.tip,.3);assert.equal(live.gap,1)
 assert.deepEqual(supports(j),original)
 assert.equal(chooseType(live,'Light').gap,2)
 assert.deepEqual(presets(initPlate(openProject(project(j))).settings.FDM).Light,{tip:.24,gap:2})
 j.settings.FDM=chooseType(j.settings.FDM,'Medium')
 assert.deepEqual(presets(j.settings.FDM).Light,{tip:.24,gap:2})
 const settings=readDefaults({mode:'FDM',FDM:printerChoice(j,true)})
 assert.deepEqual(presets(withDefaults(flat(),settings).settings.FDM).Light,{tip:.24,gap:2})
}
console.log('Light, Medium, Heavy, mixed contacts, rerouting, printed geometry, custom types and defaults passed')

import {placementContact,chooseGrade,placementGrade} from './placement-tools.mjs'
import {proposedStick} from './stick.mjs'
import {postShapes,relation,join} from './geometry.mjs'
{
 const job=flat()
 chooseGrade(job,'add','Light')
 switchProcess(job,'FDM')
 assert.equal(placementGrade(job,'add'),'Auto')
 const s=job.settings.FDM
 editType(s,'Heavy','tip',.87)
 editType(s,'Heavy','gap',0)
 chooseGrade(job,'add','Heavy')
 const first=placementContact(job,'add')
 job.forest=grow(raw,job,{action:'add',point:[-4,0,12],preset:first})
 editType(s,'Heavy','tip',.91)
 chooseGrade(job,'surface','Light')
 job.forest=grow(raw,job,{action:'paint',contacts:[[0,0,12],[4,0,12]],preset:placementContact(job,'surface')})
 const saved=initPlate(openProject(project(job)))
 saved.forest=grow(raw,saved,{action:'rebuild'})
 assert.equal(saved.forest.tips.length,3)
 for(const t of saved.forest.tips){
  if(t.p[0]<0)assert.deepEqual(t.override,{name:'Heavy',tip:.87,gap:0})
  else assert.equal(t.override.name,'Light')
 }
 assert.equal(placementContact(saved,'add').tip,.91)
 assert.equal(placementGrade(saved,'surface'),'Light')
 assert.equal(placementGrade(saved,'plate'),'Auto')
 switchProcess(saved,'Resin')
 assert.equal(placementGrade(saved,'add'),'Light')
}
for(const bridge of [true,false])for(const gap of [0,2,-1]){
 const scene=join([raw,triangles(new BoxGeometry(18,12,1).translate(0,0,2.5))])
 const job=initPlate(newJob('Connector',scene,2))
 switchProcess(job,'FDM')
 const fdmPreset={name:'Heavy',tip:.82,gap}
 const {post,error}=proposedStick(job,index(scene),[[0,0,3],[0,0,12]],0,[],bridge,false,null,{fdmPreset})
 assert(!error,error)
 job.posts.push(post);job.next++
 const saved=initPlate(openProject(project(job)))
 const end=postShapes(saved,saved.posts[0],relation(saved))[0].rows.at(-1)
 assert.equal(end[3],.82)
 assert(Math.abs(end[2]-(12-gap*job.settings.FDM.layer))<1e-6)
}
console.log('Placement types, preset snapshots, independent process choices, painted tips, bridge and stick gaps passed')
