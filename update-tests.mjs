import assert from 'node:assert/strict'
import * as T from 'three'
import {makePost,openProject,project,index,newJob,audit,postShapes,relation,triangles,vec,readMesh,syncAutoRaft,join,supports} from './geometry.mjs'
import {initPlate,assembled,moveModel,addModels,activate,shiftLayout,bounds} from './plate.mjs'
import {supportPick,linkPoint,syncLinks,withConnectors} from './anchors.mjs'
import {updateSupports} from './planner.mjs'
import {workingJob} from './models.mjs'
import {proposedStick} from './stick.mjs'
import {stlFiles} from './export-stl.mjs'
import {printers,buildVolume,arrange,outsideVolume} from './printers.mjs'
import {refineTapers} from './tapers.mjs'
import {withoutPosts} from './edits.mjs'
const cube=(x,y,z,w=12,d=5,h=1)=>triangles(new T.BoxGeometry(w,d,h).translate(x,y,z))
const j=initPlate(newJob('same.stl',cube(0,0,14.5),14))
// Saved connector anchors on a 0.60 mm radius shaft.
j.settings.Resin.stem=1.2
const g=index(assembled(j))
for(const x of [-4,4])j.posts.push({...makePost(j,[x,0,14],null,false),owner:0})
syncAutoRaft(j,g)
const links=relation(j),a=supportPick(j,links,1,vec([-3.4,0,6])),b=supportPick(j,links,2,vec([4.6,0,6]))
assert(a&&b)
assert.equal(a.ref.kind,'Shaft')
const model=[0,0,14]
for(const bridge of [true,false]){
 for(const reverse of [true,false]){
  const points=[model,a.point.toArray()],refs=[null,a.ref]
  if(reverse){points.reverse();refs.reverse()}
  const {post,error}=proposedStick(j,g,points,0,refs,bridge)
  assert(!error,error)
  assert.deepEqual(post.tip,model)
  assert.equal(post.rootLink.id,1)
  assert.equal(post.stick,!bridge)
  const shapes=postShapes(j,post,links)
  assert.equal(shapes.filter(p=>p.kind==='Contact').length,1)
  if(bridge)assert(shapes.some(p=>p.kind==='Join'))
 }
 const pair=proposedStick(j,g,[a.point.toArray(),b.point.toArray()],0,[a.ref,b.ref],bridge)
 assert(!pair.error,pair.error)
 assert(!postShapes(j,pair.post,links).some(p=>p.kind==='Contact'))
 j.posts.push(pair.post);j.next++
}
assert(!audit(j,g).size)
assert.equal(proposedStick(j,g,[model,model],0,[a.ref,a.ref]).post,undefined)
assert(!supportPick(j,relation(j),3,vec([0,0,6]),1))
const child=supportPick(j,relation(j),4,vec([-1,0,6]))
const nested=proposedStick(j,g,[model,child.point.toArray()],0,[null,child.ref])
assert(!nested.error)
j.posts.push(nested.post);j.next++
const replaced=updateSupports(assembled(j),workingJob(j))
assert(replaced.posts.some(p=>p.id===1)&&replaced.posts.some(p=>p.id===2))
assert.equal(replaced.posts.filter(p=>p.rootLink).length,3)
j.posts[0].high[0]+=.55
assert.equal(syncLinks(j).length,3)
assert.equal(withConnectors(j.posts,[1]).size,4)
assert.deepEqual(withoutPosts(j,g,new Set([1])).posts.map(p=>p.id),[2])
const pose=j.pose.slice()
pose[12]+=6;pose[14]+=2
moveModel(j,pose)
const round=initPlate(openProject(project(j)))
for(const p of round.posts.filter(p=>p.rootLink)){
 const root=linkPoint(round,relation(round),p.rootLink,0)
 assert(root.distanceTo(vec(p.root))<1e-6)
}
assert(!audit(round,index(assembled(round))).size)
round.posts[2].rootLink.id=round.posts[2].id
assert.throws(()=>openProject(project(round)),/attachment/)
const fdm=initPlate(openProject(project(j)))
fdm.mode='FDM';syncLinks(fdm)
assert(!audit(fdm,index(assembled(fdm))).size)
console.log('Two-ended sticks and bridges, host tracking, nesting, cycle prevention, cleanup, FDM and project reuse passed')

