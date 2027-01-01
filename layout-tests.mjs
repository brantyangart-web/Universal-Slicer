import assert from 'node:assert/strict'
import * as T from 'three'
import {newJob,triangles,makePost,world,project,openProject,stl,join,stlChunks,meshGeometry} from './geometry.mjs'
import {initPlate,addModels,activate,source,removeParts,assembled} from './plate.mjs'
import {scaleParts} from './scale.mjs'
import {placementIndex} from './placement-index.mjs'
import {pickPart,indexedDisplay,inBox} from './layout-display.mjs'
import {switchProcess} from './processes.mjs'
import {workingJob} from './models.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {strategies} from './fdm-stability.mjs'
import {treeDefaults,needsRebuild,shiftForest} from './fdm-mesh.mjs'
import {grow} from './fdm-plan.mjs'
const raw=triangles(new T.BoxGeometry(16,8,1))
const j=initPlate(newJob('A',raw,12))
addModels(j,['B','C','D'].map(name=>({name,raw})))
const resolve=placementIndex(),initial=resolve(j)
for(const i of j.parts.keys()){
 activate(j,i)
 const g=resolve(j).g
 const tip=g.boundingBox.getCenter(new T.Vector3());tip.z=g.boundingBox.min.z
 j.posts.push({...makePost(j,tip.toArray()),owner:i,id:j.next++})
 switchProcess(j,'FDM')
 j.posts.push({...makePost(j,tip.toArray()),owner:i,id:j.next++})
 j.review={poses:j.parts.map(p=>p.pose),layer:.1,mode:'FDM',pitch:.1,regions:[]}
 switchProcess(j,'Resin')
}
assert.equal(resolve(j).g,initial.g)
const before=assembled(j),unchanged=j.parts[1].pose.slice()
const expected=initial.plateGeometry.userData.boxes[0].clone().union(initial.plateGeometry.userData.boxes[2])
const pivot=expected.getCenter(new T.Vector3());pivot.z=expected.min.z
const previous=j.raw
scaleParts(j,[0,2],.7)
assert.notEqual(j.raw,previous)
assert.deepEqual(j.parts[1].pose,unchanged)
assert.deepEqual(j.posts.map(p=>p.owner),[1,3])
assert.equal(j.parts[2].other.posts.length,0)
assert.equal(j.parts[2].other.scan,undefined)
assert.equal(j.parts[3].other.posts.length,1)
assert.throws(()=>scaleParts(j,[1,2],-1))
const scaled=resolve(j)
for(const [i,part] of j.parts.entries()){
 const a=source({raw:scaled.raw},part),b=source({raw:before},part)
 for(let k=0;k<a.length;k++){
  const p=pivot.getComponent(k%3)
  assert(Math.abs(a[k]-(i%2?b[k]:p+.7*(b[k]-p)))<1e-5)
 }
}
removeParts(j,[0,2])
const reload=initPlate(openProject(project(j)))
assert.equal(reload.name,'D')
assert.deepEqual(reload.posts.map(p=>p.owner),[0,1])
assert.deepEqual(reload.parts.map(p=>p.other.posts[0].owner),[0,1])
assert(reload.parts.every(p=>p.other.scan.poses.length===2))
assert.deepEqual(stlChunks([raw,raw]),stl(join([raw,raw])))
const full=meshGeometry(triangles(new T.SphereGeometry(2,200,140)))
const src=full.attributes.position.array.slice(),display=indexedDisplay(full)
assert.notEqual(full,display)
assert.deepEqual(src,full.attributes.position.array)
assert.equal(display.index.count,src.length/3)
assert(display.attributes.position.count<src.length/3)
assert.deepEqual(display.toNonIndexed().attributes.position.array,src)
const mesh=new T.Mesh(display)
mesh.position.x=5;mesh.updateMatrixWorld()
const ray=new T.Ray(new T.Vector3(5,0,20),new T.Vector3(0,0,-1))
assert(Math.abs(pickPart([{mesh,full}],ray).distance-18)<.0001)
const cam=new T.OrthographicCamera(-10,10,10,-10,.1,100)
cam.position.z=25;cam.updateMatrixWorld()
assert(inBox(mesh,cam,.45,-.05,.55,.05))
assert(!inBox(mesh,cam,-.55,-.05,-.45,.05))
console.log('Group scale, profile cleanup, batched removal, exact STL, click picking and marquee passed')

for(const layer of [.08,.1]){
 const f=initPlate(newJob('Plate',raw,12))
 switchProcess(f,'FDM');f.settings.FDM.layer=layer
 f.treeOptions={...treeDefaults}
 const positions=world(f.raw,f.pose)
 const built=routeAuto(workingJob(f),positions)
 Object.assign(f,{forest:built.forest,posts:built.posts,next:built.next})
 assert.equal(f.forest.stability.mode,'automatic')
 const saved=initPlate(openProject(project(f)))
 assert(!needsRebuild(saved))
 const moved=shiftForest(saved.forest,1,-1,.5,.2)
 assert(moved.parts.filter(p=>p.kind==='stem'||p.role==='fin').every(p=>p.rows[0][2]===0))
 for(const stability of strategies){
  saved.treeOptions.stability=stability
  const rebuilt=grow(positions,workingJob(saved),{action:'rebuild'})
  assert.equal(rebuilt.stability.mode,stability)
  assert.equal(rebuilt.tips.length,saved.forest.tips.length)
 }
 saved.treeOptions.stability=''
 assert(needsRebuild(saved))
 saved.treeOptions.stability='unknown'
 assert.throws(()=>openProject(project(saved)),/Invalid stability/)
}
console.log('FDM stability presets, rebuild, project roundtrip and anchored feet passed')
