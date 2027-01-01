import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,triangles} from './geometry.mjs'
import {grow} from './fdm-plan.mjs'
import {tipSlices} from './fdm-mesh.mjs'
import {pickRegion} from './area-select.mjs'
import {selectionParts} from './fdm-mesh.mjs'
import * as T from 'three'

const camera=new T.OrthographicCamera(0,100,100,0,.1,1000)
camera.position.z=100
const group=new T.Group(),clip=new T.Plane(new T.Vector3(0,0,-1),100)
const state={group,clip,job:{active:0},woods:new Map()}
function shaft(x,y,z,id){
 const m=new T.Mesh(new BoxGeometry(3,20,1).toNonIndexed())
 m.userData.id=id;m.position.set(x,100-y,z);group.add(m)
 return m
}
shaft(30,50,15,99999999)
const back=shaft(30,50,1,42)
shaft(70,50,1,501)
const pick=points=>pickRegion(camera,points,{width:100,height:100},state)
const notch=[[0,0],[95,0],[95,30],[50,30],[50,70],[95,70],[95,99],[0,99]]
assert.deepEqual(pick(notch),[99999999,42])
assert.deepEqual(pick(notch.toReversed()),[99999999,42])
assert.deepEqual(pick([[80,55],[80,51],[15,51],[15,55]]),[99999999,42,501])
assert.deepEqual(pick([[1,1],[1,1],[1,1]]),[])
const sliver=[[28.3,50],[28.6,50],[28.6,50.1],[28.3,50.1]]
assert.deepEqual(pick(sliver),[99999999,42])
clip.constant=4
assert.deepEqual(pick(sliver),[42])
back.visible=false
assert.deepEqual(pick(sliver),[])
console.log('Through selection, fully overlapping posts, partial edges, clipped and isolated supports passed')

const slab=triangles(new BoxGeometry(26,6,1.5).translate(0,0,16.75))
const j=newJob('Trees',slab,16);j.mode='FDM'
j.forest=grow(slab,j,{action:'paint',contacts:[-9,-4.5,0,4.5,9].map(x=>[x,0,16])})
assert.equal(tipSlices(j.forest).length,5)
const pieces=selectionParts(j.forest)
assert(pieces.some(p=>p.ids.length>1))
assert(pieces.filter(p=>p.ids.length===1).length>5)
const tree=new T.Mesh()
state.job.forest=j.forest;state.woods.set(0,tree)
clip.constant=100
camera.left=-15;camera.right=15;camera.top=24;camera.bottom=-6
camera.position.set(0,-80,0);camera.up.set(0,0,1);camera.lookAt(0,0,0)
camera.updateProjectionMatrix();camera.updateMatrixWorld()
const partial=part=>{
 const point=new T.Vector3().fromArray(part.vertices,Math.floor(part.vertices.length/6)*3).project(camera)
 const x=50*(1+point.x),y=50*(1-point.y)
 return pick([[x-.2,y-.2],[x+.2,y-.2],[x+.2,y+.2],[x-.2,y+.2]])
}
const branch=pieces.find(p=>!p.contact&&p.ids.length===1)
assert.deepEqual(partial(branch),branch.ids)
const trunk=pieces.find(p=>p.ids.length===3)
assert.deepEqual(partial(trunk),trunk.ids)
console.log('Partial FDM branch and shared trunk passed')
const edit=grow(slab,j,{action:'offset',ids:[1,3],offset:[.25,0]})
assert.deepEqual(edit.tips.filter(t=>t.offset).map(t=>t.p[0]).sort((a,b)=>a-b),[-4.5,4.5])
const remain=grow(slab,j,{action:'delete',ids:[0,2]})
assert.deepEqual(remain.tips.map(t=>t.p[0]).sort((a,b)=>a-b),[-4.5,4.5,9])
assert.equal(grow(slab,j,{action:'delete',ids:[0,1,2,3,4]}),null)
assert.equal(grow(slab,j,{action:'delete',id:4}).tips.length,4)
assert.equal(j.forest.tips.length,5)
console.log('FDM tree tip ranges, group offset, rerouting after deletion and single edit compatibility passed')

import {treeElbow,moveTreeElbow} from './tree-elbow.mjs'
import {index,project,openProject} from './geometry.mjs'
import {forestMesh} from './fdm-mesh.mjs'
const from=treeElbow(j.forest,1),model=index(slab)
const to=[from[0]+.25,from[1]-.1,from[2]-.2]
const moved=moveTreeElbow(j.forest,from,to,model)
assert(!moved.error,moved.error)
assert.deepEqual(treeElbow(j.forest,1),from)
assert.deepEqual(treeElbow(moved.forest,1),to)
assert.deepEqual(moved.forest.tips,j.forest.tips)
assert(moved.preview.parts.length>=2&&forestMesh(moved.preview).length)
assert(moved.preview.parts.every(p=>p.rows.some(r=>to.every((v,i)=>Math.abs(v-r[i])<1e-6))))
assert.notDeepEqual(forestMesh(moved.forest),forestMesh(j.forest))
assert.deepEqual(treeElbow(openProject(project({...j,forest:moved.forest})).forest,1),to)
assert(moveTreeElbow(j.forest,from,[0,0,20],model).error)
console.log('Generated FDM elbow, connected sections, preview, contact and reload passed')
