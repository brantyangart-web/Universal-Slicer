import assert from 'node:assert/strict'
import * as T from 'three'
import {example,rover} from './demo.mjs'
import {index,newJob,triangles,join,makePost,relation,dims,audit,postShapes,supports,world,openProject,project} from './geometry.mjs'
import {route,joinRoute} from './routing.mjs'
import {generate} from './planner.mjs'
import {recordScan,visibleMarkers,markSolved,solvedCoverage,solvedPoints,checkReview} from './markers.mjs'
import {initPlate,assignOwners,moveModel,assembled,replacePart,addModels} from './plate.mjs'
import {grid,engine} from './slice.mjs'

const box=(w,d,h,x,y,z)=>triangles(new T.BoxGeometry(w,d,h).translate(x,y,z))
const ceiling=box(12,12,1,0,0,10.5)
const fixture=(...parts)=>{
 const raw=join([ceiling,...parts])
 const j=initPlate(newJob('test',raw,0))
 j.parts[0].pose=j.pose=new T.Matrix4().toArray()
 const g=index(raw)
 const p=makePost(j,[0,0,10])
 return {j,g,p}
}
const routeFor=({j,g,p},options={})=>route(j,g,p,j.posts,{thorough:true,...options})
const diagonal=fixture(box(.035,.035,.12,.32,.32,4.3))
// Regression for earlier projects with a 1.2 mm shaft.
assert.equal(audit(diagonal.j,diagonal.g,[diagonal.p]).size,0)
diagonal.j.settings.Resin.stem=1.2
assert.match(audit(diagonal.j,diagonal.g,[diagonal.p]).get(1),/Shaft/)
const safe=routeFor(diagonal)
assert(safe)
assert.equal(audit(diagonal.j,diagonal.g,[safe]).size,0)
// A 0.50 mm passage between closed walls. Only the smallest stem fits.
const slot=fixture(box(4,8,7,2.25,0,4.5),box(4,8,7,-2.25,0,4.5))
const thin=routeFor(slot)
assert(thin)
assert.equal(dims(slot.j,thin,relation(slot.j)).trunk,.4)
slot.j.settings.Resin.minStem=.65
assert.equal(routeFor(slot,{intent:'plate'}),null)
const over=routeFor(slot)
assert(over.bridge&&over.root[2]===8)
assert.equal(dims(slot.j,over,relation(slot.j)).trunk,.3)
assert.equal(slot.j.settings.Resin.minStem,.65)
slot.j.mode='FDM'
assert(dims(slot.j,thin,relation(slot.j)).trunk>=.9)
assert.equal(routeFor(slot,{intent:'plate'}),null)
// Shaft centerline is clear but the taper, elbow or flared foot hits.
for(const [name,x,z] of [['Upper taper',.22,9.32],['Elbow',.42,8.89],['Foot',.91,.1]]){
 const f=fixture(box(.04,.04,.04,x,0,z))
 Object.assign(f.j.settings.Resin,{stem:1.2,tip:.22})
 assert(audit(f.j,f.g,[f.p]).get(1)?.startsWith(name),name)
 const alternate=routeFor(f)
 assert(alternate)
 assert.equal(audit(f.j,f.g,[alternate]).size,0)
}
// A shelf below the target supports a two-ended bridge. The direct route
// to the plate is obstructed. A nearby vertical post can also carry a branch.
const shelf=fixture(box(6,6,2,0,0,4))
const bridge=routeFor(shelf)
assert(bridge.bridge&&bridge.root[2]===5)
assert.equal(postShapes(shelf.j,bridge,relation(shelf.j)).filter(p=>p.kind==='Elbow').length,2)
assert.equal(routeFor(shelf,{intent:'plate'}),null)
const tree=fixture()
tree.j.posts.push(makePost(tree.j,[2,0,10]))
assert.equal(joinRoute(tree.j,tree.g,tree.p,tree.j.posts).parent,tree.j.posts[0].id)
// Increasing the parent diameter with a branch would hit a small fin.
const fin=fixture(box(.04,.04,.1,2.435,0,4))
fin.j.posts.push(makePost(fin.j,[2,0,10]))
assert.equal(audit(fin.j,fin.g).size,0)
assert.equal(joinRoute(fin.j,fin.g,fin.p,fin.j.posts),null)
// An invalid contact, or a route inside a solid, cannot clear a marker.
const closed=fixture(box(6,6,10,0,0,5))
assert.equal(routeFor(closed),null)
const islands=join([box(6,5,1,-4,0,5.5),box(6,5,1,4,0,5.5)])
let j=initPlate(newJob('markers',islands,5))
const g=index(islands),scan=engine([islands],grid([islands],.05)).scan()
assert.equal(scan.total,2)
recordScan(j,g,scan)
const count=()=>visibleMarkers(j,relation(j),audit(j,g)).items.length
assert.equal(count(),2)
j.posts=[makePost(j,[-6,1,5])]
assignOwners(j,g)
assert.equal(count(),1,'a contact far from centroid is still on this island')
j.posts[0].tip[2]-=.4
assert.equal(count(),2)
j.posts[0].tip[2]+=.4
j=initPlate(openProject(project(j)))
assert.equal(count(),1)
moveModel(j,new T.Matrix4().makeTranslation(0,0,1).toArray())
assert.equal(visibleMarkers(j,relation(j),new Map()).items[0][2],scan.items[1][2]+1)
j.posts=[]
assert.equal(visibleMarkers(j,relation(j),new Map()).items.length,2)
{
 let task=initPlate(newJob('stack',join([islands,box(6,5,1,-4,0,8.5)]),5))
 let mesh
 const rescan=()=>{
  const a=assembled(task)
  mesh=index(a)
  recordScan(task,mesh,engine([a],grid([a],.05)).scan())
 }
 const left=()=>visibleMarkers(task,relation(task),new Map(),mesh)
 rescan()
 assert.equal(left().items.length,3)
 assert.equal(left().items[0][2].toFixed(3),'5.025')
 assert.equal(left().contacts[0][2],5,'dot must sit on the underside')
 markSolved(task,0,left().contacts[0])
 assert.deepEqual(left().ids,[1,2],'other islands and layers remain')
 task=initPlate(openProject(project(task)));checkReview(task)
 rescan()
 assert.deepEqual(left().ids,[1,2])
 const accepted=solvedCoverage(solvedPoints(task.parts[0]))
 assert.equal(engine([task.raw],grid([task.raw],.05),accepted).preview(100).count,1)
 assert.equal(engine([task.raw],grid([task.raw],.05),accepted).preview(160).count,1)
 const holes=solvedCoverage([[0,0,5]])
 assert(!holes([0,0,5.025],[0,-3,-1,0,1,3],.085,.05))
 assert(!holes([0,0,5.075],[0,0,0],.085,.05))
 moveModel(task,new T.Matrix4().makeTranslation(3.22,.12,.036).toArray())
 mesh=index(assembled(task))
 assert.equal(left().items.length,2)
 rescan()
 assert.equal(left().items.length,2)
 addModels(task,[{name:'another',raw:islands}])
 rescan()
 assert.equal(left().items.length,4)
 replacePart(task,'revised',islands)
 assert.equal(task.parts[0].solved.length,1)
 const bad=structuredClone(task)
 bad.parts[0].solved=[['bad',0,0]]
 assert.throws(()=>checkReview(bad),/Invalid solved/)
 const empty=initPlate(newJob('no face',islands,5))
 recordScan(empty,g,scan)
 const phantom=index(box(1,1,1,30,0,10))
 assert.equal(visibleMarkers(empty,relation(empty),new Map(),phantom).contacts[0],null)
 markSolved(empty,0,null)
 assert.deepEqual(visibleMarkers(empty,relation(empty),new Map(),phantom).ids,[1])
 replacePart(empty,'revision',islands)
 assert(!empty.parts[0].solved)
 const nested=join([box(6,6,1,0,0,5.5),box(5,5,1,0,0,5.51)])
 const shells=initPlate(newJob('overlapping shells',nested,5)),shellMesh=index(nested)
 recordScan(shells,shellMesh,engine([nested],grid([nested],.05)).scan())
 const exterior=visibleMarkers(shells,relation(shells),new Map(),shellMesh)
 assert.equal(exterior.contacts[0][2],5,'avoid an internal face just inside the first layer')
 console.log('Surface anchors, individual dismissals, holes, movement, multiple models and project persistence passed')
}
// Verify the emitted solids by slicing them, independent of marker visibility.
for(const job of [example(),initPlate(newJob('scout-v2',rover(true),7))]){
 const a=world(job.raw,job.pose),geom=index(a)
 const {posts}=generate(a,job)
 const done={...job,posts},arrays=[a,supports(done)]
 const result=engine(arrays,grid(arrays,.05)).scan()
 assert.equal(audit(done,geom).size,0)
 console.log(job.name,posts.length,'contacts',posts.filter(p=>p.bridge).length,'bridges',result.total,'islands')
 assert.equal(result.total,0)
}
console.log('Full-volume clearance, branch load, bridge, minimum diameter and marker tests passed')

