import assert from 'node:assert/strict'
import {BoxGeometry,PlaneGeometry,Vector3} from 'three'
import {triangles,newJob,project,openProject,makePost,join,meshGeometry,world} from './geometry.mjs'
import {grid,engine} from './slice.mjs'
import {hollowLayer,measuredLayer,chamberSections} from './hollow-layer.mjs'
import {traceOverhangs,traceSession} from './trace.mjs'
import {cleanFragments,processMesh,prepareHollow} from './mesh-process.mjs'
import {scalePart} from './scale.mjs'
import {initPlate,source,activate,originalFrame,addModels,replacePart} from './plate.mjs'
import {switchProcess,exportPlate} from './processes.mjs'

const cube=(s,x=0,z=10)=>triangles(new BoxGeometry(s,s,s).translate(x,0,z))
const original=cube(16),copy=original.slice(),opts={rim:true,interior:true,spacing:3,rimSpacing:2.2,angle:40,area:24}
const r=traceOverhangs(original,opts)
assert.equal(r.patches,1)
assert(r.rimCount>=24&&r.interiorCount>8&&!r.limited)
assert(r.tips.every(p=>p[2]===2))
assert(r.tips.slice(0,r.rimCount).every(([x,y])=>Math.max(Math.abs(x),Math.abs(y))>7))
assert.equal(traceOverhangs(original,{...opts,area:300}).tips.length,0)
assert.equal(traceOverhangs(original,{...opts,rim:false}).tips.length,r.interiorCount)
assert.equal(traceOverhangs(original,{...opts,interior:false}).tips.length,r.rimCount)
assert.equal(traceOverhangs(original,opts,[{tip:r.tips[0]}]).tips.length,r.tips.length-1)
const trace=traceSession(original)
for(const updates of [{},{angle:25},{rimSpacing:3},{spacing:1.8},{area:300},{area:32},{interior:false},{rim:false},{spacing:1.2},{rimSpacing:.7},{}]){
 const optsNow={...opts,...updates}
 assert.deepEqual(trace(optsNow),traceOverhangs(original,optsNow))
}
console.log('Live overhang distributions match a fresh trace after density, slope and threshold edits')
const slope=triangles(new PlaneGeometry(12,10).rotateX(Math.PI).rotateY(.55).translate(0,0,12))
assert(traceOverhangs(slope,opts).tips.length>10)
assert.equal(traceOverhangs(slope,{...opts,angle:70}).tips.length,0)
console.log('Overhang angle, rim and interior controls, area threshold and existing contacts passed')
for(const layer of [.05,.08,.1]){
 const arrays=[original,cube(2,11)],layout=grid(arrays,layer,.05),{section}=engine(arrays,layout)
 const sample=(z,wall)=>hollowLayer(section,layout,Math.floor(z/layer),{wall,bottom:2,top:18})
 const cross=sample(10,2),colors=new Set(new Uint32Array(cross.pixels.buffer))
 for(const col of [0xff38c0fc,0xff822e50,0xffffbdde,0xffecd999])assert(colors.has(col))
 assert(Math.abs(cross.cavity-144)<3)
 assert(Math.abs(cross.solid+cross.cavity-256)<2)
 assert.equal(sample(3,2).cavity,0)
 assert.equal(sample(17,2).cavity,0)
 assert(sample(10,1).cavity>cross.cavity)
 assert.deepEqual(original,copy)
}
console.log('Gold wall, purple chamber, edge, support color, cap, layer height and source preservation passed')
const target=join([original,cube(.5,12),cube(.5,14)])
const island={contact:[12,0,9.75],pose:newJob('box',original,2).pose,layer:.1,pitch:.1,region:{point:[12,0,9.8],runs:[0,-3,3]}}
const single=await processMesh(target,'island',island)
assert.deepEqual(single.raw,join([original,cube(.5,14)]))
assert.deepEqual(single.removed,cube(.5,12))
await assert.rejects(processMesh(target,'island',{...island,contact:[15,0,0]}),/Surface changed/)
const detail={...island,contact:[0,0,2],region:{point:[0,0,2.05],runs:[0,-2,2]}}
const trimmed=await processMesh(original,'island',detail)
assert(trimmed.trim&&trimmed.removed.length&&trimmed.raw.length>original.length)
await assert.rejects(processMesh(original,'island',{...detail,region:{...detail.region,runs:[0,-30,30]}}),/Too large/)
const loose=cleanFragments(join([original,original.subarray(0,9),cube(.5,12),cube(.5,8)]),1)
assert.equal(loose.count,1);assert.equal(loose.duplicates,1);assert.equal(loose.raw.length,216)
const two=join([cube(12),cube(5,12)]),settings={wall:1.5,pitch:.25,chamber:20}
const session=await prepareHollow(two,settings)
try{
 const {plan,solidVolume}=session.preview()
 assert(Math.abs(solidVolume-(12**3+5**3))<.001)
 const {parts}=plan
 assert.equal(parts.length,2)
 assert(parts[0].volume>700&&parts[1].volume<10)
 const layout=grid([two],.05,.055),{section}=engine([two],layout)
 const labels=chamberSections(plan,layout),index=200
 const cut=s=>measuredLayer(section(index),layout,labels(index),parts,s)
 const initial=cut(settings)
 assert(initial.filled>3&&initial.cavity>79)
 assert(new Uint32Array(initial.pixels.buffer).includes(0xff8651ff))
 assert.equal(cut({...settings,chamber:parts[1].volume}).filled,0)
 assert.equal(cut({...settings,chamber:3000}).cavity,0)
 assert.throws(()=>session.apply({...settings,chamber:3000}),/All cavities/)
 const overridden={...settings,choices:{0:false,1:true}}
 const small=cut(overridden)
 assert(small.filled>79&&small.cavity<5)
 const actual=session.apply(overridden)
 assert.equal(actual.sealed,1)
 assert(Math.abs(actual.volume-parts[1].volume)<.0001)
 const real=engine([actual.raw],layout).section(index).mask
 for(let i=0;i<real.length;i++)if(labels(index)[i])assert.equal(real[i],Number(labels(index)[i]===1))
 console.log('2D layer fill labels, manual choices, all-solid guard and saved geometry agree')
}finally{session.dispose()}
const keepBoth=await processMesh(two,'hollow',{...settings,chamber:0})
assert.equal(keepBoth.sealed,2)
const shell=await processMesh(two,'hollow',settings)
assert.equal(shell.sealed,1);assert.equal(shell.filled,1);assert(Math.abs(shell.volume-729)<20)
const hole={normal:[0,0,-1],point:[0,0,4],depth:0,diameter:2}
const drilled=await processMesh(shell.raw,'holes',{holes:[hole]})
assert.equal(drilled.sealed,0);assert(drilled.innerFaces>0);assert(drilled.paths[0].intoGap);assert(drilled.paths[0].reach<2.5)
const blind=await processMesh(shell.raw,'holes',{holes:[{...hole,depth:.7}]})
assert.equal(blind.sealed,1);assert(!blind.paths[0].intoGap)
assert.equal(blind.paths[0].connected,false)
assert.equal(drilled.paths[0].connected,true)
assert.equal(drilled.paths[0].status,'open')
assert.equal(blind.paths[0].status,'blind')
{
 const {SphereGeometry,Matrix4}=await import('three')
 const {index}=await import('./geometry.mjs')
 const {drillPath}=await import('./drill-path.mjs')
 function inward(g){
  const a=triangles(g)
  for(let i=0;i<a.length;i+=9)for(let k=i;k<i+3;k++)[a[k],a[k+6]]=[a[k+6],a[k]]
  return a
 }
 const outer=cube(12),ball=inward(new SphereGeometry(4,48,32).translate(1,0,10))
 const curved=join([outer,ball]),innerFaces=ball.length/9
 const bore={...hole,diameter:3}
 const automatic=await processMesh(curved,'holes',{holes:[bore],innerFaces})
 const p=automatic.paths[0]
 assert.equal(automatic.sealed,0)
 assert(p.connected&&p.status==='open'&&p.reach>p.thickness+.75)
 const short=await processMesh(curved,'holes',{holes:[{...bore,depth:p.thickness+.35}],innerFaces})
 assert.equal(short.paths[0].status,'partial')
 const pose=new Matrix4().makeRotationY(.7).setPosition(15,-10,30)
 const point=new Vector3().fromArray(bore.point).applyMatrix4(pose).toArray()
 const normal=new Vector3().fromArray(bore.normal).transformDirection(pose).toArray()
 const tangent=new Vector3().fromArray(p.tangent).transformDirection(pose).toArray()
 const live=drillPath(index(world(curved,pose.toArray())),{...bore,point,normal,tangent},i=>i>=12)
 assert(Math.abs(live.reach-p.reach)<1e-4&&live.status===p.status)
 const narrow=join([outer,inward(new BoxGeometry(8,8,.16).translate(0,0,7))])
 const pair=await processMesh(narrow,'holes',{holes:[bore,{...hole,point:[-2.5,2,4],depth:.8}],innerFaces:12})
 assert.deepEqual(pair.paths.map(h=>h.status),['open','blind'])
 assert.deepEqual(pair.paths.map(h=>h.connected),[true,false])
 assert(pair.paths[0].reach<pair.paths[0].far)
 assert.equal(drillPath(index(narrow),{...hole,depth:4},i=>i>=12).status,'far')
 assert.equal(drillPath(index(outer),hole).status,'through')
 console.log('Curved wall, short bore, rotated placement, two holes, thin cavity and far-wall warnings passed')
}
{
 const {drillDraft}=await import('./drill-draft.mjs')
 const draft=drillDraft()
 const markers=[1,2,3].map(diameter=>({...hole,diameter}))
 markers.forEach(h=>draft.add(h))
 draft.select(1)
 const gesture={}
 for(const depth of [1,1.1,1.2,1.3])draft.edit({...draft.holes[1],depth},gesture)
 assert.equal(draft.holes[1].depth,1.3)
 draft.undo();assert.deepEqual(draft.holes,markers)
 draft.undo(true);assert.equal(draft.holes[1].depth,1.3)
 draft.remove(0);assert.equal(draft.selected,0)
 draft.remove(0);assert.equal(draft.selected,-1)
 assert.deepEqual(draft.holes,[markers[2]])
 draft.undo();assert.equal(draft.selected,0)
 assert.equal(draft.holes[0].depth,1.3)
 draft.clear();assert.equal(draft.holes.length,0);assert(!draft.canRedo)
 draft.undo();assert.equal(draft.holes.length,2)
 draft.reset();assert.equal(draft.holes.length,0);assert(!draft.canUndo&&!draft.canRedo)
 console.log('Batch hole edits, scrub undo, deletion, redo, clear and reset passed')
}
const rebuilt=await processMesh(keepBoth.raw,'rebuild',settings)
const rebuiltShell=await processMesh(rebuilt.raw,'hollow',settings)
assert.equal(rebuiltShell.sealed,1)
await assert.rejects(processMesh(original.subarray(9),'hollow',settings),/Rebuild solid/)
console.log('Floating fragments, duplicates, chamber cutoff, solid rebuild, automatic and blind bores passed')
const j=initPlate(newJob('Test',cube(16,-8),4))
addModels(j,[{name:'Other',raw:cube(6)}])
j.posts.push({...makePost(j,[14,0,4]),owner:1})
const other=structuredClone(j.parts[1].pose),otherRaw=source(j,j.parts[1]).slice(),otherPost=j.posts[0]
activate(j,0)
j.posts.push({...makePost(j,[-8,0,4]),owner:0})
switchProcess(j,'FDM')
j.posts.push({...makePost(j,[-8,0,4]),owner:0})
j.raft={};j.review={};j.parts[0].shellInfo={sealed:1,wall:1.5}
scalePart(j,1.5)
assert.equal(j.parts[0].shellInfo.wall,2.25)
assert.equal(j.posts.length,1);assert.equal(j.posts[0],otherPost)
assert(!j.review&&!j.raft&&!j.forest)
assert.deepEqual(j.parts[1].pose,other);assert.deepEqual(source(j,j.parts[1]),otherRaw)
assert.deepEqual(originalFrame(j)[0],cube(16,-8))
const saved=initPlate(openProject(project(j)))
assert.equal(exportPlate(saved,'Resin').parts[0].shellInfo.sealed,1)
switchProcess(saved,'Resin')
assert.equal(saved.posts.length,1)
replacePart(saved,'Revision',cube(16,-8))
assert(!saved.parts[0].shellInfo)
const bounds=meshGeometry(world(source(saved,saved.parts[0]),saved.pose)).boundingBox
assert.equal(bounds.min.z,4);assert.equal(bounds.max.z,28)
assert.equal(bounds.getCenter(new Vector3()).x,-8)
console.log('Dual-profile scale, independent supports, source frame, sealed metadata and revision reload passed')


