import assert from 'node:assert/strict'
import * as T from 'three'
import fs from 'node:fs'
import {example,rover} from './demo.mjs'
import {world,index,newJob,readMesh,triangles,join,stl,project,openProject,postMesh,postShapes,relation,supports,audit,makePost} from './geometry.mjs'
import {raftProfile,raftRings,raftMesh} from './raft.mjs'
import {raftFit} from './geometry.mjs'
import {surface} from './solids.mjs'
import {generate} from './planner.mjs'
import {grid,engine} from './slice.mjs'
const box=(size,x=0)=>triangles(new T.BoxGeometry(size,size,2).translate(x,0,6))
const slab=box(18)
function scan(a){
 const g=grid([a],.1,.1),s=engine([a],g)
 const result=s.scan()
 assert(s.preview(55).pixels.some(x=>x))
 assert(result.total>=1)
 return result
}
assert.equal(scan(slab).warnings,0)
assert.equal(scan(join([slab,box(18,4)])).total,1)
assert(scan(slab.slice(18)).warnings>0)
assert(scan(join([slab,slab.slice(0,9)])).warnings>0)
assert.equal(readMesh(new TextEncoder().encode('v 0 0 2\nv 1 0 2\nv 0 1 2\nf 1 2 3\n').buffer,'mesh.obj').length,9)
const flat=generate(slab,newJob('slab',slab),undefined,'flats')
const large=triangles(new T.BoxGeometry(120,90,2).translate(0,0,6))
const largeJob=newJob('broad underside',large)
for(const mode of ['Resin','FDM'])assert.equal(largeJob.settings[mode].angle,40)
assert(largeJob.flat)
const broad=generate(large,largeJob)
assert.equal(broad.flatCount,1)
assert(broad.flatTips>0&&broad.flatTips<=600)
for(const x of [-1,1])for(const y of [-1,1]){
 assert(broad.posts.some(p=>p.reason==='Rim'&&p.tip[0]*x>54&&p.tip[1]*y>39))
 assert(broad.posts.some(p=>p.reason==='Flat'&&p.tip[0]*x>45&&p.tip[1]*y>30))
}
assert.equal(audit({...largeJob,posts:broad.posts},index(large)).size,0)
largeJob.settings.Resin.angle=37
assert.equal(openProject(project(largeJob)).settings.Resin.angle,37)
console.log('40-degree defaults, saved custom angle and full footprint coverage on a 120 × 90 mm slab passed')
assert(flat.posts.some(p=>p.reason==='Rim'))
assert(flat.posts.some(p=>p.reason==='Flat'))
assert(flat.posts.some(p=>p.parent))
assert.equal(generate(box(2),newJob('tiny',box(2)),undefined,'flats').count,0)
const j=example(),a=world(j.raw,j.pose),g=index(a)
assert.equal(audit(j,g).size,0)
const copy=openProject(project(j))
assert.deepEqual(copy,j)
// The raised lip and bevel must close across every face of the exported raft.
function closedRaft(job){
 const mesh=raftMesh(job),edges=new Set()
 const vertex=i=>Array.from(mesh.subarray(i,i+3)).join(',')
 for(let i=0;i<mesh.length;i+=9){
  for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
   const u=vertex(a),v=vertex(b)
   assert.notEqual(u,v)
   assert(!edges.has(u+'|'+v))
   if(!edges.delete(v+'|'+u))edges.add(u+'|'+v)
  }
 }
 assert.equal(edges.size,0)
}
const close=(x,y)=>assert(Math.abs(x-y)<1e-6)
const reach=ring=>Math.max(...ring.map(([x])=>x))
const footprint=newJob('triangle',slab)
assert.deepEqual(raftFit(footprint).outline,[[-9,-9],[9,-9],[9,9],[-9,9]])
for(const tip of [[0,0,5],[12,0,5],[0,10,5]])footprint.posts.push(makePost(footprint,tip))
footprint.raft=raftFit(footprint)
footprint.raftShapes={}
for(const mode of ['Resin','FDM']){
 footprint.mode=mode
 const profile=raftProfile(footprint)
 const rings={}
 for(const shape of ['HULL','BOX','ROUND']){
  footprint.raftShapes[mode]=shape
  const levels=rings[shape]=raftRings(footprint)
  closedRaft(footprint)
  if(mode==='Resin'){
   assert.deepEqual(levels.map(r=>r[0][2]),[0,2,2,1])
   close(reach(levels[1])-reach(levels[0]),2)
   close(reach(levels[2])-reach(levels[0]),1)
   close(reach(levels[1])-reach(levels[2]),1)
   close(profile.margin,.6)
   close(reach(levels[3]),reach(levels[0]))
  }else{
   assert.deepEqual(levels.map(r=>r[0][2]),[0,.2,.8])
   close(reach(levels[0])-reach(levels[2]),1.35)
  }
  assert.equal(levels[0].length,levels.at(-1).length)
 }
 const diagonal=ring=>Math.max(...ring.map(([x,y])=>x+y))
 assert(diagonal(rings.BOX[0])>diagonal(rings.HULL[0])+5)
 assert.equal(rings.ROUND[0].length,64)
 for(const [x,y] of rings.ROUND[0])close(Math.hypot(x-6,y-5),reach(rings.ROUND[0])-6)
 const foot=postShapes(footprint,footprint.posts[0],relation(footprint)).filter(s=>s.kind==='Foot')
 assert(foot[1].a.z>profile.height&&foot[1].r0>foot[1].r1)
}
footprint.mode='Resin'
footprint.settings.Resin.lip=0
assert.equal(raftRings(footprint).length,2)
closedRaft(footprint)
const legacy=structuredClone(j)
legacy.raft={center:[0,0],extent:[15,10]}
for(const k of ['margin','lip','thickness','flare','shelfPercent'])delete legacy.settings.Resin[k]
const converted=openProject(project(legacy))
assert.deepEqual(converted.raft,j.raft)
assert.deepEqual(converted.posts,j.posts)
closedRaft(converted)
const oldRings=raftRings(converted)
assert.deepEqual(oldRings.map(r=>r[0][2]),[0,1.4,1.4,.8])
close(reach(oldRings[2])-reach(oldRings[0]),1.125)
legacy.settings.Resin.flare=2.4
const custom=openProject(project(legacy))
close(raftProfile(custom).shelf,.6)
assert.deepEqual(raftMesh(openProject(project(custom))),raftMesh(custom))
console.log('Hull, rounded box, circle, resin rim, FDM base and legacy raft passed')
const revised=rover(true)
copy.raw=readMesh(stl(revised),'revision.stl')
assert.deepEqual(copy.raw,revised)
assert.deepEqual(copy.pose,j.pose)
assert.deepEqual(supports(copy),supports(j))
const bad=audit(copy,index(world(copy.raw,copy.pose)))
console.log('Revised, flagged',bad.size)
assert(bad.size>0&&bad.size<j.posts.length)
for(const mode of ['Resin','FDM']){
 const m={...j,mode},p=makePost(m,[4,2,10])
 p.high[0]=2
 const pieces=postShapes(m,p,relation(m))
 assert.equal(pieces.filter(s=>s.kind==='Elbow').length,1)
 for(const dx of [0,2,6,12]){
  p.high[0]=p.tip[0]+dx
  const parts=postShapes(m,p,relation(m))
  const taper=parts.filter(s=>s.kind==='Upper taper')
  assert.equal(taper.length,1)
  const {a,b,r0,r1,axis}=taper[0],mesh=surface(taper)
  const v=new T.Vector3()
  // A single, unsquashed frustum. Every vertex is on one of two circles
  // in the local planes, even after a 12 mm pull on a 1.4 mm elbow.
  for(let i=0;i<mesh.length;i+=3){
   v.fromArray(mesh,i)
   const lower=v.distanceTo(a)<v.distanceTo(b)
   v.sub(lower?a:b)
   assert(Math.abs(v.dot(axis))<.00001)
   assert(Math.abs(v.length()-(lower?r0:r1))<.00001)
  }
  if(mode==='FDM'){
   const output=postMesh(m,p,relation(m))
   assert(Math.max(...output.filter((_,k)=>k%3===2))<=10-m.settings.FDM.layer*m.settings.FDM.gap+.0001)
  }
 }
}
fs.mkdirSync('Examples',{recursive:true})
fs.writeFileSync('Examples/Scout.stl',new Uint8Array(stl(j.raw)))
fs.writeFileSync('Examples/Scout revised.stl',new Uint8Array(stl(revised)))
fs.writeFileSync('Examples/Scout.uslice',new Uint8Array(project(j)))
fs.writeFileSync('sample.bin',a)
function time(n,label,fn){
 fn()
 const times=[]
 for(let i=0;i<n;i++){
  const t=performance.now()
  fn()
  times.push(performance.now()-t)
 }
 console.log(label,'median ms',times.sort((a,b)=>a-b)[n>>1].toFixed(3))
}
time(5,'Model island scan 0.1 mm',()=>engine([a],grid([a],.1,.1)).scan())
for(const flat of [false,true]){
 time(5,'Plan 0.05 mm, flats '+flat,()=>generate(a,{...j,flat}))
}
const links=relation(j),p=j.posts[0]
time(1001,'Individual geometry + audit',()=>{
 p.ResinDiameter=1+Math.random()
 postMesh(j,p,links);audit(j,g,[p],links)
})
console.log('Passed')
