import assert from 'node:assert/strict'
import * as T from 'three'
import {newJob,makePost,index,triangles,join,audit,startPoint,relation,postShapes,postMesh,project,openProject,supports,syncAutoRaft} from './geometry.mjs'
import {initPlate,moveModel,assembled,activate,addModels} from './plate.mjs'
import {plateRoute,toPlate,branchRoute} from './routing.mjs'
import {generate} from './planner.mjs'
import {proposedStick} from './stick.mjs'
import {workingJob} from './models.mjs'
import {routePaint} from './surface.mjs'

const box=(w,d,h,x,y,z)=>triangles(new T.BoxGeometry(w,d,h).translate(x,y,z))
const roof=box(24,24,1,0,0,18.5)
const shelf=box(10,10,1,0,0,4.5)
const raw=join([roof,shelf]),g=index(raw)
const j=initPlate(newJob('detour',raw,4))
j.plateOnly=true
const tip=[0,0,18]
const direct=plateRoute(j,g,makePost(j,[9,0,18]))
assert(!direct.parent&&!direct.bridge&&!direct.bend)
const seed=makePost(j,tip)
seed.owner=0
const post=plateRoute(j,g,seed)
assert(post.bend&&!post.parent&&!post.bridge)
assert.equal(post.root[2],0)
assert.deepEqual(post.tip,tip)
assert.deepEqual(post.bend.slice(0,2),post.root.slice(0,2))
assert(post.bend[2]>post.low[2]&&post.high[2]>post.bend[2])
assert.equal(postShapes(j,post,relation(j)).filter(s=>s.kind==='Shaft').length,2)
const a=post.high,b=post.bend
const obstructed=index(join([raw,box(.15,.15,.15,...a.map((n,k)=>(n+b[k])/2))]))
assert.match(audit(j,obstructed,[post]).get(post.id),/Shaft intersects/)
j.posts=[post]
syncAutoRaft(j,g)
assert.equal(audit(j,g).size,0)
const paint=routePaint(raw,workingJob(j),[[8,0,18],[8,2,18]])
assert.equal(paint.added.length,2)
assert(paint.added.every(p=>!p.bridge&&!p.parent))
const child=makePost(j,[post.bend[0]+Math.sign(post.bend[0]||1)*2,post.bend[1],18])
child.owner=0
const branch=branchRoute(j,g,child,j.posts)
assert.equal(branch.parent,post.id)
j.posts.push(branch)
const junction=startPoint(branch,relation(j))
assert(junction[2]<post.bend[2])
assert.deepEqual(junction.slice(0,2),post.root.slice(0,2))
assert.equal(audit(j,g).size,0)
const data=openProject(project(j))
assert.equal(data.plateOnly,true)
assert.deepEqual(supports(data),supports(j))
assert.deepEqual(postMesh(data,data.posts[0],relation(data)),postMesh(j,post,relation(j)))
const converted=toPlate(j,g,branch)
assert(converted.manual&&!converted.parent&&!converted.bridge)
assert.deepEqual(converted.tip,child.tip)
const bridge=makePost(j,tip,[0,0,5]);bridge.owner=0;bridge.anchorOwner=0
const stick=proposedStick(j,g,[tip,[0,0,5]],.3).post
for(const source of [bridge,stick]){
 const result=toPlate(j,g,source)
 assert.equal(result.id,source.id)
 assert.deepEqual(result.tip,tip)
 assert(!result.bridge&&!result.parent&&!result.stick&&!result.anchorOwner)
 assert(result.bend)
 assert.equal(audit(j,g,[result]).size,0)
}
const wall=join([roof,box(60,60,1,0,0,4.5)])
const copy=structuredClone(bridge)
assert.equal(toPlate(j,index(wall),bridge),null)
assert.deepEqual(bridge,copy)
const trapped=initPlate(newJob('blocked',wall,4));trapped.plateOnly=true
const denied=generate(wall,trapped,undefined,'fix',[[0,0,18.025]])
assert.equal(denied.posts.length,0)
assert.equal(denied.unresolved,1)
trapped.plateOnly=false
assert(generate(wall,trapped,undefined,'fix',[[0,0,18.025]]).posts[0].bridge)
moveModel(j,new T.Matrix4().makeTranslation(3,2,4).toArray())
const moved=j.posts[0]
assert.deepEqual(moved.bend,post.bend.map((x,k)=>x+[3,2,4][k]))
assert.equal(moved.root[2],0)
assert(Math.abs(startPoint(j.posts[1],relation(j))[2]-junction[2]-4)<1e-6)
assert.equal(audit(j,index(assembled(j))).size,0)
addModels(j,[{name:'second',raw}])
j.plateOnly=false
activate(j,0);assert(j.plateOnly)
assert(workingJob(j).plateOnly)
const all=assembled(j)
const initial=generate(all,j)
assert(initial.posts.filter(p=>p.owner===0).every(p=>!p.bridge||p.manual))
assert(initial.posts.filter(p=>!p.manual).every(p=>!p.parent&&!p.bridge&&p.root[2]===0))
activate(j,1);assert.equal(j.plateOnly,false)
const invalid=structuredClone(j)
invalid.posts[0].bend=[0,NaN,1]
assert.throws(()=>openProject(project(invalid)),/Invalid plate bend/)
console.log('Plate-only, bend clearance, movement, branches below bends, conversion, blocked routing and model settings passed')
