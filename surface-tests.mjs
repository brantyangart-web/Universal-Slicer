import assert from 'node:assert/strict'
import * as T from 'three'
import {SurfaceBrush,routePaint} from './surface.mjs'
import {newJob,triangles,index,join,ray,audit} from './geometry.mjs'
import {initPlate,addModels,assembled} from './plate.mjs'

const box=(w,d,h,x,y,z)=>triangles(new T.BoxGeometry(w,d,h).translate(x,y,z))
const clip=new T.Plane(new T.Vector3(0,0,-1),100)
function fixture(raw,settings={}){
 const j=initPlate(newJob('test',raw,5)),g=index(raw)
 const brush=new SurfaceBrush(g,j.parts[0],settings)
 const hit=(x,y)=>ray(g,[x,y,0],[0,0,1])
 function dab(x,y,erase=false,plane=clip){
  const h=hit(x,y),stroke=brush.start(h,erase,plane)
  assert(brush.sample(stroke,h))
  return stroke
 }
 return {j,g,brush,hit,dab}
}
const sole=box(18,16,1,0,0,5.5)
const {brush,j,g,dab,hit}=fixture(sole)
const stroke=dab(0,0)
let tips=brush.layout([]).tips
function checkGaps(points,d,tolerance=.08){
 for(const [i,p] of points.entries()){
  const gap=new T.Vector3(...p).distanceTo(new T.Vector3(...points[(i+1)%points.length]))
  assert(Math.abs(gap/d-1)<tolerance,'irregular gap '+gap+' at '+i)
 }
}
assert.equal(tips.length,16,'a circular stroke well inside a face has its own rim and center')
checkGaps(tips.slice(0,-1),1.2)
assert.deepEqual(tips.at(-1),[0,0,5])
for(let x=.5;x<=5;x+=.5)brush.sample(stroke,hit(x,0))
dab(2,0)
tips=brush.layout([]).tips
assert(tips.length>16)
const rimSize=brush.layout([]).rimCount
checkGaps(tips.slice(0,rimSize),1.2)
for(const [i,a] of tips.entries()){
 assert(Math.abs(a[2]-5)<1e-6)
 for(const b of tips.slice(i+1))assert(new T.Vector3(...a).distanceTo(new T.Vector3(...b))>=(i<rimSize?1.1:2.4)-1e-6)
}
assert.equal(brush.layout(tips.map(tip=>({tip}))).tips.length,0,'do not double up')
dab(0,0,true)
assert(brush.layout([]).tips.every(([x,y])=>Math.hypot(x,y)>3))
brush.undo();assert.deepEqual(brush.layout([]).tips,tips)
brush.undo(true);assert(brush.layout([]).tips.length<tips.length)
brush.undo()
brush.spacing=1.4;brush.rebuild()
assert(brush.layout([]).tips.length>tips.length)
const result=routePaint(sole,j,tips)
assert.equal(result.skipped,0)
assert.deepEqual(result.added.map(p=>p.tip),tips)
assert(result.added.every(p=>p.owner===0&&p.reason==='Surface'&&p.manual))
assert.equal(audit({...j,posts:result.added},g).size,0)
j.mode='FDM'
const fdm=routePaint(sole,j,tips)
assert.equal(fdm.added.length,tips.length)
assert.equal(audit({...j,posts:fdm.added},g).size,0)

// A flat sole ending at an upward 32-degree bevel.
const left=triangles(new T.PlaneGeometry(8,10).rotateX(Math.PI).translate(-4,0,5))
const right=triangles(new T.PlaneGeometry(8,10).rotateX(Math.PI).translate(4,0,0)
 .rotateY(-32*Math.PI/180).translate(0,0,5))