// Always try a plate route. When allowed, then merge a suitable pair.
const shared=generate(ceiling,tree.j,undefined,'fix',[[0,0,10.025]])
assert.equal(shared.posts.at(-1).parent,tree.j.posts[0].id)
assert.equal(audit({...tree.j,posts:shared.posts},tree.g).size,0)
const direct=generate(ceiling,{...tree.j,trees:false},undefined,'fix',[[0,0,10.025]])
const latest=direct.posts.at(-1)
assert.equal(latest.parent,0)
assert(!latest.bridge&&latest.root[2]===0)
assert.equal(latest.root[0],latest.tip[0])

// One floating strip inside a channel narrower than the configured minimum.
// No bridge can approach from above the walls. Leave the marker visible
// and never insert a knowingly colliding post.
const channel=join([box(.17,1,1,0,0,10.5),box(5,8,11,2.67,0,5.5),box(5,8,11,-2.67,0,5.5)])
const tight=initPlate(newJob('impossible slot',channel,0)),geom=index(channel)
const issues=engine([channel],grid([channel],.05)).scan()
assert.equal(issues.total,1)
const blocked=generate(channel,tight,undefined,'auto')
assert.equal(blocked.unresolved,1)
assert.equal(blocked.posts.length,0)
recordScan(tight,geom,issues)
assert.equal(visibleMarkers(tight,relation(tight),new Map()).items.length,1)
const repeated=generate(channel,tight,undefined,'fix',issues.items)
assert.equal(repeated.posts.length,0)
assert.equal(repeated.unresolved,1)
markSolved(tight,0,visibleMarkers(tight,relation(tight),new Map(),geom).contacts[0])
for(const op of ['auto','repair']){
 const plan=generate(channel,tight,undefined,op)
 assert.equal(plan.unresolved,0)
 assert.equal(plan.posts.length,0)
}
console.log('Plate-first routing and skipped impossible routes passed')

