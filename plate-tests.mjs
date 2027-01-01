import {generate} from './planner.mjs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {example,rover} from './demo.mjs'
import {assembled,initPlate,activate,assignOwners,addModels,moveModel,replacePart,removePart,originalFrame} from './plate.mjs'
import {world,index,project,openProject,makePost,supports,audit,stl,readMesh,arr,vec} from './geometry.mjs'
let j=initPlate(example())
const first=j.parts[0].name
addModels(j,[{name:'copy.stl',raw:j.raw}])
j.posts.push(makePost(j,[j.pose[12]+2,-7,j.pose[14]]))
assignOwners(j,index(assembled(j)))
assert.equal(j.posts.at(-1).owner,1)
assert(j.posts.slice(0,-1).every(p=>p.owner===0))
activate(j,0)
const other=structuredClone(j.posts.at(-1))
const old=j.posts.map(p=>p.tip)
const delta=new T.Matrix4().makeRotationFromEuler(new T.Euler(.14,-.08,.5)).setPosition(-10,5,4)
moveModel(j,delta.clone().multiply(new T.Matrix4().fromArray(j.pose)).toArray())
for(const [i,p] of j.posts.slice(0,-1).entries()){
 assert(vec(p.tip).distanceTo(vec(old[i]).applyMatrix4(delta))<1e-6)
 assert.equal(p.root[2],0)
}
assert.deepEqual(j.posts.at(-1),other)
assert.equal([...audit(j,index(assembled(j))).values()].filter(x=>x==='Contact off surface').length,0)
const saved=supports(j),pose=j.pose,posts=structuredClone(j.posts)
j=initPlate(openProject(project(j)))
assert.deepEqual(j.posts,posts)
const revision=rover(true)
replacePart(j,'revision.stl',revision)
assert.deepEqual(j.pose,pose)
assert.deepEqual(j.posts,posts)
assert.deepEqual(supports(j),saved)
assert.equal(j.parts[0].original.name,first)
assert.equal([...audit(j,index(assembled(j))).values()].filter(x=>x==='Contact off surface').length,6)
const layout=structuredClone(j)
const refresh=generate(assembled(layout),layout,undefined,'repair')
console.log('repair',refresh.removed,refresh.kept,refresh.replaced,refresh.count)
assert.equal(refresh.removed,6)
assert.equal(refresh.kept,15)
assert.equal(refresh.replaced,6)
for(const p of refresh.posts.slice(0,15))assert.deepEqual(p,j.posts.find(q=>q.id===p.id))
assert.equal([...audit({...j,posts:refresh.posts},index(assembled(j))).values()].filter(x=>x==='Contact off surface').length,0)
const [back,backPosts]=originalFrame(j)
assert.deepEqual(readMesh(stl(back),'model.stl'),revision)
const round=world(backPosts,pose),expected=supports({...j,parts:undefined,posts:j.posts.slice(0,-1)})
assert(round.every((n,i)=>Math.abs(n-expected[i])<.0001))
removePart(j)
assert.equal(j.posts.length,1);assert.equal(j.posts[0].owner,0)
j.settings.Resin.layer=1241
assert.equal(openProject(project(j)).settings.Resin.layer,.05)
console.log('Plate placement, replacement, persistence, original frame export and layer recovery passed')