const old=initPlate(newJob('old',cube(0,0,12.5),12))
Object.assign(old.settings.Resin,{stem:1.2,tip:.22})
delete old.settings.Resin.joinDistance
delete old.settings.Resin.band
const legacy=initPlate(openProject(project(old)))
assert.equal(legacy.settings.Resin.band,20)
const tab=index(assembled(legacy))
const p={...makePost(legacy,[1,0,12],null,false),owner:0,high:[1,0,11.35]}
assert.equal(refineTapers(legacy,tab,[],[p]),1)
assert.deepEqual(p.tip,[1,0,12])
assert(Math.abs((p.tip[2]-p.high[2])-.6-1.05)<1e-6)
assert.equal(refineTapers(legacy,tab,[],[p]),0)
assert(!audit(legacy,tab,[p]).size)
const slot=initPlate(newJob('slot',join([cube(0,0,5.5),cube(0,0,9.5)]),5))
const bridge=makePost(slot,[0,0,9],[0,0,6],false)
const oldTop=bridge.high[2],oldBase=bridge.low[2]
assert.equal(refineTapers(slot,index(assembled(slot)),[],[bridge]),1)
assert(bridge.high[2]<oldTop&&bridge.low[2]>oldBase&&bridge.high[2]>bridge.low[2])
const saved=structuredClone(bridge)
slot.mode='FDM'
assert.equal(refineTapers(slot,index(assembled(slot)),[],[bridge]),0)
assert.deepEqual(saved,bridge)
console.log('Legacy defaults, fixed contacts, bounded resin taper, short bridge ends and unchanged FDM passed')

j.printer='Elegoo Saturn 4 Ultra 16K'
assert.deepEqual(buildVolume(j),[211.68,118.37,220])
for(const {name} of printers)assert(buildVolume({printer:name}).every(v=>v>0))
addModels(j,[{name:'same.stl',raw:cube(0,0,14.5)}])
const raw=assembled(j)
const delta=arrange(buildVolume(j),j.parts.map(p=>bounds(raw,p)))
assert(delta)
shiftLayout(j,delta)
const positioned=assembled(j)
const boxes=j.parts.map(p=>bounds(positioned,p))
assert.equal(j.active,1)
assert(!outsideVolume(buildVolume(j),boxes).length)
assert.deepEqual(outsideVolume([1,2,5],boxes),['X','Y','Z'])
assert.equal(arrange([1,2,5],boxes),null)
const read=b=>readMesh(b,'x.stl')
const {files,groups}=stlFiles(j,positioned,{separate:true,split:true})
assert.equal(files.length,3)
assert.deepEqual(groups.map(x=>x.pair),[true,false])
assert.deepEqual(read(files[0]),positioned.slice(0,j.parts[0].length))
assert.deepEqual(read(files[2]),positioned.slice(j.parts[1].offset))
const faces=b=>new DataView(b).getUint32(80,true)
assert.equal(faces(files[1]),supports(j).length/9)
const each=stlFiles(j,positioned,{separate:true}).files
assert.equal(faces(each[0]),faces(files[0])+faces(files[1]))
assert.equal(faces(each[1]),faces(files[2]))
assert.equal(faces(stlFiles(j,positioned).files[0]),each.reduce((s,b)=>s+faces(b),0))
activate(j,0)
assert.deepEqual(stlFiles(j,positioned,{separate:true}).files,each)
console.log('Preset bounds, grouping, independent rafts, alignment, same names and bare parts passed')
