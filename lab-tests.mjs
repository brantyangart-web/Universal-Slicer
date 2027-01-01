import assert from 'node:assert/strict'
import {starts} from './fdm-paths.mjs'
import {improves} from './fdm-feedback.mjs'
import {BoxGeometry} from 'three'
import {newJob,triangles,index,join,postShapes,relation,audit,openProject,project,supports} from './geometry.mjs'
import {initPlate,assembled} from './plate.mjs'
import {workingJob,ownPosts} from './models.mjs'
import {treeDefaults,treeSettings,shiftForest,forestMesh} from './fdm-mesh.mjs'
import {grow} from './fdm-plan.mjs'
import {addWalls,wallHeight} from './fdm-walls.mjs'
import {rescue} from './fdm-rescue.mjs'
import {retained,routeAuto} from './fdm-auto.mjs'
import {comparePoses,betterPose} from './fdm-pose.mjs'
assert(betterPose({info:{flags:0,left:9},score:100},{info:{flags:0,left:10},score:1}))
assert(!betterPose({info:{flags:1,left:0},score:1},{info:{flags:0,left:11},score:10}))
const commands='; use_relative_e_distances = 1\n; CHANGE_LAYER\n; Z_HEIGHT: 0.2\nG1 X100 Y100\nG1 X101 E.2\nG1 E-.8\n; CHANGE_LAYER\n; Z_HEIGHT: 0.3\nG1 E.8\nG1 X102 E.1\nG1 X105\nG1 X106 E.3\n'
const paths=starts(commands)
assert.equal(paths.retractions,1)
assert.equal(paths.spots.length,1)
assert(Math.abs(paths.spots[0][1]-5.5)<.05)
assert.throws(()=>starts(commands+'G2 X100 I5 E.3'))
assert.throws(()=>starts(commands.replace('= 1','= 0')))
assert(improves(paths,{...paths,area:0,spots:[]}))
assert(!improves(paths,{...paths,area:0,spots:[],warning:true}))
assert(!improves(paths,{...paths,area:2,spots:[]}))
const box=(x,y,z,w,d,h)=>triangles(new BoxGeometry(w,d,h).translate(x,y,z))
function make(raw,layer){
 const j=initPlate(newJob('lab.stl',raw,index(raw).boundingBox.min.z))
 j.mode='FDM';j.settings.FDM.layer=layer;j.treeOptions={...treeDefaults}
 return j
}
for(const layer of [.08,.1]){
 const raw=join([box(0,0,4,12,12,2),box(0,0,7,12,12,2)])
 const g=index(raw),tip=[0,0,6]
 for(const gap of [0,1,-3]){
  const j=make(raw,layer);j.settings.FDM.gap=gap
  const m={contacts:[tip,null,tip]}
  assert.equal(rescue(j,g,m).placed,1)
  assert.equal(rescue(j,g,m).placed,0)
  assert.equal(audit(j,g).size,0)
  const p=j.posts[0],rows=postShapes(j,p,relation(j))[0].rows
  assert(p.rib&&p.stick&&p.bridge&&!p.manual)
  assert(rows.every(row=>row[3]>=.4))
  assert(Math.abs(rows.at(-1)[2]-(6-gap*layer))<1e-6)
  assert.equal(rows[0][2],5)
  const obstruction=index(join([raw,box(0,0,5.4,2,2,.08)]))
  assert.match(audit(j,obstruction).get(p.id),/intersects/)
  assert.deepEqual(supports(initPlate(openProject(project(j)))),supports(j))
  assert(!retained(j.posts).length)
  p.manual=true
  assert.equal(retained(j.posts).length,1)
  p.manual=false
  assert.equal(retained([...j.posts,{id:9,manual:true,rootLink:{id:p.id}}]).length,2)
  assert.equal(ownPosts({active:3},[p])[0].anchorOwner,3)
 }
 const only=make(raw,layer);only.treeOptions.plateOnly=true
 assert.equal(rescue(only,g,{contacts:[tip]}).placed,0)
 const flat=box(0,0,10.5,10,10,1)
 const board=make(flat,layer),scene=index(flat)
 const points=[[-2,0,10],[2,0,10]]
 board.treeOptions.plateOnly=true
 board.treeOptions.walls=true
 board.forest=grow(flat,board,{action:'paint',contacts:points})
 assert(!board.forest.parts.some(p=>p.kind==='web'))
 assert.equal(board.forest.roots,2)
 board.treeOptions.plateOnly=false
 const s=treeSettings(board)
 const left=[-2,0,8],right=[2,0,8]
 assert(wallHeight(scene,left,right,s,.82)>7)
 const barrier=index(join([flat,box(0,0,4,1,1,1)]))
 assert(wallHeight(barrier,left,right,s,.82)<3.5)
 const a=supports(board)
 const parts=structuredClone(board.forest.parts)
 const channels=addWalls(scene,parts,s,'slimchain_1.8_5')
 assert.equal(channels.length,1)
 board.forest={...board.forest,parts}
 assert(supports(board).length>a.length)
 assert.deepEqual(supports(initPlate(openProject(project(board)))),supports(board))
 const rz=shiftForest(board.forest,1,2,3,.25)
 assert.equal(rz.parts.at(-1).rows[0][2],channels[0].rows[0][2]+3)
 assert(forestMesh(rz).every(Number.isFinite))
 const r=make(flat,layer)
 r.treeOptions.walls=true
 const plan=routeAuto(workingJob(r),flat,()=>{},true)
 assert.equal(plan.info.flags,0)
 const pose=comparePoses(flat,workingJob(r),10,0,()=>{},1)
 assert.equal(pose.info.flags,0)
 assert(!r.forest)
}
console.log('FDM regression tests passed for both detail layers, signed contact gaps, protected edits, walls, obstacles, projects and placement')