const {newJob,triangles,raftFit,syncAutoRaft,rafts,dims,relation}=await import('./geometry.mjs')
const {targets,configFor,setLayer}=await import('./models.mjs')
const block=triangles(new T.BoxGeometry(9,7,2))
{
 const plate=initPlate(newJob('automatic',block))
 const g=index(assembled(plate))
 assert(plate.autoRaft)
 assert.equal(syncAutoRaft(plate,g),false)
 assert.equal(plate.raft,null)
 const bridge=makePost(plate,[2,0,5],[2,0,3])
 plate.posts.push(bridge)
 assert.equal(syncAutoRaft(plate,g),false)
 const root=makePost(plate,[0,0,5])
 plate.posts.push(root)
 assert(syncAutoRaft(plate,g))
 assert.deepEqual(plate.raft,raftFit(plate))
 assert(!syncAutoRaft(plate,g))
 const first=structuredClone(plate.raft)
 root.root[0]+=4
 assert(syncAutoRaft(plate,g))
 assert.deepEqual(plate.raft.outline,first.outline.map(([x,y])=>[x+4,y]))
 const moved=structuredClone(plate.raft)
 root.ResinDiameter=3
 assert(syncAutoRaft(plate,g))
 assert(plate.raft.outline[0][0]<moved.outline[0][0])
 plate.mode='FDM'
 assert(syncAutoRaft(plate,g))
 assert.deepEqual(plate.raft,raftFit(plate))
 plate.posts.pop()
 assert(syncAutoRaft(plate,g))
 assert.equal(plate.raft,null)
 plate.posts.push(root)
 plate.autoRaft=false
 assert(!syncAutoRaft(plate,g))
 const restored=initPlate(openProject(project(plate)))
 assert(!restored.autoRaft&&!restored.raft)
 addModels(restored,[{name:'second',raw:block}])
 assert(restored.autoRaft&&!restored.raft)
 assert.equal(configFor(restored,0).autoRaft,false)
 plate.autoRaft=true
 const low=index(triangles(new T.BoxGeometry(9,7,2).translate(0,0,1)))
 assert(!syncAutoRaft(plate,low))
 assert.equal(plate.raft,null)
 assert(syncAutoRaft(plate,g))
 assert(syncAutoRaft(plate,low))
 assert.equal(plate.raft,null)
 const manual=newJob('manual',block)
 delete manual.autoRaft
 manual.raft=raftFit(manual)
 const old=initPlate(openProject(project(manual)))
 assert(!old.autoRaft)
 assert(!syncAutoRaft(old,g))
 assert.deepEqual(old.raft,manual.raft)
}
console.log('Automatic raft creation, foot movement, sizing, removal, clearance and per-model opt-out passed')
let pair=initPlate(newJob('left',block))
// This fixture tests exact widths with adaptive sizing disabled.
pair.settings.Resin.smart=0
pair.settings.Resin.stem=.8
pair.settings.Resin.spacing=2
pair.raft=raftFit(pair)
const left=structuredClone(pair.raft)
addModels(pair,[{name:'right',raw:block}])
assert.deepEqual(targets(pair),[1])
assert.equal(pair.raft,null)
pair.settings.Resin.smart=0
pair.settings.Resin.stem=1.75
pair.settings.Resin.spacing=5
pair.settings.Resin.lip=.9
pair.raftShapes={Resin:'ROUND'}
pair.trees=false
pair.raft=raftFit(pair)
const right=structuredClone(pair.raft)
assert(left.outline.every(([x])=>x<6))
assert(right.outline.every(([x])=>x>6))
setLayer(pair,.075)
const run=()=>{
 const run=generate(assembled(pair),pair)
 pair.posts=run.posts;pair.next=run.next
 assert.equal(audit(pair,index(assembled(pair))).size,0)
}
run()
assert(pair.posts.length&&pair.posts.every(p=>p.owner===1&&!p.parent))
const untouched=structuredClone(pair.posts)
activate(pair,0)
assert.equal(pair.settings.Resin.stem,.8)
assert.equal(pair.settings.Resin.layer,.05)
assert(pair.trees)
assert.deepEqual(pair.raft,left)
assert.equal(pair.raftShapes,undefined)
run()
assert.deepEqual(pair.posts.filter(p=>p.owner===1),untouched)
assert(pair.posts.filter(p=>p.owner===0).length>untouched.length)
const links=relation(pair)
for(const p of pair.posts){
 const d=dims(pair,p,links)
 closeEnough(d.stem,p.owner===0?.8:1.75)
}
function closeEnough(a,b){assert(Math.abs(a-b)<.00001)}
const pads=rafts(pair)
assert.equal(pads.length,2)
closeEnough(new T.Box3().setFromArray(pads[0]).max.z,2)
closeEnough(new T.Box3().setFromArray(pads[1]).max.z,1.9)
const entire=supports(pair)
pair.parts.forEach(p=>p.checked=true)
pair=initPlate(openProject(project(pair)))
activate(pair,1)
assert.deepEqual(supports(pair),entire)
assert.deepEqual(pair.raft,right)
assert.equal(pair.raftShapes.Resin,'ROUND')
assert.deepEqual(targets(pair),[1])
assert.equal(pair.settings.Resin.layer,.075)
run()
assert(pair.posts.some(p=>p.owner===1)&&pair.posts.some(p=>p.owner===0))
assert.equal(new Set(pair.posts.map(p=>p.id)).size,pair.posts.length)
assert(pair.posts.every(p=>!p.parent||pair.posts.find(q=>q.id===p.parent).owner===p.owner))
assert.deepEqual(configFor(pair,0).raft,left)
removePart(pair)
assert.deepEqual(pair.raft,left)
assert.equal(rafts(pair).length,1)
assert.equal(pair.settings.Resin.stem,.8)
console.log('Per-model settings, separate rafts, selective automation and preservation passed')

const oldPlate=initPlate(newJob('legacy',block))
addModels(oldPlate,[{name:'second',raw:block}])
oldPlate.raft={center:[0,0],extent:[30,12]}
delete oldPlate.perModel
for(const part of oldPlate.parts)delete part.config
const migrated=initPlate(openProject(project(oldPlate)))
assert.equal(rafts(migrated).length,2)
assert(configFor(migrated,0).raft.outline.every(([x])=>x<6))
assert(configFor(migrated,1).raft.outline.every(([x])=>x>6))
console.log('Old shared raft converted to two independent footprints')