// An island need only overlap one printable section of a support. Its
// representative pixel and the support's tip may be far apart.
const {coverage}=await import('./coverage.mjs')
const side=fixture()
Object.assign(side.j.settings.Resin,{stem:1.2,tip:.22})
side.j.posts.push(side.p)
let covered=coverage(side.j,audit(side.j,side.g))
const pixel=[0,0,0]
assert(covered([.52,0,5.025],pixel,.085,.05),'side of shaft')
assert(covered([1,0,.125],pixel,.085,.05),'flared foot')
assert(covered([.5,0,8.625],pixel,.085,.05),'elbow')
assert(covered([.22,0,9.525],pixel,.085,.05),'taper')
assert(!covered([.85,0,5.025],pixel,.085,.05),'nearby but separated')
assert(!covered([0,0,5.025],[0,-30,-15,0,15,30],.085,.05),'hole in the footprint')
assert(!coverage(side.j,new Map([[side.p.id,'Contact off surface']]))([0,0,5.025],pixel,.085,.05))
side.j.mode='FDM'
side.j.settings.FDM.gap=2
const data=[ceiling,supports(side.j)],layout=grid(data,.16)
const layer=Math.floor(10/.16)
assert.equal(engine(data,layout).preview(layer).count,1)
covered=coverage(side.j,audit(side.j,side.g))
assert.equal(engine(data,layout,covered).preview(layer).count,0)
tree.j.settings.Resin.joinDistance=1.5
assert.equal(generate(ceiling,tree.j,undefined,'fix',[[0,0,10.025]]).posts.at(-1).parent,0)
const bridgeJob=generate(join([ceiling,box(6,6,2,0,0,4)]),shelf.j,undefined,'fix',[[0,0,10.025]])
assert(bridgeJob.posts.at(-1).bridge,'blocked plate must fall back to a bridge')
console.log('Contact anywhere on the island, FDM separation, join radius and automatic bridge passed')

