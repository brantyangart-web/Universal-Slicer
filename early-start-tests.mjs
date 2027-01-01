import assert from 'node:assert/strict'
import {ConeGeometry,BoxGeometry,Matrix4} from 'three'
import {initPlate} from './plate.mjs'
import {newJob,triangles,index,join,project,openProject} from './geometry.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {earlyStarts} from './early-starts.mjs'
import {grow} from './fdm-plan.mjs'
import {updateProfileNumber} from './transfer-setting.mjs'
import {forestMesh,treeSettings,needsRebuild} from './fdm-mesh.mjs'
import {footprint} from './fdm-stability.mjs'
import {seatHeight} from './fdm-clearance.mjs'
function cone(x=0,z=5,r=6,h=12){
 return triangles(new ConeGeometry(r,h,32).rotateX(-Math.PI/2).translate(x,0,z+h/2))
}
function setup(raw,nozzle=.2,layer=.1,gap=1,options={}){
 const j=initPlate(newJob('Spike',raw,5))
 j.mode='FDM';j.settings.FDM.layer=layer
 updateProfileNumber(j,'nozzle',nozzle)
 j.settings.FDM.tip=1.5*nozzle
 j.settings.FDM.gap=gap
 j.treeOptions=options
 return j
}
const raw=cone(),early=f=>f.tips.filter(t=>t.early),g=index(raw)
for(const nozzle of [.2,.4])for(const layer of [.08,.1])for(const gap of [1,0,-1]){
 const j=setup(raw,nozzle,layer,gap)
 const {forest:f}=routeAuto(j,raw)
 assert(early(f).length>=2)
 assert(footprint(f.tips.map(t=>t.p)).width>.2)
 const base=Math.min(...f.tips.map(t=>t.p[2]))
 assert(Math.min(...early(f).map(t=>t.p[2]))-base<(nozzle===.2?.5:1))
 const pads=f.parts.filter(p=>p.kind==='tip'||p.kind==='stick')
 for(const [i,t] of f.tips.entries())if(t.early){
  const end=pads[i].rows.at(-1)
  assert(t.solo&&t.anchor&&t.contact===(gap<=0))
  assert.equal(end[3],j.settings.FDM.tip)
  assert(Math.abs(t.seat-end[2]-gap*layer)<1e-6)
  assert(Math.abs(seatHeight(g,[end[0],end[1],t.seat-.25,...end.slice(3)],t.p[2]+.01)-t.seat)<1e-5)
 }
 if(gap>0)assert(!g.boundsTree.intersectsGeometry(index(forestMesh(f)),new Matrix4()))
 const loaded=initPlate(openProject(project(j)))
 assert(!needsRebuild(loaded))
 assert.deepEqual(forestMesh(loaded.forest),forestMesh(f))
 const rebuild=grow(raw,loaded,{action:'rebuild'})
 assert.equal(early(rebuild).length,early(f).length)
 updateProfileNumber(j,'gap',2,()=>g)
 for(const t of early(j.forest))assert(Math.abs(t.seat-t.top-2*layer)<1e-5)
 const id=f.tips.findIndex(t=>t.early)
 loaded.forest=grow(raw,loaded,{action:'delete',id})
 assert.equal(early(grow(raw,loaded,{action:'rebuild'})).length,early(f).length-1)
}
for(const layer of [.08,.1]){
 const f=routeAuto(setup(raw,.2,layer),raw).forest
 for(const height of [2.5,5.25]){
  const band=early(f).filter(t=>Math.abs(t.p[2]-5-height)<1.15)
  console.log('Cone',layer,height,band.map(t=>t.p.map(x=>+x.toFixed(2))))
  assert(band.length>=3)
  assert(footprint(band.map(t=>t.p)).width>height*.4)
 }
}
const off=setup(raw,.2,.1,1,{earlyStarts:false})
assert.equal(routeAuto(off,raw).forest.tips.length,1)
const multi=join([cone(-10,5),cone(10,8)])
const both=routeAuto(setup(multi),multi).forest
for(const side of [-1,1])assert(early(both).filter(t=>t.p[0]*side>0).length>=2)
const flat=triangles(new BoxGeometry(8,8,2).translate(0,0,6))
assert.equal(early(routeAuto(setup(flat),flat).forest).length,0)
const onBed=join([cone(10,4),triangles(new BoxGeometry(10,8,2).translate(-5,0,1))])
const raised=routeAuto(setup(onBed),onBed).forest
assert(early(raised).length>=2&&early(raised).every(t=>t.p[0]>8))
const plate=setup(raw,.2,.1,1,{plateOnly:true})
assert(early(routeAuto(plate,raw).forest).length>=2)
const seed=[0,0,5,null,true]
assert.equal(earlyStarts(g,[seed],treeSettings(plate),[],[[0,0,5]],[seed]).length,0)
console.log('Sharp island starts, spread, signed gaps, flat and seated parts, separate heights, project reload, rebuild, deletion and opt-out passed')
