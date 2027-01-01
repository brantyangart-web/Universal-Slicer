import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,triangles,index,join,postShapes,relation,audit,openProject,project,supports,dims} from './geometry.mjs'
import {initPlate,addModels,activate} from './plate.mjs'
import {placementGrade,chooseGrade} from './placement-tools.mjs'
import {proposedStick,moveBridgeEnd,connectorWarning} from './stick.mjs'

const box=(z,h)=>triangles(new BoxGeometry(14,14,h).translate(0,0,z))
const planes=join([box(5,2),box(12,2)])
const root=[0,0,6],tip=[0,0,11]
for(const mode of ['Resin','FDM']){
 const j=initPlate(newJob('bridge',planes,4)),g=index(planes)
 j.mode=mode
 const s=j.settings[mode]
 if(mode==='FDM'){s.layer=.08;s.gap=1}
 const pair=(points,width=0,refs=[])=>proposedStick(j,g,points,width,refs,true)
 const manual=pair([tip,root],1.7)
 assert(!manual.error&&!manual.warning,JSON.stringify(manual))
 const p=manual.post
 assert(p.manual&&p.bridge&&!p.stick)
 assert.deepEqual(p,pair([root,tip],1.7).post)
 assert.deepEqual(p.root,root);assert.deepEqual(p.tip,tip)
 assert.equal(p[mode+'Diameter'],1.7)
 assert(!pair([root,tip]).post[mode+'Diameter'])
 assert.equal(dims(j,p,relation(j)).stem,1.7)
 const thin=pair([root,tip],.01).post
 assert(thin[mode+'Diameter']>=(mode==='Resin'?.1:s.minStem))
 if(mode==='Resin'){
  assert.equal(thin.ResinDiameter,.1)
  assert.equal(dims(j,thin,relation(j)).tip,.1)
  s.minStem=1.2;s.minBridge=.2
  const tiny=pair([root,tip],.2).post
  assert.equal(dims(j,tiny,relation(j)).stem,.2)
  assert.equal(dims(j,tiny,relation(j)).tip,.15)
  assert.equal(dims(j,{...tiny,bridge:false},relation(j)).stem,1.2)
  s.minStem=.4;s.minBridge=.25
 }
 if(mode==='FDM')assert(thin[mode+'Diameter']>=2.25*s.nozzle)
 assert(!pair([null,tip]).post)
 assert(pair([root,root]).error)
 assert(pair([root,[1,0,6.025]]).error)
 assert(pair([root,tip],0,[{id:1},{id:1}]).error)
 assert(pair([root,tip],0,[{id:111},null]).error)
 assert.equal(pair([root,[0,0,10.8]]).error,'Contact off surface')
 const crossing=join([planes,box(8,.35)])
 const blocked=proposedStick(j,index(crossing),[root,tip],1.2,[],true)
 assert(!blocked.error&&blocked.warning?.includes('intersects model'))
 assert.equal(audit(j,index(crossing),[blocked.post]).get(blocked.post.id),blocked.warning)
 assert(!connectorWarning('Contact off surface')&&!connectorWarning('Too little height for the FDM gap'))
 for(const end of ['tip','root']){
  const q=structuredClone(p)
  const other=end==='tip'?'root':'tip'
  const elbow=end==='tip'?'high':'low'
  const point=[.5,0,p[end][2]]
  assert(moveBridgeEnd(q,p,end,point,null,s))
  assert.deepEqual(q[other],p[other]);assert.deepEqual(q[end],point)
  assert.equal(q[elbow][0],.5)
  assert(!audit(j,g,[q]).size)
  const close=[0,0,end==='tip'?6.6:10.4]
  assert(moveBridgeEnd(q,p,end,close,null,s))
  assert.deepEqual(q[other],p[other])
  assert(q.low[2]<q.high[2]&&q.low[2]>q.root[2]&&q.high[2]<q.tip[2])
  assert(postShapes(j,q,relation(j)).length>0)
  const before=structuredClone(q)
  assert(!moveBridgeEnd(q,p,end,p[other],null,s))
  assert.deepEqual(q,before)
 }
 assert.deepEqual(p,pair([root,tip],1.7).post)
 j.posts.push(p);j.next++
 const copy=initPlate(openProject(project(j)))
 assert.deepEqual(copy.posts[0],p)
 assert.deepEqual(supports(copy),supports(j))
 const straight=proposedStick(j,g,[root,tip],0).post
 assert(straight.stick)
 assert.equal(dims(j,straight,relation(j)).stem,mode==='Resin'?.3:1.6*s.nozzle)
}
console.log('Manual bridge sizing, two-way picks, joint movement, warnings and project round trips passed')


