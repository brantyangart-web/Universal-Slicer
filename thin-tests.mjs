import assert from 'node:assert/strict'
import {BoxGeometry,Matrix4,Vector3} from 'three'
import {join,triangles,openProject,project,newJob,meshGeometry,world} from './geometry.mjs'
import {switchPlateProcess,exportPlate} from './processes.mjs'
import {initPlate,thickenPart,source,replacePart,addModels,activate} from './plate.mjs'
import {scaleParts} from './scale.mjs'
import {analyzeThin,inflate,spread,expandedMesh} from './thin.mjs'

const thin=triangles(new BoxGeometry(.4,3,8,2,8,24))
const wide=triangles(new BoxGeometry(3,4,5).translate(6,0,0))
const raw=join([thin,wide]),j=initPlate(newJob('Part',raw))
const o={layer:.1,pose:j.pose,width:.8,layers:3}
const d=await analyzeThin(raw,o)
assert.equal(d.regions.length,1)
assert(d.regions[0].span>=80)
assert.equal((await analyzeThin(raw,{...o,layers:100})).regions.length,0)
const v=new Set()
d.region.forEach((r,i)=>{if(r>=0)v.add(i)})
const a=spread(d,[...v].slice(0,1),.6)
assert(a.length>1&&a.every(i=>Math.abs(d.xyz[3*i])<1))
const {out}=inflate(d,v,.15),changed=expandedMesh(d,out)
assert.deepEqual(changed.slice(thin.length),wide)
assert(meshGeometry(changed.slice(0,thin.length)).boundingBox.getSize(new Vector3()).x>.65)
addModels(j,[{name:'Other',raw:wide}])
activate(j,0)
j.parts[0].solved=[[0,0,1]]
j.parts[0].shellInfo={wall:1,sealed:0}
switchPlateProcess(j,'FDM')
thickenPart(j,changed)
assert.deepEqual(source(j,j.parts[0]),changed)
assert.deepEqual(exportPlate(j,'Resin',new Set([0])).raw,raw)
const reopened=initPlate(openProject(project(j)))
switchPlateProcess(reopened,'Resin')
assert.deepEqual(reopened.raw,join([raw,wide]))
assert.deepEqual(reopened.parts[0].solved,[[0,0,1]])
assert.deepEqual(exportPlate(reopened,'FDM').raw,join([changed,wide]))
const restored=initPlate(openProject(project(reopened)))
switchPlateProcess(restored,'FDM')
assert.deepEqual(restored.raw,join([changed,wide]))
replacePart(restored,'Repaired',thin,true)
switchPlateProcess(restored,'Resin')
assert.deepEqual(restored.raw,join([raw,wide]))
scaleParts(restored,[0],2)
switchPlateProcess(restored,'FDM')
assert.deepEqual(restored.raw,join([thin.map(x=>x*2),wide]))
replacePart(restored,'Replacement',wide)
assert.equal(restored.parts[0].alternateRaw,undefined)
console.log('Thin wall detection and growth, isolated changes, process export, two-way project reload, scaling and replacement passed')
