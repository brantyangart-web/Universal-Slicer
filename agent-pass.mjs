// Offline proposals use the desktop's geometry, raster scan and warning rules.
// One immutable source, one active part/process, no model edits or file I/O.
import {initPlate,activate,assembled,assignOwners,source,supportLiftDelta} from './plate.mjs'
import {workingJob,ownPosts} from './models.mjs'
import {openProject,project,world,vec,ray,closest,index,makePost,relation,dims,audit,checkedSupports,syncAutoRaft} from './geometry.mjs'
import {syncLinks,validateLinks,setForest,withConnectors} from './anchors.mjs'
import {recordScan,visibleMarkers,checkReview} from './markers.mjs'
import {engine,grid} from './slice.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {contactMetrics,layerMetrics,risks,anchorTarget} from './print-check.mjs'
import {tightPosts,refit} from './contact-fit.mjs'
import {reinforce} from './bracing.mjs'
import {proposedSnap,withoutPosts} from './edits.mjs'
import {proposedStick} from './stick.mjs'
import {automaticRoute,plateRoute} from './routing.mjs'
import {gradeOf,setStrength,shaftMinimum,resizeResin} from './strength.mjs'
import {grow} from './fdm-plan.mjs'

const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)}
const range=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
const point=v=>Array.isArray(v)&&v.length===3&&v.every(a=>Number.isFinite(a))
const dimensions=(j,p,links)=>{
 const d=dims(j,p,links)
 return {id:p.id,type:p.stick?'stick':p.bridge?'bridge':p.parent?'branch':'plate',tip:p.tip,root:p.root,
  elbow:p.high,low:p.low,parent:p.parent||null,rootHost:p.rootLink?.id,tipHost:p.tipLink?.id,
  trunk:d.trunk,stem:d.stem,contact:d.tip,manual:!!p.manual,...j.mode==='Resin'?{grade:gradeOf(p,d,j.resinTypes)}:{}}
}
export function compare(a,b){
 const metrics=['collisionsOrDetached','islands','plateRisk','anchorDeficit','fusion','underPointOne','overlaps','crowded','shortTapers','slender','largeDetailTips','truncated','processWarnings']
 const delta=Object.fromEntries(metrics.map(k=>[k,b[k]-a[k]]))
 const improved=metrics.filter(k=>delta[k]<0),regressed=metrics.filter(k=>delta[k]>0)
 const verdict=regressed.length?(improved.length?'mixed':'worse'):improved.length?'better':'unchanged'
 return {verdict,improved,regressed,delta}
}

function assess(j,g,raw){
 const links=relation(j)
 syncAutoRaft(j,g,links);syncLinks(j,links);reinforce(j,g,links)
 validateLinks(j)
 const errors=audit(j,g,j.posts,links)
 const extra=checkedSupports(j,errors),arrays=extra.length?[raw,extra]:[raw]
 const layout=grid(arrays,j.settings[j.mode].layer,.085,j.pose)
 const {measure,stats}=layerMetrics(layout)
 const result=engine(arrays,layout,null,areaLimit(filterSettings(j)),j.mode==='Resin').scan(undefined,null,null,measure)
 stats.warnings=result.warnings;stats.truncated=result.total>result.items.length
 recordScan(j,g,result)
 const visible=visibleMarkers(j,links,errors,g)
 const islands=visible.items.map((p,i)=>({id:i+1,layer:Math.floor(p[2]/layout.layer)+1,center:p,tip:visible.contacts[i]}))
 const c=contactMetrics(j,g,errors,links,stats)
 const messages=risks(j,stats,c,errors,islands.length)
 const has=key=>messages.some(q=>q.key===key)
 const score={collisionsOrDetached:errors.size,islands:islands.length,plateRisk:+has('bed'),anchorDeficit:Math.max(0,anchorTarget(j,stats)-c.anchors.length),
  fusion:c.tight.length,underPointOne:tightPosts(j,g,errors,links).filter(t=>t.urgent).length,overlaps:c.overlap.length,crowded:c.close.length,
  shortTapers:c.short.length,slender:c.tall.length,largeDetailTips:has('scars')?c.large.length:0,truncated:+stats.truncated,
  processWarnings:messages.filter(q=>['outline','stale','gap','padding','nozzle','empty','floating','peel'].includes(q.key)).length}
 const warnings=messages.map(({ids,layer,...w})=>({...w,...ids?{count:ids.length,firstIds:ids.slice(0,12)}:{},...layer===undefined?{}:{layer:layer+1}}))
 const summary={score,warnings,layerMM:stats.layer,peakAreaMM2:stats.peak,bedAreaMM2:stats.bed,anchorZones:c.anchors.length,
  supports:j.posts.length+(j.forest?.tips.length||0),roots:j.posts.filter(p=>!p.parent&&!p.bridge).length+(j.forest?.roots||0)}
 const tags=new Map()
 for(const {ids,key} of messages)for(const id of ids||[]){
  if(!tags.has(id))tags.set(id,new Set())
  tags.get(id).add(key)
 }
 const posts=j.posts.map(p=>({...dimensions(j,p,links),issues:[...tags.get(p.id)||[]],error:errors.get(p.id)}))
 for(const [i,t] of (j.forest?.tips||[]).entries())posts.push({id:-i-1,type:'tree',tip:t.p,top:t.top,manual:!!t.pin,issues:[]})
 return {job:j,summary,posts,islands}
}

