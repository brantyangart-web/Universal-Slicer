import assert from 'node:assert/strict'
import {BoxGeometry,Shape,ExtrudeGeometry,Matrix4,Vector3,Box3} from 'three'
import {triangles,join,world,newJob,project,openProject,index} from './geometry.mjs'
import {initPlate,supportLiftDelta,setPose} from './plate.mjs'
import {switchPlateProcess} from './processes.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {grow} from './fdm-plan.mjs'
import {clearRows} from './fdm-clearance.mjs'
import {splitMesh} from './split.mjs'
import {bedPose} from './bed-ui.mjs'

const prism=points=>{
 const shape=new Shape()
 points.forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x,z))
 return triangles(new ExtrudeGeometry(shape,{depth:6,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,3,0))
}
const fork=prism([[-8,0],[8,0],[8,14],[4,14],[4,3],[-4,3],[-4,14],[-8,14]])
const plane={center:[-6,0,8],width:6,height:8,u:[1,0,0],v:[0,1,0],normal:[0,0,1],offset:8,seal:true}
const box=a=>new Box3().setFromArray(a)
const parts=await splitMesh(fork,plane)
assert.equal(box(parts[1].raw).max.x,-4)
assert.equal(box(parts[0].raw).max.z,14)
const right=a=>Array.from({length:a.length/9},(_,i)=>a.slice(i*9,i*9+9)).filter(t=>t[0]>=4&&t[3]>=4&&t[6]>=4)
assert.deepEqual(right(parts[0].raw),right(fork))
await assert.rejects(splitMesh(fork,{...plane,width:2}),/Plane edge|misses/)
const turn=new Matrix4().makeRotationY(.61)
const dir=p=>new Vector3(...p).applyMatrix4(turn).toArray()
const angled={...plane,normal:dir(plane.normal),center:dir(plane.center),u:dir(plane.u)}
const tilted=world(fork,turn.toArray())
const pieces=await splitMesh(tilted,{...angled,alternateRaw:tilted})
assert.equal(pieces.length,2)
for(const p of [...parts,...pieces])assert.equal(unpaired(p.raw),0)
const cube=(x,d)=>triangles(new BoxGeometry(d,d,d).translate(x,0,0))
const inner=cube(-6,2)
for(let i=0;i<inner.length;i+=9)for(let j=i;j<i+3;j++)[inner[j],inner[j+3]]=[inner[j+3],inner[j]]
const hollow=join([cube(-6,4),cube(6,4),inner])
for(const p of await splitMesh(hollow,{...plane,offset:0,center:[-6,0,0],shellInfo:{wall:1,innerFaces:12}})){
 assert.equal(unpaired(p.raw),0)
 assert(!p.localSeal&&p.shellInfo.innerFaces>0)
}
const table=prism([[-5,0],[5,0],[5,2],[2,2],[2,14],[13,14],[13,17],[-13,17],[-13,14],[-2,14],[-2,2],[-5,2]])
const j=initPlate(newJob('table',table,4))
switchPlateProcess(j,'FDM')
const down=bedPose(j,{point:new Vector3(0,0,21),face:{normal:new Vector3(0,0,1)}})
assert.equal(box(world(table,down)).min.z,0)
assert.throws(()=>bedPose(j,{point:new Vector3(8,0,18),face:{normal:new Vector3(0,0,-1)}}),/below/)
for(const normal of [new Vector3(0,0,-1),new Vector3(.006,.001,1)]){
 const face=bedPose(j,{point:new Vector3(0,0,21),face:{normal}})
 assert(Math.abs(box(world(table,face)).min.z)<1e-6)
 assert(Math.abs(face[10]+1)<1e-6)
}
const uneven=bedPose(j,{point:new Vector3(0,0,20.98),face:{normal:new Vector3(0,0,1)}})
assert(Math.abs(box(world(table,uneven)).min.z)<1e-6)
setPose(j,bedPose(j))
assert.equal(supportLiftDelta(j,0),4)
j.keepHeight=true
assert.equal(supportLiftDelta(j,0),0)
assert.equal(supportLiftDelta(j,.8),0)
const {forest,posts}=routeAuto(j,table)
assert(forest.tips.length&&forest.roots)
assert(forest.tips.every(t=>t.p[2]>13))
assert.equal(posts.length,0)
const g=index(table)
const {forestMesh}=await import('./fdm-mesh.mjs')
const {inspect}=await import('./fdm-auto.mjs')
assert.equal(inspect(j,g,table).items.length,0)
const mesh=index(forestMesh(forest))
assert(!g.boundsTree.intersectsGeometry(mesh,new Matrix4()))
assert(!clearRows(g,[[0,0,0,1],[0,0,.64,1]]))
for(const p of forest.parts.filter(p=>p.kind==='stem')){
 assert(clearRows(g,p.rows,.1))
 const [x,y,z,d]=p.rows[0]
 assert.equal(z,0)
 assert(Math.hypot(Math.max(0,Math.abs(x)-5),Math.max(0,Math.abs(y)-3))>d/2)
}
j.forest=null
assert(grow(table,j,{action:'add',point:[10,0,14]}).roots)
assert.throws(()=>grow(table,j,{action:'add',point:[0,0,0]}),/first layer/)
const loaded=initPlate(openProject(project(j)))
assert.equal(loaded.keepHeight,true)
switchPlateProcess(loaded,'Resin')
assert.equal(supportLiftDelta(loaded,0),4)
switchPlateProcess(loaded,'FDM')
assert.equal(loaded.keepHeight,true)
console.log('Local sealed cuts preserve adjacent arm, bed placement and FDM support clearances passed',forest.tips.length,forest.roots)
function unpaired(raw){
 const edges=new Map()
 for(let i=0;i<raw.length;i+=9){
  const v=[0,3,6].map(k=>raw.subarray(i+k,i+k+3).join())
  for(let k=0;k<3;k++){
   const x=v[k],y=v[(k+1)%3],id=x<y?x+'|'+y:y+'|'+x
   edges.set(id,(edges.get(id)||0)+(x<y?1:-1))
  }
 }
 return [...edges.values()].filter(Boolean).length
}