const slope=fixture(join([left,right]))
const s=slope.dab(-.5,0)
assert(!slope.brush.accepts(slope.hit(1,0),s))
slope.brush.sample(s,slope.hit(3,0))
assert(slope.brush.cells.every(c=>c.point.x<=0))
slope.brush.angle=40;slope.brush.rebuild()
assert(slope.brush.cells.some(c=>c.point.x>3))
assert(slope.brush.accepts(slope.hit(1,0),s))
slope.brush.angle=5;slope.brush.rebuild()
assert(slope.brush.cells.every(c=>c.point.x<=0))
assert(!slope.brush.accepts({...slope.hit(-1,0),face:{normal:new T.Vector3(0,0,1)}},s))
const tilted=slope.dab(2,0)
assert(slope.brush.accepts(slope.hit(1,0),tilted))
assert(slope.brush.cells.some(c=>c.point.x>1))
const edge=fixture(join([box(6,10,1,-3,0,5.5),box(6,10,1,3,0,6.5)]))
edge.dab(-.4,0)
assert(edge.brush.cells.every(c=>c.point.x<=0),'no step onto the next parallel sheet')
const cut=fixture(sole)
cut.dab(-.25,0,false,new T.Plane(new T.Vector3(-1,0,0),0))
assert(cut.brush.cells.every(c=>c.point.x<=0))
const multi=initPlate(newJob('sole',sole,5))
addModels(multi,[{name:'other',raw:sole}])
const raw=assembled(multi),meshes=index(raw)
const activeBrush=new SurfaceBrush(meshes,multi.parts[1])
assert(!activeBrush.accepts(ray(meshes,[0,0,0],[0,0,1])))
assert(activeBrush.accepts(ray(meshes,[28,0,0],[0,0,1])))
const second=routePaint(raw,multi,[[28,0,multi.supportLift]])
assert.equal(second.added[0].owner,1)
const slot=join([box(.17,1,1,0,0,10.5),box(5,8,11,2.67,0,5.5),box(5,8,11,-2.67,0,5.5)])
const blocked=routePaint(slot,initPlate(newJob('slot',slot,0)),[[0,0,10]])
assert.equal(blocked.skipped,1)
assert.equal(blocked.added.length,0)
// The outline stops with the visible paint, including at a layer cut.
assert(brush.layout([]).rimCount>0)
const clipped=cut.brush.layout([])
assert(clipped.rimCount>5&&clipped.tips.every(p=>p[0]<=0))
assert(clipped.tips.filter(p=>Math.abs(p[0])<.35).length>=3)
const distribution=segments=>{
 const f=fixture(triangles(new T.BoxGeometry(14,10,1,...segments).translate(0,0,5.5)),{diameter:20})
 f.dab(0,0)
 return f
}
const flat=distribution([1,1,1]),split=distribution([70,50,1])
const sorted=layout=>layout.tips.slice(0,layout.rimCount).map(p=>p.map(n=>n.toFixed(4)).join(',')).sort()
const both=flat.brush.layout([])
assert.equal(both.rimCount,38)
assert(both.interiorCount>0)
assert.deepEqual(sorted(both),sorted(split.brush.layout([])))
const border=both.tips.slice(0,both.rimCount),fill=both.tips.slice(both.rimCount)
for(const [x,y,z] of border){
 assert(Math.abs(Math.min(7-Math.abs(x),5-Math.abs(y))-.22)<.08)
 assert.equal(z,5)
}
for(const x of [-6.78,6.78])for(const y of [-4.78,4.78]){
 assert(border.some(p=>Math.hypot(x-p[0],y-p[1])<.68),'missing corner')
}
flat.brush.rim=false
assert.deepEqual(flat.brush.layout([]).tips,fill)
flat.brush.rim=true;flat.brush.interior=false
assert.deepEqual(flat.brush.layout([]).tips,border)
flat.brush.interior=true;flat.brush.rimSpacing=.8
const more=flat.brush.layout([])
assert(more.rimCount>both.rimCount)
assert.deepEqual(more.tips.slice(more.rimCount),fill)
flat.brush.spacing=1.4
const denser=flat.brush.layout([])
assert(denser.interiorCount>more.interiorCount)
assert.deepEqual(sorted(denser),sorted(more))
assert.equal(flat.brush.layout(denser.tips.map(tip=>({tip}))).tips.length,0)
flat.brush.diameter=4
flat.dab(6.7,0,true)
assert(flat.brush.layout([]).tips.every(([x,y])=>Math.hypot(x-6.7,y)>1.8))
const circle=fixture(triangles(new T.CylinderGeometry(6,6,1,100).rotateX(Math.PI/2).translate(0,0,5.5)),{diameter:16})
circle.dab(0,0)
const round=circle.brush.layout([])
assert.equal(round.rimCount,30)
const angles=round.tips.slice(0,round.rimCount).map(([x,y])=>Math.atan2(y,x)).sort((a,b)=>a-b)
angles.forEach((t,i)=>assert(Math.abs(t-(angles[i-1]??angles.at(-1)-2*Math.PI)-Math.PI/15)<.006))
// One continuous, curved surface with no edge anywhere along the stroke.
const dome=fixture(triangles(new T.SphereGeometry(10,64,40).translate(0,0,15)),{diameter:12,angle:45,interior:false})
dome.dab(0,0)
const outer=dome.brush.layout([]).tips
assert(outer.length>=28&&outer.length<=30)
checkGaps(outer,1.2)
for(const [x,y,z] of outer)assert(Math.abs(dome.hit(x,y).point.z-z)<1e-5)
dome.brush.diameter=4
dome.dab(0,0,true)
const ring=dome.brush.layout([]).tips
const hole=ring.filter(([x,y])=>Math.hypot(x,y)<3)
assert.equal(ring.length,outer.length+hole.length)
assert(hole.length>9&&hole.every(([x,y])=>Math.hypot(x,y)>2))
checkGaps(hole,1.2)
dome.brush.undo()
assert.deepEqual(dome.brush.layout([]).tips,outer)
const two=fixture(sole,{interior:false})
two.dab(-4,0);two.dab(4,0)
const separate=two.brush.layout([]).tips
assert.equal(separate.length,30)
for(const sign of [-1,1])checkGaps(separate.filter(([x])=>sign*x>0),1.2)
console.log('Curved paint, closed seam, eraser hole, overlapping and separate strokes passed')
console.log('Rim corners, subdivided faces, circular spacing, independent fill and partial erase passed')
console.log('Surface spacing, normal limit, eraser, clipped faces, model ownership, resin and FDM routing passed')