const fields={
 strength:['id','grade','matchContact'],refit:['style'],add:['tip','island','plate'],stick:['tip','root','diameter'],bridge:['tip','root','diameter'],
 move:['id','delta'],snap:['id','tip','island'],resize:['id','diameter','contact'],remove:['id']
}
function edit(j,g,raw,op,starts){
 requireValue(op&&typeof op==='object'&&Object.hasOwn(fields,op.op)&&Object.keys(op).every(k=>k==='op'||fields[op.op].includes(k)),'Unknown operation or field')
 const s=j.settings[j.mode],fdm=j.mode==='FDM'
 const getPoint=v=>{
  requireValue(point(v),'Expected [x,y,z] in plate mm')
  const h=closest(g,v,.08)
  requireValue(h,'No model surface within 0.08 mm')
  return h.point.toArray()
 }
 function tip(){
  requireValue((op.island===undefined)!==(op.tip===undefined),'Supply either tip or island')
  if(op.island!==undefined)requireValue(Number.isInteger(op.island)&&starts[op.island-1]?.tip,'Invalid island or no accessible face')
  return getPoint(op.tip??starts[op.island-1].tip)
 }
 if(op.op==='refit'){
  requireValue(!fdm,'Refit requires resin')
  if(op.style!==undefined){
   const value=['auto','character','base'].indexOf(op.style)
   requireValue(value>=0,'Unknown style')
   s.purpose=value
  }
  refit(j,g)
  return
 }
 if(['add','stick','bridge'].includes(op.op)){
  requireValue(supportLiftDelta(j,g.boundingBox.min.z)<.001,'Lift model in the desktop app before adding supports')
  if(op.plate!==undefined)requireValue(typeof op.plate==='boolean','Invalid plate option')
  if(op.op==='add'){
   const pt=tip()
   if(fdm){setForest(j,grow(raw,j,{action:'add',point:pt,solo:!!op.plate}));return}
   const seed=makePost(j,pt,null,true)
   requireValue(seed,'No room below this point')
   seed.owner=0;seed.contact=Math.min(s.tip,.20);seed.taperBase=.8
   const p=op.plate?plateRoute(j,g,seed):automaticRoute(j,g,seed,j.posts,{island:true})
   requireValue(p,'No clear route for this contact')
   j.posts.push(p)
  }else{
   if(op.diameter!==undefined)requireValue(range(op.diameter,.2,5),'Diameter outside 0.2–5 mm')
   const q=proposedStick(j,g,[getPoint(op.root),getPoint(op.tip)],op.diameter,[],op.op==='bridge')
   requireValue(q.post&&!q.error,q.error||'Invalid connector')
   j.posts.push(q.post);j.next++
  }
  return
 }
 requireValue(Number.isSafeInteger(op.id)&&op.id!==0,'A support ID is required')
 if(op.id<0){
  const i=-op.id-1
  requireValue(fdm&&j.forest?.tips[i]&&['snap','remove'].includes(op.op),'Tree tips accept snap or remove')
  setForest(j,grow(raw,j,op.op==='remove'?{action:'delete',id:i}:{action:'move',id:i,point:tip()}))
  return
 }
 const p=j.posts.find(p=>p.id===op.id)
 requireValue(p,'Support is absent from this model')
 if(op.op==='strength'){
  setStrength(j,p,op.grade,op.matchContact)
  return
 }
 if(op.op==='remove'){
  const dropped=withConnectors(j.posts,[op.id])
  const r=withoutPosts(j,g,dropped)
  requireValue(!r.lost&&dropped.size===1,'Remove linked dependents first or reroute them')
  j.posts=r.posts;return
 }
 if(op.op==='snap'){
  const q=proposedSnap(j,g,p,tip(),0)
  requireValue(q.post,q.error||'Snap failed')
  j.posts[j.posts.indexOf(p)]=q.post;return
 }
 if(op.op==='move'){
  requireValue(!p.stick&&point(op.delta)&&op.delta.every(x=>Math.abs(x)<=5),'Only non-stick trunks can move by up to 5 mm on each axis')
  const shift=(a,dz)=>[a[0]+op.delta[0],a[1]+op.delta[1],a[2]+(dz?op.delta[2]:0)]
  p.high=shift(p.high,true)
  if(p.bend)p.bend=shift(p.bend,true)
  if(!p.parent){
   p.low=shift(p.low,false)
   if(!p.bridge)p.root=shift(p.root,false)
  }
 }else{
  requireValue(op.contact!==undefined||op.diameter!==undefined,'Specify diameter or contact')
  if(op.diameter!==undefined){
   const minimum=p.bridge&&!fdm ? .1 : p.stick?s.nozzle:shaftMinimum(s,p.bridge,j.mode)
   requireValue(range(op.diameter,minimum,5),'Requested diameter outside limits')
   if(!fdm)resizeResin(j,p,'shaft',op.diameter)
   else p.FDMDiameter=op.diameter
  }
  if(op.contact!==undefined){
   requireValue(!fdm&&!p.bridge&&!p.stick&&p.size>0&&range(op.contact,.15,.6),'Contact edits require a resin plate or branch tip, 0.15–0.60 mm')
   p.contact=op.contact/p.size
  }
 }
 p.manual=true
}