import {prepareDecimation} from './decimate.mjs'
import {applyDecimation} from './decimate-output.mjs'
import {SphereGeometry} from 'three'
const ball=triangles(new SphereGeometry(6,64,48)),sourceBall=ball.slice()
const dec=await prepareDecimation(ball)
assert(dec.vertices<ball.length/3)
assert.deepEqual(applyDecimation(ball,dec.preview(100).indices),ball)
const reduced25=dec.preview(25)
assert(reduced25.faces<=dec.faces*.26&&reduced25.faces>=dec.faces*.24)
dec.preview(10);dec.preview(70)
assert.deepEqual(dec.preview(25),reduced25)
assert.deepEqual(ball,sourceBall)
assert.throws(()=>dec.preview(0))
const small=applyDecimation(ball,reduced25.indices)
assert.equal((await processMesh(small,'hollow',settings)).sealed,1)
const fine=await processMesh(original,'rebuild',{pitch:.05})
assert.equal(fine.step,.05)
assert.equal(fine.ambiguous,0)
assert(meshGeometry(fine.raw).boundingBox.getSize(new Vector3()).distanceTo(new Vector3(16,16,16))<.01)
assert.equal((await processMesh(fine.raw,'hollow',settings)).sealed,1)
console.log('Exact 0.05 mm grid beyond old budget, decimation history, 100% source and manifold checks passed')