import {setStrength,gradeOf} from './strength.mjs'
import {makePost,stl,postMesh} from './geometry.mjs'
import {agentSession} from './agent-pass.mjs'
import {route} from './routing.mjs'
// Regression for narrow manual and automatic gaps. Keep a 1.2 mm trunk
// limit while fitting a 0.25 mm bridge between two walls 0.32 mm apart.
const wall=x=>triangles(new BoxGeometry(2,9,3).translate(x,0,8.5))
const slot=join([planes,wall(-1.16),wall(1.16)])
const sl=initPlate(newJob('narrow',slot,4)),sg=index(slot)
sl.settings.Resin.minStem=1.2
const thin=route(sl,sg,makePost(sl,tip),[],{intent:'bridge',allowJoin:false})
assert(thin?.bridge)
thin.owner=0;thin.anchorOwner=0
sl.posts.push(thin)
assert.equal(dims(sl,thin,relation(sl)).stem,.25)
assert.equal(audit(sl,sg).size,0)
sl.settings.Resin.minBridge=.2
const agent=agentSession(project(sl))
const edit=agent.propose({edits:[{op:'resize',id:thin.id,diameter:.2}]})
assert.equal(agent.inspect({candidate:edit.candidate,section:'supports'}).rows[0].trunk,.2)
const tinyEdit=agent.propose({edits:[{op:'resize',id:thin.id,diameter:.1}]})
assert.equal(agent.inspect({candidate:tinyEdit.candidate,section:'supports'}).rows[0].trunk,.1)
assert.throws(()=>agent.propose({edits:[{op:'resize',id:thin.id,diameter:.09}]}))
assert.equal(agent.inspect().minimumBridgeMM,.2)
assert.equal(agent.inspect().minimumTrunkMM,1.2)
setStrength(sl,thin,'Light',true)
assert.equal(dims(sl,thin,relation(sl)).trunk,.3)
assert.equal(dims(sl,thin,relation(sl)).tip,.15)
const oldJob=initPlate(newJob('legacy',planes,4))
const oldPost={...makePost(oldJob,[0,0,7],root),owner:0,anchorOwner:0}
oldJob.posts.push(oldPost)
delete oldJob.settings.Resin.minBridge
const migrated=initPlate(openProject(project(oldJob)))
assert.equal(dims(migrated,migrated.posts[0],relation(migrated)).trunk,.4)
assert.equal(migrated.settings.Resin.minBridge,.25)
const grouped=initPlate(newJob('load',planes,4))
const host={...makePost(grouped,tip),owner:0}
const child={...makePost(grouped,[1,0,11]),owner:0,parent:host.id,fraction:.65}
grouped.posts=[host,child]
const links=relation(grouped),end=host.tip.slice()
setStrength(grouped,host,'Medium')
assert.equal(dims(grouped,host,links).trunk,.95)
assert.equal(dims(grouped,host,links).tip,.2)
assert.equal(gradeOf(host,dims(grouped,host,links)),'Medium')
setStrength(grouped,host,'Heavy',true)
assert.equal(dims(grouped,host,links).trunk,1.25)
assert.equal(dims(grouped,host,links).tip,.4)
assert.deepEqual(host.tip,end)
assert.deepEqual(supports(initPlate(openProject(project(grouped)))),supports(grouped))
console.log('Independent bridge floor, tight routing, legacy widths, agent control, fixed loaded shafts and optional contact matching passed')

import {strength,validateTypes,resizeResin,applyPreset} from './strength.mjs'
import {workingJob} from './models.mjs'
const presetJob=structuredClone(grouped)
const types=presetJob.resinTypes=structuredClone(strength)
Object.assign(types.Medium,{shaft:.72,contact:.18,shoulder:.65,bridge:.32,bridgeTip:.13})
validateTypes(types)
const single=presetJob.posts[0],second=structuredClone(presetJob.posts[1])
setStrength(presetJob,single,'Medium',true)
assert.equal(dims(presetJob,single,relation(presetJob)).trunk,.72)
assert.equal(dims(presetJob,single,relation(presetJob)).tip,.18)
assert.equal(single.taperBase,.65)
resizeResin(presetJob,single,'depth',.067)
resizeResin(presetJob,single,'contact',.16)
resizeResin(presetJob,single,'shaft',.63)
assert.equal(dims(presetJob,single,relation(presetJob)).stem,.63)
const contact=postShapes(presetJob,single,relation(presetJob)).find(s=>s.kind==='Contact')
assert(Math.abs(contact.a.distanceTo(contact.b)-.067)<1e-6)
assert.deepEqual(presetJob.posts[1],second)
assert.deepEqual(workingJob(presetJob).resinTypes,types)
assert.deepEqual(supports(initPlate(openProject(project(presetJob)))),supports(presetJob))
const passage=presetJob.posts[1]={...makePost(presetJob,tip,root),owner:0,anchorOwner:0}
setStrength(presetJob,passage,'Medium',true)
assert.equal(dims(presetJob,passage,relation(presetJob)).stem,.32)
assert.equal(dims(presetJob,passage,relation(presetJob)).tip,.13)
resizeResin(presetJob,passage,'contact',.105)
assert.equal(postShapes(presetJob,passage,relation(presetJob)).filter(p=>p.kind==='Contact'&&p.r0===.0525).length,2)
assert.deepEqual(supports(openProject(project(presetJob))),supports(presetJob))
types.Light.bridgeTip=9
assert.throws(()=>openProject(project(presetJob)),/Invalid resin support/)
console.log('Custom resin types, contact depth, bridge ends, selection isolation and project snapshots passed')

