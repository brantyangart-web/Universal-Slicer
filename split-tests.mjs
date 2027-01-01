import assert from 'node:assert/strict'
import {BoxGeometry,Matrix4,Vector3} from 'three'
import {newJob,triangles,join,project,openProject,world,makePost} from './geometry.mjs'
import {splitMesh} from './split.mjs'
import {splitPart,source,initPlate,activate,addModels,thickenPart} from './plate.mjs'
import {switchPlateProcess} from './processes.mjs'

const box=(x,d)=>triangles(new BoxGeometry(d,d,d).translate(x,0,0))
const a=box(0,8),b=box(12,3),c=box(-9,.2),all=join([a,b,c])
const loose=await splitMesh(all,{loose:true,minimum:.5})
assert.deepEqual(loose.map(p=>p.raw),[join([a,c]),b])
assert.equal((await splitMesh(all,{loose:true,minimum:0})).length,3)
await assert.rejects(splitMesh(a,{loose:true}),/No separate/)
await assert.rejects(splitMesh(all,{loose:true,alternateRaw:a}),/different connected/)
const cut={normal:[0,0,1],offset:0,seal:true}
const pieces=await splitMesh(a,cut)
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
for(const p of pieces)assert.equal(unpaired(p.raw),0)
const damaged=a.slice(0,-9)
const local=await splitMesh(damaged,cut)
assert(local.every(p=>p.localSeal))
assert.equal(local.reduce((n,p)=>n+unpaired(p.raw),0),unpaired(damaged))
await assert.rejects(splitMesh(a.slice(9),cut),/open or ambiguous/)
assert((await splitMesh(a.slice(9),{...cut,seal:false})).every(p=>unpaired(p.raw)>0))
const inner=box(0,4)
for(let i=0;i<inner.length;i+=9)for(let j=i;j<i+3;j++)[inner[j],inner[j+3]]=[inner[j+3],inner[j]]
const shellInfo={wall:2,sealed:1,innerFaces:12}
const hollow=join([a,inner])
assert.equal((await splitMesh(join([a,b,inner]),{loose:true,minimum:0,shellInfo})).length,2)
for(const p of await splitMesh(hollow,{...cut,shellInfo}))assert.equal(unpaired(p.raw),0)
const j=initPlate(newJob('Source.stl',a,6))
j.parts[0].colorTag='green'
j.posts.push({...makePost(j,[0,0,6]),owner:0})
addModels(j,[{name:'Neighbor',raw:b}])
activate(j,0)
switchPlateProcess(j,'FDM')
thickenPart(j,box(0,10))
j.parts[0].pose=j.pose=new Matrix4().makeRotationY(.5).setPosition(4,3,15).toArray()
const normal=[j.pose[2],j.pose[6],j.pose[10]]
const result=await splitMesh(source(j,j.parts[0]),{...cut,normal,alternateRaw:j.parts[0].alternateRaw})
splitPart(j,result)
assert.equal(j.parts.length,3)
assert.deepEqual(source(j,j.parts[1]),b)
for(const i of [0,2]){
 const p=j.parts[i]
 assert.equal(p.colorTag,'green')
 const w=world(source(j,p),p.pose)
 for(let k=2;k<w.length;k+=3)assert(i===0?w[k]<=15.0001:w[k]>=14.9999)
 assert.equal(unpaired(source(j,p)),0)
}
const back=initPlate(openProject(project(j)))
switchPlateProcess(back,'Resin')
assert.equal(back.posts.length,0)
for(const i of [0,2])assert.equal(Math.max(...source(back,back.parts[i])),4)
switchPlateProcess(back,'FDM')
assert.deepEqual(back.raw,j.raw)
console.log('Plane cuts, local caps, open cuts, loose pieces, hollow walls, transformed surfaces, other models and process reload passed')