const {intersecting,withoutPosts,proposedSnap}=await import('./edits.mjs')
const cleanup=fixture(box(1,1,3,0,0,1.5))
const root=cleanup.p,child=makePost(cleanup.j,[2.5,0,10]),good=makePost(cleanup.j,[-3,0,10])
child.parent=root.id;child.fraction=.6
const loose=makePost(cleanup.j,[4,0,9])
cleanup.j.posts=[root,child,good,loose]
assignOwners(cleanup.j,cleanup.g)
const hits=intersecting(cleanup.j,cleanup.g,audit(cleanup.j,cleanup.g))
assert.deepEqual([...hits],[root.id])
const repaired=withoutPosts(cleanup.j,cleanup.g,hits)
assert.equal(repaired.recovered,1)
assert.equal(repaired.lost,0)
assert(repaired.posts.includes(good)&&repaired.posts.includes(loose))
const recovered=repaired.posts.find(p=>p.id===child.id)
assert([0,good.id].includes(recovered.parent))
assert.deepEqual(recovered.tip,child.tip)
assert.deepEqual([...audit({...cleanup.j,posts:repaired.posts},cleanup.g).keys()],[loose.id])
const {post:snap,warning}=proposedSnap(cleanup.j,cleanup.g,good,[-1,0,10],0)
assert.equal(warning,undefined)
assert.deepEqual(snap.tip,[-1,0,10])
assert.deepEqual(snap.root,good.root)
assert.deepEqual(snap.low,good.low)
assert.deepEqual(good.tip,[-3,0,10])
assert(!proposedSnap(cleanup.j,cleanup.g,good,[-1,0,10],1).post)
assert(!proposedSnap(cleanup.j,cleanup.g,root,[0,0,10],0).post)
assert(!proposedSnap(cleanup.j,cleanup.g,good,[-1,0,9],0).post)
assert(!proposedSnap(cleanup.j,cleanup.g,good,[-1,0,.2],0).post)
const {post:branchSnap,warning:branchIssue}=proposedSnap(cleanup.j,cleanup.g,child,[2,0,10],0)
assert.match(branchIssue,/Connected support/)
assert.equal(branchSnap.parent,root.id)
assert.equal(branchSnap.fraction,child.fraction)
const {post:wallSnap,warning:wallIssue}=proposedSnap(cleanup.j,cleanup.g,root,[.2,0,10],0)
assert.match(wallIssue,/intersects/)
assert.deepEqual(wallSnap.root,root.root)
assert.deepEqual(wallSnap.high,root.high)
const gapModel=join([-1.5,1.5].map(x=>box(1.6,2,1,x,0,5.5)))
const gapJob=initPlate(newJob('wall',gapModel,5))
const existing=makePost(gapJob,[-1.5,0,5])
existing.owner=0
gapJob.posts.push(existing)
const highWall=index(join([gapModel,box(.3,4,6,0,0,3)]))
const crossingSnap=proposedSnap(gapJob,highWall,existing,[1.5,0,5],0)
assert.match(crossingSnap.warning,/Upper taper intersects/)
assert.deepEqual(crossingSnap.post.high,existing.high)
assert.deepEqual(crossingSnap.post.root,existing.root)
assert.deepEqual(crossingSnap.post.tip,[1.5,0,5])
assert.deepEqual(existing.tip,[-1.5,0,5])
assert.equal(audit(gapJob,highWall,[crossingSnap.post]).get(existing.id),crossingSnap.warning)
{
 const task={...gapJob,posts:[crossingSnap.post]}
 const issues=audit(task,highWall)
 assert(!coverage(task,issues)([1.5,0,5.025],pixel,.085,.05))
 crossingSnap.post.acceptedContact=true
 assert(coverage(task,issues)([1.5,0,5.025],pixel,.085,.05))
 assert(!coverage(task,issues)([-1.5,0,1.025],pixel,.085,.05))
 assert(!coverage(task,new Map([[existing.id,'Contact off surface']]))([1.5,0,5.025],pixel,.085,.05))
}
const clearSnap=proposedSnap(gapJob,index(gapModel),existing,[1.5,0,5],0)
assert.equal(clearSnap.warning,undefined)
assert(clearSnap.post.high[2]<existing.high[2])
const tightBridge=fixture(box(10,10,9.7,0,0,4.85))
const compact=generate(join([ceiling,box(10,10,9.7,0,0,4.85)]),tightBridge.j,undefined,'fix',[[0,0,10.025]])
assert.equal(compact.posts.length,1)
assert(compact.posts[0].bridge)
assert.equal(audit({...tightBridge.j,posts:compact.posts},tightBridge.g).size,0)
console.log('Intersection cleanup, orphan recovery, pinned-root snaps and 0.3 mm bridge passed')

