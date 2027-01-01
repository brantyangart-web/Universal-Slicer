import assert from 'node:assert/strict'
import {BoxGeometry,Matrix4} from 'three'
import {treeDefaults,withContactGap,forestMesh,needsRebuild} from './fdm-mesh.mjs'
import {checkGap,gapFromPadding,padDepth} from './fdm-gap.mjs'
import {grow} from './fdm-plan.mjs'
import {clearRows} from './fdm-clearance.mjs'
import {newJob,vec,triangles,join,audit,project,openProject,postMesh,postShapes,index,relation} from './geometry.mjs'
import {treePick,setForest,syncLinks} from './anchors.mjs'
import {proposedStick} from './stick.mjs'
import {initPlate,moveModel,assembled} from './plate.mjs'
const box=(w,d,h,x,y,z)=>triangles(new BoxGeometry(w,d,h).translate(x,y,z))
function setup(raw){
 const j=initPlate(newJob('hybrid',raw,index(raw).boundingBox.min.z))
 j.mode='FDM'
 return j
}
for(const layer of [.08,.1]){
 // At the center of this roof a straight drop hits the lower shelf.
 // Narrow walls block all four horizontal removal sweeps.
 const raw=join([box(10,10,1,0,0,14.5),box(3,3,1,0,0,5),
  ...[-1,1].flatMap(t=>[box(1,11,15,t*5.5,0,8),box(11,1,15,0,t*5.5,8)])])
 const j=setup(raw),g=index(raw)
 j.settings.FDM.layer=layer
 const edit={action:'add',point:[0,0,14],solo:true}
 assert.throws(()=>grow(raw,{...j,treeOptions:{hybrid:false}},edit),/blocked/)
 const f=grow(raw,j,edit)
 assert.equal(f.tips[0].exit,'Cut')
 assert(f.parts.every(p=>clearRows(g,p.rows)))
 assert(f.parts.some(p=>p.kind==='stem'&&Math.hypot(...p.rows[0].slice(0,2))>2))
 const sealed=join([raw,box(12,12,.8,0,0,4)])
 assert.throws(()=>grow(sealed,j,edit),/blocked/)
 const flat=box(18,12,1,0,0,12.5),m=setup(flat)
 m.settings.FDM.layer=layer
 const contacts=[[-3,0,12],[0,0,12],[3,0,12]]
 m.forest=grow(flat,m,{action:'paint',contacts})
 assert.equal(m.forest.tips.length,3)
 assert(m.forest.tips.every(t=>t.pin))
 m.forest=grow(flat,m,{action:'auto'})
 assert(contacts.every(q=>m.forest.tips.some(t=>t.pin&&vec(t.p).equals(vec(q)))))
 assert(m.forest.roots<m.forest.tips.length)
 m.treeOptions={...treeDefaults,plateOnly:true}
 const floor=grow(flat,m,{action:'rebuild'})
 assert.equal(floor.tips.length,floor.roots)
 assert.equal(floor.tips.length,m.forest.tips.length)
 m.settings.FDM.gap=0 // Compare embedding and removal against the touching baseline.
 m.forest=grow(flat,{...m,forest:null},{action:'add',point:[0,0,12],solo:true})
 const unpadded=m.forest
 for(const n of [1,4,12,0]){
  m.settings.FDM.gap= -n
  const fit=m.forest=withContactGap(m.forest,index(flat),-n,layer)
  assert(!needsRebuild(m))
  assert.equal(fit.tips[0].top,12+n*layer)
  assert.deepEqual(fit.parts.filter(v=>v.kind!=='tip'),unpadded.parts.filter(v=>v.kind!=='tip'))
  const rebuilt=grow(flat,m,{action:'rebuild'})
  assert.deepEqual(forestMesh(fit),forestMesh(rebuilt))
  assert.deepEqual(forestMesh(fit),forestMesh(initPlate(openProject(project(m))).forest))
  assert.equal(padDepth(m.settings.FDM),n*layer)
  assert(Math.abs(gapFromPadding(n*layer,layer)+n)<1e-6)
 }
 assert.deepEqual(forestMesh(m.forest),forestMesh(unpadded))
 const ref=treePick(m.forest,vec([.3,0,4])).ref
 const result=proposedStick(m,index(flat),[[0,0,4],[1,0,12]],0,[ref,null])
 assert(!result.error)
 m.posts.push(result.post)
 const copy=initPlate(openProject(project(m)))
 const pose=new Matrix4().makeTranslation(5,3,2).multiply(new Matrix4().fromArray(copy.pose))
 moveModel(copy,pose.toArray())
 assert.deepEqual(copy.posts[0].root.slice(0,2),[5,3])
 assert(!audit(copy,index(assembled(copy))).size)
 setForest(copy,null)
 syncLinks(copy)
 assert.equal(audit(copy,index(assembled(copy))).get(result.post.id),'Contact off surface')

 const slot=join([flat,box(18,12,1,0,0,2.5)]),b=setup(slot)
 b.settings.FDM.layer=layer;b.settings.FDM.gap=1
 for(const bridge of [false,true]){
  const {post,error}=proposedStick(b,index(slot),[[0,0,3],[1,0,12]],0,[],bridge)
  assert(!error)
  const shapes=postShapes(b,post,relation(b))
  assert.equal(shapes.filter(v=>v.kind==='Elbow').length,bridge?2:0)
  const rows=shapes[0].rows
  assert.equal(rows[0][2],3)
  assert.equal(rows.at(-1)[2],12-layer)
  assert.equal(rows[0][3],.4)
  assert.equal(rows.at(-1)[3],.4)
  assert.equal(rows[0][4]+rows[0][5],.5)
  assert(Math.max(...postMesh(b,post,relation(b)).filter((_,k)=>k%3===2))<=12-layer+.00001)
  b.settings.FDM.gap=-4
  const embedded=proposedStick(b,index(slot),[[0,0,3],[1,0,12]],0,[],bridge)
  assert(!embedded.error&&!embedded.warning)
  const pads=postShapes(b,embedded.post,relation(b))[0].rows
  assert.equal(pads[0][2],3)
  assert.equal(pads.at(-1)[2],12+4*layer)
  assert.equal(pads.at(-2)[2],12)
  const blocked=index(join([slot,box(4,4,1,0,0,7)]))
  assert.match(audit(b,blocked,[embedded.post]).get(embedded.post.id),/intersects model/)
  b.settings.FDM.gap=1
 }
}
assert.throws(()=>checkGap(-13))
assert.throws(()=>checkGap(-1.5))
assert.equal(gapFromPadding(.305,.08),-4)
console.log('Signed tip padding, no cumulative drift, body clearance, FDM persistence and gap bounds passed')
console.log('FDM offset feet, enclosed obstacles, paint, independent roots, tree anchors and flat connectors passed')

