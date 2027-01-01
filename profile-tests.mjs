import assert from 'node:assert/strict'
import {BoxGeometry,Matrix4,Vector3} from 'three'
import {project,openProject,newJob,triangles,makePost,relation,vec,index,supports,syncAutoRaft} from './geometry.mjs'
import {initPlate,assembled,moveModel,activate,addModels,removePart,replacePart,shiftLayout,originalFrame} from './plate.mjs'
import {switchPlateProcess,switchProcess,exportPlate,countLayouts} from './processes.mjs'
import {forestMesh,treeSettings,needsRebuild,validateForest} from './fdm-mesh.mjs'
import {grow} from './fdm-plan.mjs'
import {stlFiles} from './export-stl.mjs'
import {workingJob} from './models.mjs'
import {search} from './orientation.mjs'
import {checkReview} from './markers.mjs'

const raw=triangles(new BoxGeometry(16,8,1))
const j=initPlate(newJob('test.stl',raw,12))
j.printer='Elegoo Saturn 4 Ultra 16K'
j.posts.push({...makePost(j,[1,1,12]),owner:0})
j.parts[0].solved=[[0,0,-.5]]
j.review={poses:[j.pose.slice()],mode:'Resin',layer:.05,pitch:.085,regions:[]}
syncAutoRaft(j,index(assembled(j)),relation(j))
const before=supports(j),origin=j.pose.slice()
switchProcess(j,'FDM')
assert(!j.raft&&!j.forest&&!j.posts.length&&!j.review&&!j.parts[0].solved)
j.printer='Bambu Lab A1 mini'
assert.deepEqual(j.pose,origin)
for(const layer of [.08,.10]){
 j.settings.FDM.layer=layer
 const forest=grow(assembled(j),workingJob(j),{action:'auto'})
 validateForest(forest)
 assert.throws(()=>validateForest({...forest,ties:'3'}),/Invalid FDM/)
 assert.throws(()=>validateForest({...forest,tips:[{...forest.tips[0],exit:'unknown'}]}),/Invalid FDM/)
 assert.equal(forest.bases,1)
 assert(forest.roots<forest.tips.length)
 for(const tip of forest.tips)assert.equal(tip.top,12-layer)
 for(const p of forest.parts.filter(p=>p.kind==='tip')){
  const [,,,w,l,d]=p.rows.at(-1)
  assert.equal(w,.4)
  assert(Math.abs(w+Math.max(l,d)-.9)<1e-6)
 }
 assert(forestMesh(forest).every(Number.isFinite))
 j.forest=forest
 assert(!needsRebuild(j))
 const s=treeSettings(j)
 for(const p of forest.parts.filter(p=>p.kind==='branch')){
  for(let i=1;i<p.rows.length;i++){
   const a=p.rows[i-1],b=p.rows[i]
   assert(Math.hypot(b[0]-a[0],b[1]-a[1])<=(b[2]-a[2])*Math.tan(s.angle*Math.PI/180)+1e-6)
  }
 }
 const shifted=grow(assembled(j),workingJob(j),{action:'move',id:0,point:[-7,-3,12]})
 assert(shifted.tips.find(t=>t.p[0]===-7&&t.pin))
 assert.throws(()=>grow(assembled(j),workingJob(j),{action:'move',id:0,point:[1,1,30]}))
 const shorter=grow(assembled(j),workingJob(j),{action:'delete',id:0})
 assert.equal(shorter.tips.length,forest.tips.length-1)
}
const old=j.forest
const shift=new Matrix4().makeRotationZ(.56).setPosition(8,-10,2)
moveModel(j,shift.clone().multiply(new Matrix4().fromArray(j.pose)).toArray())
for(const [i,t] of j.forest.tips.entries())assert(vec(t.p).distanceTo(vec(old.tips[i].p).applyMatrix4(shift))<1e-6)
for(const p of j.forest.parts.filter(p=>p.kind==='stem'))assert.equal(p.rows[0][2],0)
assert.equal(originalFrame(j).length,2)
const fdm=supports(j),pose=j.pose.slice()
switchProcess(j,'Resin')
assert.deepEqual(j.pose,origin)
assert.deepEqual(supports(j),before)
assert.equal(j.review.mode,'Resin')
assert.equal(j.printer,'Elegoo Saturn 4 Ultra 16K')
const copy=initPlate(openProject(project(j)))
checkReview(copy)
assert.deepEqual(supports(exportPlate(copy,'FDM')),fdm)
assert.equal(exportPlate(copy,'FDM').printer,'Bambu Lab A1 mini')
assert.deepEqual(supports(exportPlate(copy,'Resin')),before)
assert.equal(copy.mode,'Resin')
switchProcess(copy,'FDM')
assert.deepEqual(copy.pose,pose)
assert.deepEqual(supports(copy),fdm)
addModels(copy,[{name:'test.stl',raw}])
assert(!copy.forest)
assert.equal(countLayouts(copy,'Resin'),1)
assert.equal(countLayouts(copy,'FDM'),2)
const secondOnly=new Set([1])
assert.equal(countLayouts(copy,'Resin',secondOnly),0)
assert.throws(()=>exportPlate(copy,'Resin',secondOnly),/No models/)
assert.equal(supports(exportPlate(copy,'FDM',secondOnly)).length,0)
assert.deepEqual(supports(exportPlate(copy,'FDM',new Set([0]))),supports(exportPlate(copy,'FDM')))
switchProcess(copy,'Resin')
assert.equal(countLayouts(copy,'Resin'),2)
assert.equal(copy.printer,'Elegoo Saturn 4 Ultra 16K')
copy.posts.push({...makePost(copy,[copy.pose[12],0,4]),owner:1})
shiftLayout(copy,[[2,-1],[3,0]])
assert.equal(copy.active,1)
const plate=exportPlate(copy,'FDM'),resin=exportPlate(copy,'Resin')
assert.equal(stlFiles(plate,assembled(plate),{separate:true,split:true}).files.length,3)
assert.equal(stlFiles(resin,assembled(resin),{separate:true,split:true}).files.length,4)
const beforeSelection=project(copy)
for(const full of [resin,plate]){
 const one=exportPlate(copy,full.mode,secondOnly)
 assert.equal(one.parts.length,1)
 assert.equal(one.parts[0].sourceIndex,1)
 assert.equal(one.active,0)
 assert(one.posts.every(p=>p.owner===0))
 const whole=stlFiles(full,assembled(full),{separate:true,split:true})
 const pick=stlFiles(one,assembled(one),{separate:true,split:true})
 assert.deepEqual(pick.groups,[whole.groups[1]])
 assert.deepEqual(pick.files,whole.files.slice(whole.groups[0].pair?2:1))
 assert.deepEqual(stlFiles(one,assembled(one)).files[0],stlFiles(full,assembled(full),{separate:true}).files[1])
}
assert.deepEqual(project(copy),beforeSelection)
activate(copy,0)
replacePart(copy,'revised.stl',raw.slice())
assert(needsRebuild(exportPlate(copy,'FDM')))
removePart(copy)
assert(copy.parts.length===1)
const again=initPlate(openProject(project(copy)))
assert(again.posts.every(p=>p.owner===0))
assert(again.parts[0].other.posts.every(p=>p.owner===0))
const orientation=search(raw,'FDM',4,60)
assert(orientation.best.area<=orientation.original.area)
assert(orientation.best.up[2]>=.5-1e-6)
console.log('FDM trees at 0.08 and 0.10 mm, manual edits, bed motion, dual-profile roundtrip, scoped export and replacement passed')


const mixed=initPlate(newJob('Red',raw,4))
addModels(mixed,[{name:'Green',raw},{name:'Blue',raw}])
const poses=mixed.parts.map(p=>p.pose.slice())
activate(mixed,1)
switchProcess(mixed,'FDM')
mixed.pose[12]+=3
mixed.settings.FDM.gap=-2
mixed.printer='Bambu Lab A1 mini'
activate(mixed,2)
switchPlateProcess(mixed,'Resin')
assert.deepEqual(mixed.parts.map(p=>p.pose),poses)
assert.equal(mixed.active,2)
switchPlateProcess(mixed,'FDM')
assert.equal(mixed.printer,'Bambu Lab A1 mini')
assert.equal(mixed.parts[1].pose[12],poses[1][12]+3)
assert.equal(mixed.parts[1].config.settings.FDM.gap,-2)
addModels(mixed,[{name:'Gold',raw}])
assert.equal(mixed.mode,'FDM')
const reopened=initPlate(openProject(project(mixed)))
switchPlateProcess(reopened,'Resin')
assert.deepEqual(reopened.parts.slice(0,3).map(p=>p.pose),poses)
assert.equal(reopened.active,3)
console.log('Mixed plate, saved poses, printer, model settings, append and global process changes passed')