export function agentSession(buffer,model=1){
 const master=initPlate(openProject(buffer))
 checkReview(master)
 requireValue(Number.isInteger(model)&&model>=1&&model<=master.parts.length,'Choose an existing 1-based model index')
 if(master.posts.some(p=>!master.parts[p.owner]))assignOwners(master,index(assembled(master)))
 activate(master,model-1)
 const part=master.parts[master.active],raw=world(source(master,part),master.pose),g=index(raw)
 return supportSession(workingJob(master),raw,g,{model,name:part.name,totalModels:master.parts.length},master)
}

// Live input already has world coordinates, one active process and local owner 0.
// The analysis worker never receives other parts, filenames or the undo history.
export function liveSession(job,raw,info){
 return supportSession(job,raw,index(raw),info)
}
function supportSession(initial,raw,g,identity,master){
 const states=new Map()
 let next=1
 const get=id=>{
  if(id===0&&!states.has(0))states.set(0,assess(initial,g,raw))
  requireValue(states.has(id),'Candidate missing or expired. Inspect baseline 0 or propose again.')
  return states.get(id)
 }
 const info={...identity,process:initial.mode,bounds:[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()]}
 function inspect({candidate=0,section='summary',offset=0,limit=30,issue,id}={}){
  const state=get(candidate)
  if(section==='summary')return {...info,candidate,...state.summary,...initial.mode==='Resin'?{minimumBridgeMM:initial.settings.Resin.minBridge,minimumTrunkMM:initial.settings.Resin.minStem}:{} }
  requireValue(['supports','islands'].includes(section)&&Number.isInteger(offset)&&offset>=0&&Number.isInteger(limit)&&range(limit,1,100),'Invalid section or page')
  let rows=section==='supports'?state.posts:state.islands
  if(issue)rows=rows.filter(p=>p.issues?.includes(issue))
  if(id!==undefined)rows=rows.filter(p=>p.id===id)
  return {candidate,section,total:rows.length,offset,rows:rows.slice(offset,offset+limit)}
 }
 function propose({candidate=0,edits}){
  requireValue(Array.isArray(edits)&&edits.length>=1&&edits.length<=40,'Use 1–40 operations')
  const parent=get(candidate),job=structuredClone(parent.job)
  delete job.review
  let treeEdit=false
  for(const [i,op] of edits.entries()){
   try{
    if(job.mode==='FDM'&&(op?.id<0||op?.op==='add')){
     requireValue(!treeEdit,'Use one tree edit per proposal because tip IDs can change')
     treeEdit=true
    }
    edit(job,g,raw,op,parent.islands)
    syncLinks(job)
   }catch(e){throw Error('Edit '+(i+1)+' failed. '+e.message)}
  }
  const state=assess(job,g,raw),id=next++
  states.set(id,state)
  if(states.size>6)states.delete([...states.keys()][1])
  const baseline=get(0).summary.score
  const oldIds=new Set(parent.posts.map(p=>p.id)),newIds=new Set(state.posts.map(p=>p.id))
  const added=state.posts.filter(p=>!oldIds.has(p.id)).map(p=>p.id)
  const removed=parent.posts.filter(p=>!newIds.has(p.id)).map(p=>p.id)
  return {candidate:id,from:candidate,added,removed,before:parent.summary.score,after:state.summary.score,
   comparison:compare(parent.summary.score,state.summary.score),vsOriginal:compare(baseline,state.summary.score),warnings:state.summary.warnings}
 }
 function bytes(id){
  requireValue(Number.isInteger(id)&&id>0,'Save an evaluated proposal only')
  const {job,summary}=get(id)
  const out={...master,parts:master.parts.map(p=>({...p})),next:job.next,raft:job.raft,settings:job.settings,forest:job.forest,
   posts:master.posts.filter(p=>p.owner!==master.active).concat(ownPosts(master,job.posts)),review:undefined}
  const data=project(out)
  checkReview(initPlate(openProject(data)))
  return {data,summary,comparison:compare(get(0).summary.score,summary.score)}
 }
 function probe({from,directions,limit=12}){
  requireValue(point(from)&&from.every(x=>Math.abs(x)<1e6)&&range(limit,.01,500),'Supply an origin in plate mm and a limit of 0.01–500 mm')
  if(directions===undefined){
   const hit=closest(g,from,limit)
   return {nearest:hit?.point.toArray()??null,distance:hit?.distance??null}
  }
  requireValue(Array.isArray(directions)&&directions.length>0&&directions.length<=32&&directions.every(d=>point(d)&&range(Math.hypot(...d),1e-6,1e6)),'Use 1–32 nonzero ray directions')
  return {hits:directions.map(d=>{
   const unit=vec(d).normalize(),offset=.005
   const h=ray(g,vec(from).addScaledVector(unit,offset).toArray(),d,limit-offset)
   return h?{point:h.point.toArray(),distance:h.distance+offset,normal:h.face.normal.toArray()}:null
  })}
 }
 function preview(id){
  const {job,summary}=get(id)
  const {posts,settings,forest,raft,next}=job
  return {mode:job.mode,bracing:job.bracing,raftShapes:job.raftShapes,posts,settings,forest,raft,next,score:summary.score,count:summary.supports}
 }
 return {inspect,propose,bytes,probe,preview}
}