{
 const {Matrix4}=await import('three')
 const block=(x,w,h)=>triangles(new BoxGeometry(w,h,h).translate(x,0,10))
 const input=join([block(0,12,12),block(8,6,3),block(13,6,6),block(23,5,5)])
 const pose=new Matrix4().makeRotationZ(.63).setPosition(40,-20,2).toArray()
 const cut={id:0,polygon:[[7,-5],[8,-5],[8,5],[7,5]],frame:pose,pose,length:25}
 const s=await prepareHollow(input,{pitch:.25,wall:1,pose})
 try{
  const initial=s.preview().plan
  assert.equal(initial.parts.length,2)
  const before=initial.parts[0].volume
  const limited=s.preview([{...cut,ceiling:12}]).plan
  assert(limited.trims[0].volume>0&&limited.trims[0].volume<3)
  const edited=s.preview([cut]).plan
  assert.equal(edited.parts[1].volume,initial.parts[1].volume)
  assert.equal(edited.trims.length,1)
  const delta=edited.trims[0].volume
  assert(delta>60&&delta<80)
  assert(Math.abs(edited.parts[0].volume+delta-before)<1e-6)
  // Incremental stroke on another chamber must keep the first body's WASM
  // handle live, including after a rejected stroke and an undo.
  const second={...cut,id:1,polygon:[[23,-4],[24,-4],[24,4],[23,4]]}
  const both=s.preview(structuredClone([cut,second])).plan
  assert.equal(both.parts[0].volume,edited.parts[0].volume)
  assert(both.parts[1].volume<edited.parts[1].volume)
  assert.throws(()=>s.preview([cut,second,second]),/missed/)
  assert.deepEqual(s.preview([cut,second]).plan.parts,both.parts)
  assert.deepEqual(s.preview([cut]).plan.parts,edited.parts)
  assert.equal(s.preview([]).plan.parts[0].volume,before)
  assert.deepEqual(s.preview([cut,second]).plan.parts,both.parts)
  const replay=s.preview([{...cut,polygon:cut.polygon.slice().reverse()}]).plan
  assert(Math.abs(replay.parts[0].volume-edited.parts[0].volume)<1e-5)
  assert.throws(()=>s.preview([{...cut,polygon:[[40,0],[42,0],[42,2]]}]),/missed/)
  assert.throws(()=>s.preview([{...cut,polygon:[[-50,-50],[50,-50],[50,50],[-50,50]]}]),/whole chamber/)
  const batched=s.apply({chamber:0,cuts:[cut,cut,second]})
  assert(Math.abs(batched.volume-both.parts.reduce((v,x)=>v+x.volume,0))<.001)
  const actual=s.apply({chamber:0})
  assert.equal(actual.sealed,2)
  assert(Math.abs(actual.volume-edited.parts.reduce((v,x)=>v+x.volume,0))<.001)
  const source=world(input,pose),layout=grid([source],.05,.055),i=240
  const ids=chamberSections(replay,layout)(i)
  const measured=measuredLayer(engine([source],layout).section(i),layout,ids,replay.parts,{chamber:0})
  assert(measured.filled>15&&measured.filled<24)
  const result=engine([world(actual.raw,pose)],layout).section(i).mask
  let mismatches=0
  for(let k=0;k<ids.length;k++)if(ids[k]&&result[k]!==Number(ids[k]>2))mismatches++
  assert(mismatches<=2,'Cross section disagrees with committed lasso at '+mismatches+' pixels')
  console.log('Pocket lasso, rotated pose, cut ceiling, second cavity, undo, invalid outlines, 2D and final mesh passed')
 }finally{s.dispose()}
}