const {liftDelta,supportLiftDelta,raiseModel}=await import('./plate.mjs')
{
 const raw=triangles(new T.BoxGeometry(8,4,6).translate(20,-8,-37))
 const task=initPlate(newJob('elevation',raw))
 const bottom=()=>new T.Box3().setFromArray(world(task.raw.subarray(task.parts[task.active].offset,task.parts[task.active].offset+raw.length),task.pose)).min.z
 assert.equal(bottom(),4)
 task.supportLift=6.5
 raiseModel(task,supportLiftDelta(task,bottom(),true))
 assert.equal(bottom(),6.5)
 addModels(task,[{name:'second',raw}])
 assert.equal(bottom(),6.5)
 const first=structuredClone(task.parts[0])
 task.supportLift=4
 assert.equal(supportLiftDelta(task,bottom()),0)
 const rotated=new T.Matrix4().makeRotationX(.58).setPosition(0,0,0)
 moveModel(task,rotated.toArray())
 assert(bottom()<0)
 raiseModel(task,supportLiftDelta(task,bottom()))
 assert(Math.abs(bottom()-4)<1e-5)
 assert.equal(supportLiftDelta(task,bottom()),0)
 assert.deepEqual(task.parts[0],first)
 const foot=makePost(task,[10,4,6]);foot.owner=1
 task.posts.push(foot)
 task.supportLift=5.013
 const delta=supportLiftDelta(task,bottom())
 closeEnough(delta,1.05)
 raiseModel(task,delta)
 assert.deepEqual(task.posts[0].root,foot.root)
 closeEnough(task.posts[0].tip[2],foot.tip[2]+delta)
 const copy=initPlate(openProject(project(task)))
 assert.equal(copy.supportLift,5.013)
 activate(copy,0)
 assert.equal(copy.supportLift,6.5)
 const legacy=newJob('legacy',raw,7)
 delete legacy.supportLift
 const old=openProject(project(legacy))
 assert.equal(old.supportLift,4)
 assert.deepEqual(old.pose,legacy.pose)
}
console.log('4 mm lift, custom heights, rotation, layer rounding, existing feet, model isolation and reload passed')
const {workingJob,ownPosts}=await import('./models.mjs')
const {startPoint,checkedSupports}=await import('./geometry.mjs')
const {engine,grid}=await import('./slice.mjs')
const {recordScan,visibleMarkers}=await import('./markers.mjs')
const loaded=initPlate(example())
const generated=generate(assembled(loaded),loaded)
loaded.posts=generated.posts;loaded.next=generated.next
assignOwners(loaded,index(assembled(loaded)))
function scanPart(task){
 const local=workingJob(task),part=task.parts[task.active]
 const raw=assembled(task).subarray(part.offset,part.offset+part.length)
 const g=index(raw);g.userData.part=task.active
 const errors=audit(local,g)
 const extra=checkedSupports(local,errors),arrays=extra.length?[raw,extra]:[raw]
 const scan=engine(arrays,grid(arrays,task.settings[task.mode].layer,.085,task.pose)).scan()
 recordScan(task,g,scan)
 return {errors,...visibleMarkers(task,relation(task),errors,g)}
}
const beforeScan=scanPart(loaded),beforeLinks=relation(loaded)
assert.equal(beforeScan.items.length,0)
assert(loaded.posts.some(p=>p.parent))
const dz=liftDelta(loaded,5.013)
assert.equal(dz,5)
const translation=new T.Vector3(28.033,-13.027,dz)
const moved=new T.Matrix4().makeTranslation(...translation.toArray()).multiply(new T.Matrix4().fromArray(loaded.pose))
moveModel(loaded,moved.toArray())
const afterLinks=relation(loaded)
for(const p of loaded.posts){
 const before=beforeLinks.byId.get(p.id)
 for(const k of ['tip','high',...p.bridge?['low','root']:[]]){
  assert(vec(p[k]).distanceTo(vec(before[k]).add(translation))<1e-8)
 }
 if(p.parent)assert(vec(startPoint(p,afterLinks)).distanceTo(vec(startPoint(before,beforeLinks)).add(translation))<1e-8)
 else if(!p.bridge)assert.equal(p.root[2],0)
}
const result=scanPart(loaded)
assert.equal(result.errors.size,0);assert.equal(result.items.length,0)
loaded.layerMoves=false
assert.equal(liftDelta(loaded,5.013),5.013)
const toe=triangles(new T.BoxGeometry(.04,.04,.5).translate(.0425,.0425,0))
const parts=initPlate(newJob('tiny',toe))
assert.equal(scanPart(parts).items.length,1)
const savedScan=structuredClone(parts.review)
addModels(parts,[{name:'tiny',raw:toe}])
const initial=scanPart(parts)
assert.equal(initial.items.length,1)
const otherPose=parts.pose.slice();otherPose[12]+=.0425;otherPose[13]-=.0425
moveModel(parts,otherPose)
const again=scanPart(parts)
assert.equal(again.items.length,1)
closeEnough(again.contacts[0][0]-initial.contacts[0][0],.0425)
const temp=workingJob(parts)
parts.posts=ownPosts(parts,[makePost(temp,again.contacts[0])])
assert.equal(scanPart(parts).items.length,0)
const restored=initPlate(openProject(project(parts)))
activate(restored,0)
assert.deepEqual(restored.review,savedScan)
assert.equal(scanPart(restored).items.length,1)
assert.equal(workingJob(restored).posts.length,0)
console.log('Layer steps, trunk extension, fixed joint offsets, fractional XY, active scans and saved marker ownership passed')
