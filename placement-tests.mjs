import assert from 'node:assert/strict'
import * as T from 'three'
import {newJob,triangles,makePost,index,ray,meshGeometry,vec} from './geometry.mjs'
import {initPlate,assembled,addModels,moveModel,activate,replacePart} from './plate.mjs'
import {placementIndex} from './placement-index.mjs'
import {placementPreview} from './placement-preview.mjs'
import {forestMesh} from './fdm-mesh.mjs'

const cube=triangles(new T.BoxGeometry(12,9,4))
const job=initPlate(newJob('Test',cube,8)),resolve=placementIndex()
const fresh=resolve(job),initial=fresh.raw.slice(),original=job.raw.slice(),start=job.pose.slice()
function check(expected){
 const mesh=resolve(job)
 assert.equal(mesh.plateGeometry===expected,!!expected)
 assert.deepEqual(mesh.raw,assembled(job))
 const p=job.parts[job.active]
 assert.deepEqual(mesh.partRaw,mesh.raw.slice(p.offset,p.offset+p.length))
 for(const [geometry,positions] of [[mesh.g,mesh.partRaw],[mesh.plateGeometry,mesh.raw]]){
  const baseline=index(positions.slice())
  assert(geometry.boundingBox.equals(baseline.boundingBox))
  const center=mesh.g.boundingBox.getCenter(new T.Vector3())
  for(const axis of [[1,0,0],[0,-1,0],[0,0,1]]){
   const origin=center.clone().addScaledVector(vec(axis),-100).toArray()
   const hit=ray(geometry,origin,axis),freshHit=ray(baseline,origin,axis)
   assert(hit&&freshHit&&Math.abs(hit.distance-freshHit.distance)<1e-7)
  }
 }
 return mesh
}
for(let i=0;i<40;i++){
 const pose=start.slice();pose[12]+=.174*i;pose[13]-=.092*i;pose[14]+=.05*i
 moveModel(job,pose)
 check(fresh.plateGeometry)
}
moveModel(job,start)
assert.deepEqual(check(fresh.plateGeometry).raw,initial)
assert.deepEqual(job.raw,original)
addModels(job,[{name:'Second',raw:cube}])
const pair=check(null),pairActive=pair.g
moveModel(job,new T.Matrix4().makeRotationX(.39).setPosition(25,0,15).toArray())
assert.equal(check(pair.plateGeometry).g,pairActive)
assert.deepEqual(pair.raw.slice(0,cube.length),initial)
activate(job,0)
assert.notEqual(check(pair.plateGeometry).g,pairActive)
replacePart(job,'Changed',triangles(new T.BoxGeometry(11,9,4)))
check(null)
console.log('Placement refits match full rebuilds across fractional moves, rotation, model switches and replacement')

job.posts=[0,1].map(i=>({...makePost(job,[i*25,0,8]),owner:i,id:i+1}))
const group=new T.Group(),spots=new T.Group(),meshes=new Map(),pad=new T.Mesh()
for(const p of job.posts){
 const m=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial())
 m.userData.id=p.id;group.add(m);meshes.set(p.id,m)
 const marker=new T.Mesh()
 marker.userData={owner:p.owner,point:vec(p.tip)};marker.position.copy(marker.userData.point);spots.add(marker)
}
const before=structuredClone(job.posts)
const preview=placementPreview(job,group,meshes,pad,null,spots)
const delta=(x,y,z)=>new T.Matrix4().makeTranslation(x,y,z)
preview.draw(delta(2,-4,0),'translate')
assert(meshes.get(1).matrix.equals(delta(2,-4,0)))
assert(meshes.get(2).matrix.equals(new T.Matrix4()))
assert(pad.matrix.equals(delta(2,-4,0)))
preview.draw(delta(2,-4,7),'translate')
assert(pad.matrix.equals(delta(2,-4,0)))
assert.equal(meshes.get(1).visible,false)
assert(meshes.get(2).visible)
assert.deepEqual(spots.children.map(m=>m.position.toArray()),[[2,-4,15],[25,0,8]])
const batch=group.children.at(-1),geom=batch.geometry
assert(geom.index.count>=geom.drawRange.count&&geom.drawRange.count>0)
for(const id of geom.index.array.subarray(0,geom.drawRange.count)){
 const a=new T.Vector3().fromBufferAttribute(geom.attributes.position,id)
 assert(a.toArray().every(Number.isFinite))
 assert(a.z>=0&&a.z<16)
}
preview.draw(delta(1,-6,9),'translate')
assert.equal(batch.geometry,geom)
preview.draw(new T.Matrix4().makeRotationX(.22),'rotate')
preview.draw(delta(1,1,0),'translate')
assert(!batch.visible&&meshes.get(1).visible)
assert.deepEqual(job.posts,before)
preview.dispose()
assert.equal(group.children.length,2)

const forest=job.forest={parts:[{kind:'stem',rows:[[0,0,0,2],[0,0,.64,2],[0,0,9,1]]}],tips:[]}
job.mode='FDM'
const src=forestMesh(forest),saved=src.slice(),tree=new T.Mesh(meshGeometry(src))
const fdm=placementPreview(job,group,meshes,null,tree,spots)
for(const dz of [3,4,2,0]){
 fdm.draw(delta(1,1,dz),'translate')
 const pos=tree.geometry.attributes.position
 for(let k=0;k<pos.count;k++){
  const z=saved[3*k+2]
  assert(Math.abs(pos.getZ(k)+dz-z-(z<.641?0:dz))<.00001)
 }
 assert.deepEqual(forestMesh(forest),saved)
}
fdm.dispose()
console.log('Preview preserves inactive models, markers, plate roots, full print geometry and cached FDM tree vertices')
