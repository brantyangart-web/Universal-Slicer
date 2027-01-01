import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,triangles,relation,postMesh,project,openProject,makePost} from './geometry.mjs'
import {initPlate,addModels,activate} from './plate.mjs'
import {articulatedStick,dragElbow,midpoint} from './stick.mjs'
import {clearActiveSupports,switchPlateProcess} from './processes.mjs'
import {jointHandle} from './placement.mjs'
const raw=triangles(new BoxGeometry(4,4,4))
for(const mode of ['Resin','FDM']){
 const j=initPlate(newJob('First',raw))
 addModels(j,[{name:'Second',raw}])
 const other=mode==='FDM'?'Resin':'FDM'
 for(const m of [other,mode]){
  switchPlateProcess(j,m)
  for(const i of [0,1]){
   activate(j,i)
   j.posts.push({...makePost(j,[0,0,4]),owner:i})
  }
 }
 const dormant=structuredClone(j.parts[1].other)
 assert(!clearActiveSupports(j,other,1))
 assert(!clearActiveSupports(j,mode,0))
 assert(clearActiveSupports(j,mode,1))
 assert.equal(j.posts.length,1)
 assert.deepEqual(j.parts[1].other,dormant)
 const p=midpoint({...makePost(j,[1,1,9],[0,0,3]),owner:1,anchorOwner:1,stick:true,bridge:true,fdmPads:mode==='FDM'})
 const q=articulatedStick(j,p)
 assert(q&&!q.stick)
 j.posts.push(q)
 const orig=structuredClone(q),before=postMesh(j,q,relation(j))
 assert(dragElbow(q,orig,true,.6,j.settings[mode]))
 assert.notDeepEqual(before,postMesh(j,q,relation(j)))
 assert.deepEqual(q.high,orig.high)
 assert.equal(q.low[2],orig.low[2]+.6)
 assert(dragElbow(q,orig,false,-.4,j.settings[mode]))
 assert.equal(q.low[2],orig.low[2]+.6)
 assert.deepEqual(q.tip,orig.tip);assert.deepEqual(q.root,orig.root)
 const saved=initPlate(openProject(project(j)))
 assert.deepEqual(saved.posts.at(-1).low,q.low)
 switchPlateProcess(saved,other)
 assert.equal(saved.posts.length,2)
 switchPlateProcess(saved,mode)
 assert.deepEqual(saved.posts.at(-1).high,q.high)
}
assert.deepEqual(jointHandle(null,true).children.map(m=>m.userData.key),['low','lowerZ','lowerZ'])
console.log('Profile-specific deletion, both bridge joints, stick conversion, output meshes and reload passed')
