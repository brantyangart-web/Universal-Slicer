import {BoxGeometry,Matrix4} from 'three'
import {triangles,join} from './geometry.mjs'
import {processMesh} from './mesh-process.mjs'
import assert from 'node:assert/strict'

const cube=triangles(new BoxGeometry(10,10,10)),open=cube.slice(18)
const holes=[{point:[0,0,-5],normal:[0,0,-1],diameter:2,depth:0}]
const detail={contact:[0,0,-5],pose:new Matrix4().toArray(),layer:.1,pitch:.1,region:{point:[0,0,-4.95],runs:[0,-2,2]}}
const seam=cube.slice();seam[0]+=.002
const flipped=cube.slice();flipped.set(cube.slice(3,6),0);flipped.set(cube.slice(0,3),3)
const extra=join([cube,cube.slice(0,9)])
const fin=join([cube,cube.slice(0,6),Float32Array.of(7,0,0)])
const a=cube.slice(0,3),b=cube.slice(3,6),c=cube.slice(6,9)
const split=join([a,a.map((x,i)=>(x+b[i])/2),c,a.map((x,i)=>(x+b[i])/2),b,c,cube.slice(9)])
const hollow={wall:1,pitch:.25,chamber:0}
for(const [reason,mesh] of Object.entries({welds:seam,flips:flipped,removed:extra,fins:fin,splits:split})){
 const before=mesh.slice()
 for(const [op,options] of [['repairMesh',{}],['island',detail],['holes',{holes}],['hollow',hollow]]){
  const r=await processMesh(mesh,op,options)
  assert.equal(r.repair[reason],1,op+' '+reason)
  assert(r.raw.length&&r.raw.every(Number.isFinite))
  assert.deepEqual(before,mesh)
  if(op==='holes')assert.equal(r.paths[0].status,'through')
  if(op==='hollow')assert.equal(r.sealed,1)
 }
}
const small=triangles(new BoxGeometry(1,1,1)).slice(9)
await assert.rejects(processMesh(small,'repairMesh',{patchLimit:1}),/Make manifold/)
assert.equal((await processMesh(small,'repairMesh',{patchLimit:1.5})).repair.patches,1)
const loose=triangles(new BoxGeometry(.6,.6,.6).translate(12,0,0)).slice(9)
assert.deepEqual((await processMesh(join([open,loose]),'island',{contact:[12,0,-.3]})).raw,open)
const remote=Float32Array.of(20,0,0,20,1,0,20,0,1,20,0,0,20,1,0,21,1,0,20,0,0,20,1,0,21,0,1)
for(const [op,options] of [['holes',{holes}],['island',detail]]){
 const r=await processMesh(open,op,options)
 assert.equal(r.repair.openings,1)
 for(let i=0;i<r.raw.length;i+=9)assert(![0,3,6].every(k=>r.raw[i+k]===5))
 const local=await processMesh(join([cube,remote]),op,options)
 assert.equal(local.repair.skipped,1)
 assert.deepEqual(local.raw.slice(0,remote.length),remote)
}
await assert.rejects(processMesh(open,'hollow',hollow),/Rebuild solid/)
await assert.rejects(processMesh(open,'holes',{holes:[{point:[-5,0,0],normal:[-1,0,0],diameter:1,depth:12}]}),/open edge/)
const shell=await processMesh(cube,'hollow',hollow)
const damaged=join([shell.raw.slice(0,9),shell.raw])
const drilled=await processMesh(damaged,'holes',{holes,innerFaces:shell.innerFaces})
assert(drilled.paths[0].connected&&drilled.paths[0].status==='open'&&drilled.innerFaces>0)
console.log('Seams, winding, duplicate faces, fins, T-junctions, local open cuts, protected gaps, isolated damage and repaired drains passed')

const at=t=>a.map((x,i)=>x+(b[i]-x)*t)
const chain=join([a,at(.25),c,at(.25),at(.75),c,at(.75),b,c,cube.slice(9)])
const flap=join([cube,a,b,Float32Array.of(6,-5,5),a,Float32Array.of(6,-5,5,6,5,5)])
const collapsed=join([cube,a,at(.5),b])
const twoHoles=join([cube.slice(9,72),cube.slice(81)])
const merged=join([cube,triangles(new BoxGeometry(10,10,10).translate(6,0,0))])
const wide=cube.slice();wide[0]+=.06
const speck=triangles(new BoxGeometry(.2,.2,.2).translate(10,0,0))
for(const [mesh,key,count,opts] of [
 [flap,'fins',2],[chain,'splits',1],[collapsed,'removed',1],[twoHoles,'patches',2,{patchLimit:16}],
 [wide,'welds',1,{weldLimit:.08}],[merged,'union',true,{joinSolids:true}],[join([flap,speck]),'loose',1,{limit:1}]
]){
 const result=await processMesh(mesh,'repairMesh',opts)
 assert.equal(result.repair[key],count,key)
 if(mesh===flap||mesh===collapsed)assert.deepEqual(result.raw,cube)
 const check=await processMesh(result.raw,'repairMesh')
 assert.equal(check.changed,false,key+' clean on second pass')
 if(mesh!==merged&&mesh!==speck&&key!=='loose'){
  const h=await processMesh(mesh,'hollow',{...hollow,...opts})
  assert.equal(h.sealed,1)
  const d=await processMesh(mesh,'holes',{holes,...opts})
  assert.equal(d.paths[0].status,'through')
 }
}
await assert.rejects(processMesh(wide,'repairMesh',{weldLimit:0,patchLimit:0}))
console.log('Attached sheets, collinear debris, multi-split seams, touching holes, overlapping volumes, adjustable weld and combined cleanup passed')
