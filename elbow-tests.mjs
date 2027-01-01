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

import {Vector3,Raycaster,Mesh,MeshBasicMaterial,DoubleSide} from 'three'
import {postShapes,dims,meshGeometry} from './geometry.mjs'
import {scaleDrag} from './placement.mjs'

// Measure the actual printable surface along two perpendicular diameters,
// including the extensions between the elbows and the short contact tapers.
for(const mode of ['Resin','FDM']){
 const j=newJob('Stretched',raw)
 j.mode=mode
 const p={...makePost(j,[18,1,30],[0,0,2]),manual:true,bridge:true,
  low:[-6,3,8],high:[23,2,18],fdmPads:mode==='FDM'}
 j.posts.push(p)
 const links=relation(j),width=dims(j,p,links).trunk
 const pieces=postShapes(j,p,links)
 assert.equal(pieces.filter(s=>s.kind==='Elbow').length,2)
 const mesh=new Mesh(meshGeometry(postMesh(j,p,links)),new MeshBasicMaterial({side:DoubleSide}))
 for(const [a,b] of [[p.low,p.high],[p.root,p.low],[p.high,p.tip]]){
  const mid=new Vector3(...a).lerp(new Vector3(...b),.5)
  const axis=new Vector3(...b).sub(new Vector3(...a)).normalize()
  const u=new Vector3(-axis.y,axis.x,0).normalize()
  for(const v of [u,new Vector3().crossVectors(axis,u)]){
   const diameter=[1,-1].reduce((sum,sign)=>{
    const hit=new Raycaster(mid,v.clone().multiplyScalar(sign)).intersectObject(mesh)[0]
    assert(hit)
    return sum+hit.distance
   },0)
   assert(Math.abs(diameter-width)<.035*width,mode+' '+diameter+' vs '+width)
  }
 }
}
for(const lower of [false,true]){
 const group=jointHandle(null,lower)
 group.updateMatrixWorld()
 const pick=(x,y)=>new Raycaster(new Vector3(x,y,100),new Vector3(0,0,-1)).intersectObject(group)[0]?.object.userData.key
 for(const x of [-15,0,15])assert.equal(pick(x,0),lower?'low':'xy')
 assert.equal(pick(lower?-28:28,0),lower?'lowerZ':'z')
}
for(const dx of [0,1,8,80]){
 assert.equal(scaleDrag(0,0,dx,0),1)
 assert(scaleDrag(10,0,dx,0)>1&&scaleDrag(10,0,dx,0)<1.02)
}
assert.equal(scaleDrag(360,0,40,0),2)
assert.equal(scaleDrag(-360,0,40,0),.5)
console.log('Stretched bridge cross-sections, joint picking and scale sensitivity passed')