const {areaLimit,filterSettings}=await import('./specks.mjs')
const limit=areaLimit(filterSettings({}))
for(const [width,depth,expected] of [[.02,.04,0],[.045,.04,1],[.02,.1,1],[.035,.04,1]]){
 const data=[box(width,width,depth,.0425,.0425,5.005+depth/2)]
 const base=grid(data,.05),slicer=engine(data,base,null,limit)
 const result=slicer.scan()
 assert.equal(result.total,expected)
 assert.equal(result.ignored,1-expected)
 assert.equal(slicer.preview(100).count,expected)
 assert.equal(engine(data,base,null,0).scan().total,1)
}
const fleck=box(.02,.02,.04,.0425,.0425,5.025)
const smallJob=newJob('tiny',fleck,5.005)
assert.equal(generate(fleck,smallJob).posts.length,0)
smallJob.islandFilter={microns:35,pixels:0}
assert.equal(generate(fleck,smallJob).posts.length,1)
assert.deepEqual(openProject(project(smallJob)).islandFilter,smallJob.islandFilter)
console.log('Physical one-layer area threshold, persistence and disabled filter passed')

const {proposedStick}=await import('./stick.mjs')
const slotPair=initPlate(newJob('2 picks',join([ceiling,box(12,12,2,0,0,1)]),0))
const slotGeom=index(slotPair.raw)
{
 const job=structuredClone(slotPair),points=[[0,0,2],[0,0,10]]
 Object.assign(job.settings.Resin,{minStem:1,stem:3,scale:3})
 for(const [input,expected] of [[undefined,.3],[.2,.2],[.1,.1],[.08,.1],[.55,.55]]){
  const {post,error}=proposedStick(job,slotGeom,points,input)
  assert.equal(error,undefined)
  const draft={...job,posts:[post]}
  const shapes=postShapes(draft,post,relation(draft))
  for(const end of shapes.slice(0,2)){
   assert.equal(end.r0*2,expected)
   assert.equal(end.r1*2,Math.min(.15,expected))
  }
  const mesh=supports(draft)
  assert(Math.abs(Math.max(...mesh.filter((_,i)=>i%3===0))*2-expected)<1e-6)
  const reopened=initPlate(openProject(project(draft)))
  Object.assign(reopened.settings.Resin,{minStem:2,stem:4,scale:1})
  assert.deepEqual(supports(reopened),mesh)
 }
 const custom=proposedStick(job,slotGeom,points,.2).post
 job.mode='FDM'
 Object.assign(job.settings.FDM,{minStem:1,stem:3,scale:2})
 assert.equal(dims(job,custom,relation(job)).trunk,.4)
 job.settings.FDM.nozzle=.2
 assert.equal(dims(job,custom,relation(job)).trunk,.3)
 const thin=proposedStick(job,slotGeom,points,.2).post
 assert.equal(dims(job,thin,relation(job)).trunk,.2)
 job.mode='Resin'
 assert.equal(dims(job,custom,relation(job)).trunk,.2)
}
console.log('Independent stick defaults, minimum, nozzle width, exported diameter and project reload passed')
for(const mode of ['Resin','FDM']){
 slotPair.mode=mode
 const points=[[1,0,10],[-1,0,2]]
 const request=proposedStick(slotPair,slotGeom,points)
 assert.equal(request.error,undefined)
 const {post}=request
 assert.deepEqual(proposedStick(slotPair,slotGeom,points.slice().reverse()).post,post)
 assert.deepEqual(post.tip,points[0]);assert.deepEqual(post.root,points[1])
 assert.equal(slotPair.posts.length,0)
 const parts=postShapes(slotPair,post,relation(slotPair))
 assert.equal(parts.filter(s=>s.kind==='Stick').length,2)
 assert(!parts.some(s=>s.kind==='Shaft'||s.kind==='Foot'||s.kind==='Elbow'))
 const draft={...slotPair,posts:[post],next:2},out=supports(draft)
 assert.deepEqual(supports(initPlate(openProject(project(draft)))),out)
 const edges=new Map()
 for(let i=0;i<out.length;i+=9){
  const verts=[0,3,6].map(k=>out.slice(i+k,i+k+3).join(','))
  for(let k=0;k<3;k++){
   const e=[verts[k],verts[(k+1)%3]].sort().join('|')
   edges.set(e,(edges.get(e)||0)+1)
  }
 }
 assert([...edges.values()].every(n=>n===2),'stick mesh must close without internal caps')
 const z=out.filter((_,i)=>i%3===2)
 if(mode==='Resin')assert(Math.min(...z)<2&&Math.max(...z)>10)
 else assert(Math.max(...z)<=10-slotPair.settings.FDM.layer*slotPair.settings.FDM.gap+.0001)
}
slotPair.mode='Resin'
const obstruction=index(join([slotPair.raw,box(6,6,1,0,0,5)]))
const crossing=proposedStick(slotPair,obstruction,[[0,0,2],[0,0,10]])
assert.match(crossing.warning,/intersects/)
assert.equal(crossing.error,undefined)
assert.equal(audit(slotPair,obstruction,[crossing.post]).get(crossing.post.id),crossing.warning)
const stickSnap=proposedSnap(slotPair,obstruction,crossing.post,[1,0,10],0)
assert.match(stickSnap.warning,/Stick intersects/)
assert.deepEqual(stickSnap.post.root,crossing.post.root)
assert.deepEqual(stickSnap.post.tip,[1,0,10])
assert.deepEqual(stickSnap.post.high,[.5,0,6])
assert.match(proposedStick(slotPair,slotGeom,[[0,0,3],[0,0,10]]).error,/off surface/)
slotPair.mode='FDM'
assert.match(proposedSnap(slotPair,slotGeom,crossing.post,[1,0,2],0).error,/FDM gap/)
assert.match(proposedStick(slotPair,slotGeom,[[0,0,2],[1,0,2]]).error,/FDM gap/)
assert(proposedStick(slotPair,slotGeom,[[0,0,2],[0,0,2]]).error)
console.log('Two-pick straight sticks, printable closed mesh, gap and obstruction checks passed')