{
 const {index,ray,relation,audit,postShapes}=await import('./geometry.mjs')
 const {intersecting}=await import('./edits.mjs')
 const {workingJob}=await import('./models.mjs')
 const {assembled}=await import('./plate.mjs')
 const {obstruction}=await import('./solids.mjs')
 const {contactMetrics}=await import('./print-check.mjs')
 const closed=await processMesh(cube(12),'hollow',{pitch:.25,wall:1,chamber:0})
 const vented=await processMesh(closed.raw,'holes',{holes:[hole],innerFaces:closed.innerFaces})
 assert(vented.innerFaces>0&&vented.sealed===0)
 const again=await processMesh(vented.raw,'holes',{holes:[{...hole,point:[-3,0,4]}],innerFaces:vented.innerFaces})
 assert(again.paths[0].connected&&again.paths[0].status==='open')
 for(const model of [closed,vented,again,{raw:closed.raw}]){
  const g=index(model.raw),job=initPlate(newJob('Hollow',model.raw,4))
  if(model.innerFaces)job.parts[0].shellInfo={wall:1,sealed:model.sealed,innerFaces:model.innerFaces}
  const hit=(x,z)=>ray(g,[x,0,10],[0,0,z]).point.toArray()
  const p=makePost(job,hit(3,1),hit(3,-1))
  p.owner=0;p.high[0]=p.low[0]=4.95
  job.posts=[p]
  const links=relation(job)
  assert.match(obstruction(g,postShapes(job,p,links)),/intersects/)
  const errors=audit(job,g)
  assert.equal(errors.size,0)
  assert.deepEqual(contactMetrics(job,g,errors,links).tight,[])
  assert.equal(intersecting(job,g,errors).size,0)
  const back=initPlate(openProject(project(job)))
  assert.equal(audit(workingJob(back),index(assembled(back))).size,0)
  const shaft=structuredClone(p)
  shaft.low[0]=shaft.high[0]=5.96
  const warn=audit(job,g,[shaft])
  assert.match(warn.get(shaft.id),/intersects/)
  assert(intersecting(job,g,warn).has(shaft.id))
  const detached={...p,tip:[3,0,10]}
  assert.equal(audit(job,g,[detached]).get(p.id),'Contact off surface')
  assert.match(audit(job,g,[makePost(job,p.tip)]).values().next().value,/intersects/)
  const mixed=makePost(job,p.tip,[3,0,4])
  assert.match(audit(job,g,[mixed]).get(mixed.id),/intersects/)
  const stick={...makePost(job,hit(4.96,1),hit(4.96,-1)),stick:true}
  assert.match(obstruction(g,postShapes(job,stick,links)),/intersects/)
  assert.equal(audit(job,g,[stick]).size,0)
  if(model===vented){
   const bore=structuredClone(p)
   bore.low[0]=bore.high[0]=.95;bore.low[2]=4.7
   assert.match(audit(job,g,[bore]).get(p.id),/intersects/)
  }
  assert(audit({...job,mode:'FDM'},g).size)
 }
 const multi=initPlate(newJob('Other',cube(12),4))
 addModels(multi,[{name:'Hollow',raw:vented.raw}])
 multi.parts[1].shellInfo={wall:1,sealed:0,innerFaces:vented.innerFaces}
 const plate=index(assembled(multi)),offset=multi.pose[12]
 const point=z=>ray(plate,[offset+3,0,10],[0,0,z]).point.toArray()
 const p=makePost(multi,point(1),point(-1))
 p.owner=1;p.low[0]=p.high[0]=offset+4.95
 multi.posts=[p]
 assert.equal(audit(multi,plate).size,0)
 assert.equal(audit(workingJob(multi),index(world(vented.raw,multi.pose))).size,0)
 multi.parts[0].pose[12]=offset+11.15
 assert.match(audit(multi,index(assembled(multi))).get(p.id),/intersects/)
 console.log('Interior bridges and sticks, sealed STL, drain holes, external walls, FDM, saved projects and multi-part audit passed')
}
