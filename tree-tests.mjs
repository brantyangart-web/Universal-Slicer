import assert from 'node:assert/strict'
import * as T from 'three'
import {makePost,newJob,join,triangles,index,audit,relation,dims,braceShapes,postShapes,project,openProject,supports,syncAutoRaft,vec} from './geometry.mjs'
import {initPlate,moveModel,assembled} from './plate.mjs'
import {trySticks} from './stick.mjs'
import {reinforce} from './bracing.mjs'
import {automaticRoute,refineTrees} from './routing.mjs'

const box=(w,d,h,x,y,z)=>triangles(new T.BoxGeometry(w,d,h).translate(x,y,z))
const roof=box(16,8,1,0,0,27.5),g=index(roof)
const j=initPlate(newJob('tall',roof,27))
for(const x of [-2.5,2.5]){
 const p=makePost(j,[x,0,27])
 p.owner=0
 j.posts.push(p)
}
syncAutoRaft(j,g)
reinforce(j,g)
const braces=()=>j.posts.flatMap(p=>braceShapes(j,p,relation(j)))
const before=braces()
assert.equal(before.length,2)
assert(before.every(p=>Math.abs(p.axis.z)>=Math.SQRT1_2))
assert(before[0].axis.z*before[1].axis.z<0)
assert(j.posts.every(p=>p.wideBase>1.2))
assert.equal(audit(j,g).size,0)
const mesh=supports(j)
assert.deepEqual(supports(initPlate(openProject(project(j)))),mesh)
moveModel(j,new T.Matrix4().makeTranslation(4,7,1).toArray())
const moved=index(assembled(j))
reinforce(j,moved)
for(const rod of braces()){
 assert.equal(rod.a.x,1.5)
 assert.equal(rod.b.x,6.5)
 assert.equal(rod.b.y,7)
}
const wall=index(join([assembled(j),box(.4,3,27,4,7,13.5)]))
reinforce(j,wall)
assert.equal(braces().length,0,'no rods through a wall')
reinforce(j,moved)
assert.equal(braces().length,2)
j.bracing=false
reinforce(j,moved)
assert(j.posts.every(p=>!p.ties&&!p.wideBase))
assert(supports(j).length<mesh.length)
j.mode='FDM';j.bracing=true
reinforce(j,moved)
assert.equal(braces().length,0)

// This early bridge has a short vertical route to the shelf. A nearby
// plate trunk discovered later has space to take over as its parent.
const shelf=join([roof,box(.5,1,1,0,0,23.6)]),sg=index(shelf)
const shop=initPlate(newJob('shelf',shelf,23.1))
const upper=makePost(shop,[0,0,27],null,false)
const root=makePost(shop,[1.6,0,27],null,false)
const early=makePost({...shop,next:upper.id},upper.tip,[0,0,24.1],false)
const batch=[early,root]
refineTrees(shop,sg,[],batch)
assert.equal(batch[0].parent,root.id)
assert(!batch[0].bridge)
assert.deepEqual(batch[0].tip,upper.tip)
shop.posts=batch
assert.equal(audit(shop,sg).size,0)
const links=relation(shop)
assert(dims(shop,root,links).trunk>dims(shop,batch[0],links).trunk)
assert.equal(automaticRoute(shop,sg,upper,[root]).parent,root.id)

console.log('Branch priority, brace clearance, movement, export, save and disable passed')

const raw=join([box(10,10,2,0,0,5),box(4,4,1,0,0,9.5)])
const gap=initPlate(newJob('narrow',raw,4))
const fixed=makePost(gap,[4,0,4]);fixed.owner=0
gap.posts.push(fixed)
const result=trySticks(raw,gap,[[0,0,9],null,[0,0,9],[0,0,4]])
assert.equal(result.count,1)
assert.equal(result.warnings,0)
assert.equal(result.posts[0],fixed)
const stick=result.posts[1]
assert(stick.stick&&!stick.manual&&stick.ResinDiameter===.3)
assert(vec(stick.root).distanceTo(vec([0,0,6]))<1e-5)
assert.equal(trySticks(raw,{...gap,posts:result.posts},[[0,0,9]]).count,0)
assert.equal(trySticks(roof,initPlate(newJob('empty',roof,27)),[[0,0,27]]).count,0)
const narrow=width=>join([raw,...[-1,1].map(x=>box(1,8,4,x*(.5+width/2),0,7.5))])
const tight=trySticks(narrow(.24),gap,[[0,0,9]])
assert.equal(tight.count,1)
assert.equal(tight.posts[1].ResinDiameter,.2)
assert.equal(tight.warnings,0)
const graze=trySticks(narrow(.16),gap,[[0,0,9]])
assert.equal(graze.count,1)
assert.equal(graze.warnings,1)
assert.equal(audit({...gap,posts:graze.posts},index(narrow(.16))).get(graze.posts[1].id),'Stick intersects model')
assert.equal(trySticks(narrow(.16),{...gap,posts:graze.posts},[[0,0,9]]).count,0)
assert.equal(trySticks(narrow(.08),gap,[[0,0,9]]).count,0)
console.log('Stick rescue, first lower surface, existing supports, thin fallback, shallow graze, no repeat and core blockage passed')