// Verify the actual exported vertices, including both contacts and elbows.
for(const bridge of [false,true]){
 const j=initPlate(newJob('tiny',planes,4))
 Object.assign(j.settings.Resin,{minStem:1.2,minBridge:.45,scale:2})
 const {post,error}=proposedStick(j,index(planes),[root,tip],.1,[],bridge,false,null,{tip:.1})
 assert(!error,error)
 j.posts.push(post);j.next++
 const copy=initPlate(openProject(project(j)))
 assert.deepEqual(supports(copy),supports(j))
 const p=copy.posts[0],links=relation(copy)
 assert.equal(dims(copy,p,links).trunk,.1)
 assert.equal(dims(copy,p,links).tip,.1)
 assert.equal(postShapes(copy,p,links).filter(s=>s.kind==='Contact'&&s.r0===.05&&s.r1===.05).length,2)
 const file=new DataView(stl(postMesh(copy,p,links)))
 let radius=0
 for(let i=0;i<file.getUint32(80,true);i++)for(const k of [0,12,24]){
  const at=96+i*50+k
  radius=Math.max(radius,Math.hypot(file.getFloat32(at,true),file.getFloat32(at+4,true)))
 }
 assert(Math.abs(radius-.05)<1e-6,`Unexpected STL radius ${radius}`)
 resizeResin(copy,p,'contact',.14)
 assert.equal(dims(copy,p,links).tip,.14)
 assert.equal(dims(copy,p,links).trunk,.14)
}
const fallback=initPlate(newJob('preset',planes,4))
fallback.resinTypes=structuredClone(strength)
Object.assign(fallback.resinTypes.Heavy,{bridge:.62,bridgeTip:.18})
const seed=applyPreset(fallback,makePost(fallback,tip),'Heavy')
const placed=route(fallback,index(planes),seed,[],{intent:'bridge',allowJoin:false})
assert(placed?.bridge)
assert.equal(placed.ResinDiameter,.62)
assert.equal(placed.bridgeTip,.18)
assert.equal(seed.ResinDiameter,1.25)
console.log('0.10 mm bridge and stick STL, reopening, resizing and routing with custom presets passed')

let two=initPlate(newJob('first',planes,4))
chooseGrade(two,'surface','Light')
chooseGrade(two,'add','Heavy')
addModels(two,[{name:'second',raw:planes}])
assert.equal(placementGrade(two,'add'),'Auto')
chooseGrade(two,'add','Medium')
chooseGrade(two,'bridge','Heavy')
two=initPlate(openProject(project(two)))
assert.equal(placementGrade(two,'add'),'Medium')
assert.equal(placementGrade(two,'bridge'),'Heavy')
assert.equal(placementGrade(two,'stick'),'Auto')
activate(two,0)
assert.equal(placementGrade(two,'add'),'Heavy')
assert.equal(placementGrade(two,'surface'),'Light')
assert.equal(placementGrade(two,'bridge'),'Auto')
two.mode='FDM'
assert.equal(placementGrade(two,'add'),'Auto')
console.log('Tool choices stay independent between models, tools and processes after saving')

import {Vector3 as Point,Raycaster,MeshBasicMaterial,DoubleSide,Mesh} from 'three'
import {meshGeometry as stickGeometry} from './geometry.mjs'
for(const mode of ['Resin','FDM']){
 const j=newJob('Stretch',planes)
 j.mode=mode
 for(const [x,y,z] of [[0,0,10],[12,-4,22],[34,14,32]]){
  const p={id:1,root:[0,0,1],tip:[x,y,z],low:[x/2,y/2,(z+1)/2],high:[x/2,y/2,(z+1)/2],
   size:1,manual:true,stick:true,bridge:true,fdmPads:mode==='FDM',[mode+'Diameter']:1.2}
  j.posts=[p]
  const mesh=new Mesh(stickGeometry(supports(j)),new MeshBasicMaterial({side:DoubleSide}))
  const a=new Point(...p.root),b=new Point(...p.tip)
  if(mode==='FDM')b.z-=j.settings.FDM.layer*j.settings.FDM.gap
  const axis=b.clone().sub(a).normalize(),u=x?new Point(-y,x,0).normalize():new Point(1,0,0)
  for(const t of [.25,.5,.75]){
   const center=a.clone().lerp(b,t)
   for(const dir of [u,new Point().crossVectors(axis,u)]){
    for(const sign of [-1,1]){
     const hit=new Raycaster(center,dir.clone().multiplyScalar(sign)).intersectObject(mesh)[0]
     assert(hit&&Math.abs(hit.distance-.6)<.012,mode+' '+t+' radius '+hit?.distance)
    }
   }
  }
 }
}
console.log('Resin and FDM sticks retain diameter at quarter, midpoint and three-quarter sections after stretching')
