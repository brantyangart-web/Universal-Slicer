import {maxPaddingLayers,gapFromPadding,padDepth} from './fdm-gap.mjs'
import {improves} from './fdm-feedback.mjs'
import {typePanel,bindTypes} from './fdm-type-panel.mjs'
import {treePanel,bindTree} from './fdm-panel.mjs'
import {automaticOptions,needsRebuild} from './fdm-mesh.mjs'
import {switchPlateProcess,exportPlate,countLayouts,clearActiveSupports} from './processes.mjs'
import {refineTapers} from './tapers.mjs'
import {buildVolume,outsideVolume} from './printers.mjs'
import {printerPanel,bindPrinter} from './printer-panel.mjs'
import {setForest,syncLinks,withConnectors} from './anchors.mjs'
import {multipart3mf} from './export-3mf.mjs'
import {stlFiles} from './export-stl.mjs'
import {installLanguage} from './i18n.mjs'
import {proposedStick,midpoint,connectorWarning,articulatedStick} from './stick.mjs'
import {placementName,placementGrade,placementContact,chooseGrade,dimensions,renderPlacement} from './placement-tools.mjs'
import {SurfaceBrush} from './surface.mjs'
import {intersecting,proposedSnap,withoutPosts} from './edits.mjs'
import {filterSettings,areaLimit} from './specks.mjs'
import {readDefaults,withDefaults,printerChoice} from './printer-defaults.mjs'
import {configFor,activePosts,workingJob,ownPosts} from './models.mjs'
import {modelList} from './scope.mjs'
import {owner,liftDelta,keepHeight,supportLiftDelta,raiseModel} from './plate.mjs'
import * as T from 'three'
import {icons,createIcons} from 'lucide'
import {checklist} from './checklist.mjs'
import {raftSection,bindRaftSection} from './raft-panel.mjs'
import {raftProfile,easyReleaseRaft} from './raft.mjs'
import {route,joinRoute,automaticRoute,plateRoute,toPlate} from './routing.mjs'
import {visibleMarkers,recordScan,checkReview,markSolved,solvedPoints} from './markers.mjs'
import {example} from './demo.mjs'
import {viewport} from './scene.mjs'
import {newJob,readMesh,openProject,project,world,index,vec,arr,audit,makePost,relation,raftFit,syncAutoRaft,dims,stickSize,closest,stl,supports,checkedSupports,meshGeometry} from './geometry.mjs'
import {reinforce} from './bracing.mjs'

const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q)
import {copyModels,pasteModels} from './model-clipboard.mjs'
import {initPlate,placementDelta,shiftLayout,activate,assembled,addModels,replacePart,splitPart,removeParts,moveModel,source,assignOwners,originalFrame} from './plate.mjs'
import {tightPosts} from './contact-fit.mjs'
import {risks} from './print-check.mjs'
import {tr,zh,contactControls,checkPanel,rememberCheck,previousCheck,exportSummary} from './check-panel.mjs'
let printState=null
let overhang=true
import {scaleParts} from './scale.mjs'
import {localJob} from './models.mjs'
let layoutIds=[]
import {chooseBedFace,bedPose} from './bed-ui.mjs'
import {bindPivots} from './pivot-ui.mjs'
let gizmo='translate',demo=true,stick=null
let brush=null,paintFrame=0
const brushSettings=()=>j.parts[j.active].brushSettings??={}
let defaults=readDefaults(window.desktop.printerDefaults())
let j=withDefaults(initPlate(example()),defaults),g,raw,links,errors,selected=0,tab='support',tool='select',dirty=false,revision='',items=[],sites=[],contacts=[],markerOwners=[],scanned=false,warnings=0
let busy=false,worker,id=0,cache,preview=false,serial=0,noticeTimer
const history=[],future=[],pending=new Map()
const profile=()=>j.settings[j.mode],pick=()=>links.byId.get(selected)
function toast(msg){
 clearTimeout(noticeTimer);$('notice').hidden=false;$('notice').textContent=msg
 noticeTimer=setTimeout(()=>$('notice').hidden=true,4100)
}
function ask(title,text,action){
 $('dialogContent').innerHTML='<h2></h2><p></p>'
 $('dialogContent').firstChild.textContent=title;$('dialogContent').lastChild.textContent=text
 $('cancel').hidden=!action;$('confirm').textContent=action||'Got it'
 return new Promise(resolve=>{
  const d=$('dialog')
  $('confirm').onclick=()=>{d.close();resolve(true)}
  $('cancel').onclick=()=>{d.close();resolve(false)}
  d.oncancel=()=>resolve(false);d.showModal()
 })
}
function work(op,data={}){
 if(!worker){
  worker=new Worker('worker.js')
  worker.onmessage=({data:m})=>{
   if(m.progress!==undefined){$('progress').value=m.progress;return}
   const pair=pending.get(m.id);pending.delete(m.id)
   if(pair)m.error?pair.reject(Error(m.error)):pair.resolve(m.result)
  }
  worker.onerror=e=>cancel(e.message||'Worker error')
 }
 return new Promise((resolve,reject)=>{
  pending.set(++id,{resolve,reject});worker.postMessage({id,op,...data})
 })
}
let probeTicket=0
function cancel(msg='Cancelled'){
 probeTicket++;window.desktop.stopCheck()
 worker?.terminate();worker=null;cache=null
 for(const {reject} of pending.values())reject(Error(msg))
 pending.clear()
}
$('stop').onclick=()=>{meshTools.stop();cancel()}
async function run(msg,fn){
 if(busy)return
 busy=true;$('busytext').textContent=msg;$('progress').value=0;$('busy').hidden=false
 try{await fn()}catch(e){toast(e.message)}finally{busy=false;$('busy').hidden=true;if(preview)schedulePreview()}
}
let filtered=false,pendingPreview=0,renderingLayer=false,previewQueued=false
function prepared(check=false){
 const omit=check&&errors.size>0
 if(!cache||filtered!==omit){
  filtered=omit
  const job=workingJob(j),extra=omit?checkedSupports(job,errors):supports(job)
  const arrays=extra.length?[partRaw,extra]:[partRaw]
  const solved=solvedPoints(j.parts[j.active])
  cache=work('prepare',{arrays,pose:j.pose,layer:profile().layer,job,errors,solved,limit:areaLimit(filterSettings(j))})
 }
 return cache
}
function layerLabel(){
 const el=$('timelineLayer')
 el.style.setProperty('--fill',((el.value-1)/Math.max(1,el.max-1)*100)+'%')
 $('height').textContent=el.value+' / '+el.max+'  ·  '+((+el.value-.5)*profile().layer).toFixed(2)+' mm'
}
// Keep at most one slider render in flight. After a long layer, sample the
// current controls once rather than replaying every intermediate slider event.
function schedulePreview(force=false){
 if(!preview&&!force)return
 previewQueued=true
 if(renderingLayer||pendingPreview)return
 pendingPreview=setTimeout(async()=>{
  pendingPreview=0;previewQueued=false;renderingLayer=true
  try{await showLayer()}finally{
   renderingLayer=false
   if(previewQueued)schedulePreview(true)
  }
 },0)
}
function setPeel(enabled,reorient=true){
 $('peel').classList.toggle('on',enabled)
 $('peel').setAttribute('aria-pressed',String(enabled))
 view.peel(enabled,reorient)
}
$('peel').onclick=()=>{
 if(busy)return
 setPeel(!$('peel').classList.contains('on'))
 showLayer()
}
let showLoops=localStorage.getItem('fdmLoops')!=='off'
$('loopPreview').onclick=()=>{
 if(busy)return
 showLoops=!showLoops
 localStorage.setItem('fdmLoops',showLoops?'on':'off')
 showLayer()
}
function closePreview(){
 $('loopPreview').hidden=$('faceLayer').hidden=true
 clearTimeout(pendingPreview);pendingPreview=0;previewQueued=false
 meshTools.exitSlice()
 if($('peel').classList.contains('on'))setPeel(false,false)
 serial++;preview=false;$('slice').classList.remove('on');view.preview();status()
}
async function showLayer(){
 if(busy)return
 const hollow=meshTools.hollow()
 const fdm=j.mode==='FDM'&&!hollow
 const lineWidth=fdm&&showLoops?profile().nozzle:0
 $('loopPreview').hidden=$('faceLayer').hidden=!fdm
 $('loopPreview').classList.toggle('on',showLoops)
 $('loopPreview').setAttribute('aria-pressed',String(showLoops))
 const token=++serial,i=+$('timelineLayer').value-1
 view.cutAt((i+.5)*profile().layer,profile().layer)
 layerLabel();preview=true;$('slice').classList.add('on')
 try{
  const grid=await prepared()
  if(token!==serial)return
  const pullScenario=tab==='review'&&side.page()==='pull'&&j.mode==='Resin'&&!hollow?pull.scenario():null
  let result=await work('preview',{i,hollow,pullScenario,lineWidth})
  if(token!==serial)return
  if(hollow?.measured){
   result=meshTools.tint(result,grid,i,hollow.measured)
   if(!result)return
  }
  view.preview(grid,i,result.pixels,result.roles,result.loops)
  if(hollow){
   $('status').textContent=(result.measured?tr('2D cut · Wall '+hollow.wall.toFixed(2)+' mm · Open '+result.cavity.toFixed(1)+' mm² · Filled '+result.filled.toFixed(1)+' mm²','二维剖面 · 壁厚 '+hollow.wall.toFixed(2)+' mm · 空腔 '+result.cavity.toFixed(1)+' mm² · 填充 '+result.filled.toFixed(1)+' mm²'):tr('2D estimate · Gold wall '+hollow.wall.toFixed(2)+' mm · Purple cavity '+result.cavity.toFixed(1)+' mm²','二维估算 · 金色壁厚 '+hollow.wall.toFixed(2)+' mm · 紫色空腔 '+result.cavity.toFixed(1)+' mm²'))+(result.marked?tr(' · Marked ',' · 已标记 ')+result.marked.toFixed(1)+' mm²':'')+(result.warnings?tr(' · Open outline',' · 开放轮廓'):'')
   return
  }
  if(pullScenario){$('status').textContent=tr('Pressure · purple to yellow (0–20+ kPa) · aqua supports · red islands','压力 · 紫至黄（0–20+ kPa） · 青色支撑 · 红色孤岛');return}
  $('status').textContent=(result.warnings?'Open outline · approximate fill   /   ':'')+result.count+ (result.count===1?' island':' islands')+'   ·   White model   /   Aqua supports   /   Red islands'+(lineWidth?'   ·   '+tr('Estimated loops','\u4f30\u7b97\u8d70\u7ebf')+' '+lineWidth+' mm':'')
 }catch(e){if(token===serial){cache=null;closePreview();toast(e.message)}}
}
$('timelineLayer').oninput=()=>schedulePreview(true)
$('slice').onclick=()=>{
 if(preview)return closePreview()
 // Only an explicit request from Hollow starts the special colored preview.
 // Scrubbing, stepping and reversing the cut never change workspace or tool.
 if(tab==='prepare'&&meshTools.canPreview()&&!$('meshTools').classList.contains('offPage'))return $('shellSlice').click()
 showLayer()
}
for(const [key,inc] of [['next',1],['prev',-1]])$(key).onclick=()=>{$('timelineLayer').value=+$('timelineLayer').value+inc;showLayer()}
function snapshot(){
 // Scans are immutable. Keep references to inactive scans too, so a
 // single support edit doesn't copy every model's raster footprint.
 const saved=structuredClone({...j,parts:j.parts.map(p=>({...p,alternateRaw:undefined,scan:undefined})),raw:undefined,review:undefined})
 saved.parts.forEach((p,i)=>{p.scan=j.parts[i].scan;p.alternateRaw=j.parts[i].alternateRaw})
 return {...saved,raw:j.raw,review:j.review}
}
function remember(old=snapshot()){
 live.invalidate()
 lastEdit=0
 history.push(old);if(history.length>35)history.shift()
 future.length=0;dirty=true
}
function undo(from,to){
 lastEdit=0
 if(meshTools.drilling()&&!busy){meshTools.drilling().undo(from===future);return}
 if(meshTools.hollow()&&!busy)closePreview()
 if(brush&&!busy&&!view.dragging()){
  brush.undo(from===future);paintPreview();return
 }
 if(!from.length||busy||view.dragging())return
 if(stick)switchTool('select')
 to.push(snapshot())
 const target=from.pop()
 if(target.mode===j.mode&&target.raw===j.raw&&target.active===j.active&&target.review===undefined&&j.review)target.review=j.review
 const switched=j.active!==target.active||j.mode!==target.mode
 if(switched)closePreview()
 const dz=!switched&&j.raw===target.raw&&j.pose.slice(0,14).every((v,i)=>v===target.pose[i])?target.pose[14]-j.pose[14]:0
 layoutIds=[];j=target;dirty=true;revision='';selected=0;refresh(switched,dz)
}
$('undo').onclick=()=>undo(history,future);$('redo').onclick=()=>undo(future,history)
function invalidateLayers(){
 trace.clear()
 live.invalidate()
 printState=null
 cache=null;serial++
 if(preview)schedulePreview()
}
function syncMarkers(){
 clearTimeout(coverageTimer)
 const visible=visibleMarkers(j,links,errors,g)
 items=visible.items;sites=visible.sites;contacts=visible.contacts
 markerOwners=visible.ids.map(id=>j.review.regions[id].owner)
 scanned=!!j.review;warnings=j.review?.warnings||0
 view.markers(contacts,markerOwners)
 panel.update(j.review,items,visible.ids,profile().layer,contacts,j.parts,j.active)
}
function solveIsland(id){
 const i=panel.selected()
 if(i<0||busy||view.dragging())return
 remember()
 markSolved(j,id,contacts[i])
 invalidateLayers();syncMarkers();render()
 toast('Island #'+(id+1)+' marked solved · Ctrl+Z to undo')
}
function restoreIsland(owner,index){
 if(busy||view.dragging()||!j.parts[owner]?.solved?.[index])return
 remember()
 j.parts[owner].solved.splice(index,1)
 invalidateLayers();syncMarkers();render()
 if(!j.review)run('Checking layers',scan)
 else toast('Island restored · Covered areas stay hidden')
}
import {placementIndex} from './placement-index.mjs'
const geometryFor=placementIndex()
let plateGeometry,partRaw
// Only a newly opened document should change the viewport automatically.
function refresh(resetLayer=false,followZ=0,fit=false,changedParts){
 const empty=!j.parts.length
 document.body.classList.toggle('emptyPlate',empty)
 for(const key of ['save','saveAs','export','mcp','Resin','FDM'])$(key).disabled=empty
 if(empty){
  clearTimeout(coverageTimer);invalidateLayers();panel.show(false)
  $('undo').disabled=!history.length;$('redo').disabled=!future.length
  return
 }
 meshTools.reset()
 const oldLayer=+$('timelineLayer').value
 invalidateLayers()
 ;({raw,plateGeometry,g,partRaw}=geometryFor(j))
 assignOwners(j,plateGeometry)
 links=relation(j);if(selected<0?!j.forest?.tips[-selected-1]:pick()?.owner!==j.active)selected=0
 batch.sync();batch.prune()
 const posts=activePosts(j)
 syncAutoRaft(j,g,links)
 syncLinks(j,links)
 reinforce(j,g,links)
 errors=audit(j,g,posts,links);syncMarkers();view.load(j,g,errors,selected,fit,plateGeometry,changedParts)
 let max=g.boundingBox.max.z
 if(j.raft){
  const r=raftProfile(j)
  max=Math.max(max,r.height+r.lip)
 }
 for(const p of posts)max=Math.max(max,p.tip[2]+(p.contactDepth??profile().bite))
 $('timelineLayer').max=Math.ceil(max/profile().layer)
 if(resetLayer)$('timelineLayer').value=Math.round(+$('timelineLayer').max*.45)
 else if(followZ){
  if(preview)$('timelineLayer').value=oldLayer+Math.round(followZ/profile().layer)
 }
 printState=previousCheck(j)
 layerLabel();render()
}
function change(fn,resetLayer=false){remember();fn();refresh(resetLayer)}
// Stage the lift and routing together. Failed picks, cancelled workers and
// empty brush strokes leave the original pose, contacts and history intact.
function supportPlacement(){
 const dz=supportLiftDelta(j,g.boundingBox.min.z)
 const job=dz?snapshot():j
 let positions=partRaw,mesh=g
 if(dz){
  raiseModel(job,dz)
  positions=world(source(job,job.parts[job.active]),job.pose)
  mesh=null
 }
 function up(point){return dz&&point?[point[0],point[1],point[2]+dz]:point}
 function commit(edit){
  remember();j=job;edit()
  if(j.raft&&!j.autoRaft)j.raft=raftFit(j)
  refresh(false,dz)
 }
 return {job,positions,up,commit,get mesh(){
  if(!mesh){mesh=index(positions);mesh.userData.part=job.active}
  return mesh
 }}
}
function status(){
 if(preview)return
 if(meshTools.drilling()){$('status').textContent=tr('Click to place or select · Drag a hole to move · Delete removes it · Ctrl+Z undoes','单击放置或选择 · 拖动移动孔位 · Delete 删除 · Ctrl+Z 撤销');return}
 if(areaTool(tool)){
  $('status').textContent=tr((tool==='box'?'Drag a box':'Draw a loop')+'  ·  Select through  ·  Shift adds  ·  Ctrl subtracts  ·  V to adjust',
   (tool==='box'?'拖动框选':'拖动套索')+'  ·  Shift 加选  ·  Ctrl 减选  ·  V 调整')
  return
 }
 if(batch.multi()){$('status').textContent=tr('Shift / Ctrl + click to toggle  ·  Right-click to edit  ·  Esc to clear','Shift / Ctrl + 单击切换选择  ·  右键编辑  ·  Esc 取消选择');return}
 if(tool==='tree'){$('status').textContent='Click a surface to grow a tree tip   ·   Esc to finish';return}
 if(selected<0&&tool==='select'){$('status').textContent='Right-click to change type   ·   Shift-click to group   ·   Drag to reroute';return}
 if(brush){$('status').textContent='Drag to paint   ·   Shift + drag to erase   ·   Enter to place   ·   Esc to cancel';return}
 if(tab==='prepare'){
  const count=layoutSelection().length
  $('status').textContent=tr(count+' selected   ·   Drag to box select   ·   Shift adds   ·   Ctrl subtracts   ·   Delete', '已选 '+count+' 个   ·   拖动框选   ·   Shift 加选   ·   Ctrl 减选   ·   Delete 删除')
  return
 }
 $('status').textContent=({select:pick()?.stick?'Drag A or B to move a stick end   ·   Ctrl + wheel sizes':selected?'Gold ball moves XY   ·   Blue arrow adjusts Z   ·   Green slides on surface   ·   Ctrl + wheel sizes':'MMB orbit   ·   Shift + MMB pan   ·   Wheel zoom   ·   Click a support to edit',plate:'Click an underside to add a plate trunk   ·   Esc to finish',add:'Click an underside to add a support   ·   MMB orbit   ·   Esc to finish',autoBridge:'Click a model face for auto bridge   ·   Click a support or Shift + click to pick both ends',stick:'Pick two points on models or supports   ·   Enter to create   ·   Esc cancels',remove:'Click a support to erase   ·   Esc to finish'})[tool]
}
function startBridge(){switchTool('bridge')}
const placing=()=>placementName(tool,stick)
function toolPanel(){
 renderPlacement($('placementSetup'),{j,tool,stick,switchTool,finish:()=>switchTool('select'),
  preset(name,grade){
   if(busy)return
   chooseGrade(j,name,grade)
   if(stick&&j.mode==='Resin'){stick.diameter=0;stick.tip=0}
   dirty=true
   toolPanel()
   if(stick)renderStick()
   if(brush)paintPreview()
  }})
}
function switchTool(t){
 if(meshTools.drilling()){meshTools.reset();render()}
 const bridge=t==='bridge'
 if(bridge)t='stick'
 if(busy||t==='surface'&&brush)return
 if(t!=='select'&&!areaTool(t)&&selected){batch.reset();selected=0;view.select(0);render()}
 trace.clear()
 const hadDraft=!!placing()
 if(brush){brush=null;cancelAnimationFrame(paintFrame);view.paintPreview()}
 tool=t
 if(t==='stick'){
  // Switch shape without losing either pick, its host or the active layer.
  if(!stick)stick={points:[null,null],refs:[null,null],next:0,diameter:0,tip:0,bridge}
  else if(stick.bridge!==bridge){
   stick[stick.bridge?'bridgeSize':'stickSize']=stick.diameter
   stick.diameter=stick[bridge?'bridgeSize':'stickSize']||0
   stick[stick.bridge?'savedBridgeTip':'savedStickTip']=stick.tip
   stick.tip=stick[bridge?'savedBridgeTip':'savedStickTip']||0
   stick.bridge=bridge
  }
  switchTab('support');selected=0;view.select(0)
  $('notice').hidden=true
 }else if(stick){
  stick=null;view.stickPreview()
 }
 if(t==='surface'){
  switchTab('support');selected=0;view.select(0)
  brush=new SurfaceBrush(g,j.parts[j.active],brushSettings()[j.mode])
  $('notice').hidden=true
 }
 if(t!=='select'&&tab!=='support')switchTab('support')
 for(const b of all('[data-tool]'))b.classList.toggle('on',b.dataset.tool===(stick?.bridge?'bridge':t))
 $('autoBridge')?.classList.toggle('on',t==='autoBridge')
 $('view').style.cursor=t==='select'?'default':'crosshair';view.selectionMode();status()
 if(hadDraft||placing()){render();side.update(true)}
}
function schedulePaint(){
 cancelAnimationFrame(paintFrame)
 paintFrame=requestAnimationFrame(paintPreview)
}
function paintNeighbors(){
 const posts=activePosts(j)
 return j.mode==='FDM'&&j.forest?posts.concat(j.forest.tips.map(t=>({tip:t.p}))):posts
}
function paintPreview(){
 if(!brush)return
 const s=profile()
 brush.inset=Math.max(.22,.6*(j.mode==='FDM'?(placementContact(j,'surface')?.tip??s.tip*s.scale):dimensions(j,'surface').tip))
 const {tips,limited,rimCount,interiorCount}=brush.layout(paintNeighbors())
 view.paintPreview(brush.cells,tips,brush.rim?rimCount:0)
 $('rimCount').textContent=rimCount>600?'600+':rimCount
 $('interiorCount').textContent=interiorCount>600?'600+':interiorCount
 const info=$('paintInfo'),blocked=limited||brush.full
 info.classList.toggle('warn',!!blocked)
 info.textContent=blocked?'Large patch. Increase spacing or paint in smaller sections.':
  !brush.rim&&!brush.interior?'Choose Rim or Interior to preview and place contacts.':
  tips.length?'Only checked groups will be placed. Blocked routes will be skipped.':
  brush.cells.length?'Near existing tips. Reduce spacing or paint another area.':'Drag on the active model. Shift + drag erases paint.'
 $('paintTotal').textContent=tips.length+(limited?'+':'')+' tips'
 $('applyPaint').disabled=!!blocked||!tips.length
 $('undoPaint').disabled=$('undo').disabled=!brush.strokes.length
 $('redo').disabled=!brush.future.length
}
function renderSurface(){
 const el=$('surfaceSetup')
 el.hidden=!brush
 if(!brush){el.replaceChildren();return}
 if(brush.g!==g||brush.part!==j.parts[j.active]){
  brush=new SurfaceBrush(g,j.parts[j.active],brushSettings()[j.mode])
 }
 el.innerHTML=`<h3>Surface support<span id="paintTotal"></span></h3>
 <div class="pair segment">${button('paintAdd','paintbrush','Paint','bare '+(!brush.erase?'on':''))}${button('paintErase','eraser','Erase','bare '+(brush.erase?'on':''))}</div>
 ${field('brushDiameter','Brush Ø',brush.diameter,.5,30,.5,'mm','Diameter of the next stroke on the surface.')}
 ${field('brushAngle','Normal limit',brush.angle,0,75,1,'°','Maximum tilt from the first face in each stroke. Lower values stay on flatter surfaces.')}
 <div class="paintDensity">
 <div class="paintLegend">Contacts<span>Spacing</span></div>
 ${[['rim','Rim','brushRimSpacing','rimSpacing'],['interior','Interior','brushSpacing','spacing']].map(([group,label,id,key])=>`
  <div class="paintRow">
   <label title="Include ${label.toLowerCase()} contacts in preview and placement"><input id="use${label}" type="checkbox" ${brush[group]?'checked':''}><i class="${group}Key"></i>${label}<b id="${group}Count"></b></label>
   ${field(id,'',brush[key],.35,30,.1,'mm',group==='rim'?'Target spacing along each painted outline. Smaller values add more contacts.':'Minimum interior spacing. Smaller values add more contacts.')}
  </div>`).join('')}
 <p class="hint">Rim follows the painted outline. Lower spacing adds more tips.</p>
 </div>
 <div class="pair">${button('undoPaint','undo-2','Undo stroke')}${button('cancelPaint',null,'Cancel')}</div>
 <p class="hint" id="paintInfo" role="status"></p>
 ${button('applyPaint','check','Place supports','wide primary','Route the visible contacts on this model (Enter)')}`
 for(const [id,key] of [['useRim','rim'],['useInterior','interior']]){
  $(id).onchange=e=>{
   if(!brush||busy)return
   brush[key]=e.target.checked
   paintPreview()
  }
 }
 for(const [id,key] of [['brushDiameter','diameter'],['brushSpacing','spacing'],['brushRimSpacing','rimSpacing'],['brushAngle','angle']]){
  if(id==='brushSpacing'||id==='brushRimSpacing'){
   $(id).setAttribute('aria-label',id==='brushSpacing'?'Interior spacing':'Rim spacing')
   $(id).oninput=e=>{
    if(!brush||busy||!e.target.value)return
    brush[key]=number(e.target);schedulePaint()
   }
  }
  $(id).onchange=e=>{
   if(busy||!brush)return
   brush[key]=number(e.target);e.target.value=brush[key]
   brushSettings()[j.mode]={...brushSettings()[j.mode],[key]:brush[key]}
   if(key==='angle')brush.rebuild()
   paintPreview()
  }
 }
 for(const id of ['paintAdd','paintErase'])bind(id,()=>{
  brush.erase=id==='paintErase'
  $('paintAdd').classList.toggle('on',!brush.erase);$('paintErase').classList.toggle('on',brush.erase)
 })
 bind('undoPaint',()=>undo(history,future))
 bind('cancelPaint',()=>switchTool('select'))
 bind('applyPaint',applyPaint)
 paintPreview()
}
async function applyPaint(traced){
 if(busy||!brush&&!traced||view.dragging())return
 const {tips,limited}=traced?{tips:traced}:brush.layout(paintNeighbors())
 if(!tips.length||limited||brush?.full)return
 let placed=0
 await run('Routing painted supports',async()=>{
  const placement=supportPlacement()
  if(placement.job.mode==='FDM'){
   const request=workingJob(placement.job)
   if(!request.forest)request.treeOptions=automaticOptions(request)
   const forest=await work('forest',{raw:placement.positions,job:request,edit:{action:'paint',contacts:tips.map(placement.up),preset:traced?undefined:placementContact(j,'surface')}})
   placed=forest.tips.length-(j.forest?.tips.length||0)
   if(placed<=0)return toast('No clear FDM tree routes. Previous layout kept.')
   placement.commit(()=>{j.treeOptions=request.treeOptions;setForest(j,forest);selected=0})
   return toast(placed+' placed · '+(tips.length-placed)+' blocked · Ctrl+Z to undo')
  }
  const grade=traced?'Auto':placementGrade(placement.job,'surface')
  const result=await work('paint',{raw:placement.positions,tips:tips.map(placement.up),job:workingJob(placement.job),grade})
  placed=result.added.length
  if(!placed)return toast('No clear route. Try a different patch or a smaller minimum trunk.')
  placement.commit(()=>{
   j.posts.push(...ownPosts(j,result.added));j.next=result.next
  })
  toast(placed+' placed · '+result.skipped+' blocked · Ctrl+Z to undo')
 })
 if(placed){
  switchTool('select')
  if(traced)await run(tr('Checking reinforced overhangs','正在检查补强区域'),scan)
 }
}
function stickPick(point,ref=null){
 if(!stick||busy)return
 if(!point)return toast('Click the model, a support or a focused island.')
 if(stick.next===null)return toast('Choose A or B to replace an endpoint, or confirm.')
 stick.refs[stick.next]=ref
 stick.points[stick.next]=point.slice()
 stick.next=!stick.points[0]?0:!stick.points[1]?1:null
 $('notice').hidden=true
 renderStick()
}
function draftConnector(job,mesh,points){
 return proposedStick(job,mesh,points,stick.diameter,stick.refs,stick.bridge,false,null,
  {grade:placementGrade(job,placing()),tip:stick.tip,fdmPreset:placementContact(job,placing())})
}
function confirmStick(){
 if(!stick||busy||view.dragging())return
 const placement=supportPlacement()
 const {post,error,warning}=draftConnector(placement.job,placement.mesh,stick.points.map(placement.up))
 if(!post||error)return toast(error||'Pick both endpoints first.')
 switchTool('select')
 placement.commit(()=>{
  activate(j,post.owner)
  if(warning)post.acceptedContact=true
  j.posts.push(post);j.next++;selected=post.id
 })
 toast((post.stick?'Stick #':'Bridge #')+post.id+' created · '+(warning?warning:'Drag either end to adjust'))
}
function stickField(id,diameter){
 const {stem,min}=stickSize(j.mode,profile(),diameter||(j.mode==='FDM'?Math.max(.3,1.6*profile().nozzle):0))
 const help='Sizes this stick only. Minimum '+min+' mm'+(j.mode==='FDM'?' including the nozzle width.':'.')
 return field(id,'Center Ø',stem,min,20,.05,'mm',help)
}
import {pullPanel} from './pull-panel.mjs'
import {allowsPeelAssist} from './peel-assist.mjs'
import {shaftMinimum,gradeOf,applyPreset,resizeResin,connectorMinimum} from './strength.mjs'
function connectorFields(post){
 if(j.mode==='FDM')return stick.bridge?bridgeField(post):stickField('stickDiam',stick.diameter)
 const size=dimensions(j,placing(),stick)
 const d=post&&dims(j,post,links)
 const auto=stick.bridge&&!size.width
 const stem=d?.stem??(size.width||Math.max(profile().minBridge,profile().stem*profile().scale,size.tip))
 const title=stick.bridge?tr('Trunk Ø','支柱直径'):tr('Center Ø','中部直径')
 return field('stickDiam',title+(auto?tr(' · Auto',' · 自动'):''),stem,connectorMinimum,20,.01,'mm',
  tr('Size this connector down to 0.10 mm. Narrowing the center also limits both tips.','单独调整至 0.10 mm。缩小中段时也会限制两端直径。'))+
  field('connectorTip',tr('Both tips Ø','两端接触直径'),d?.tip??size.tip,.04,5,.01,'mm',
   tr('Sets both model contacts. Support joins keep the full center width.','设置两端接触模型的直径。连接其他支撑时保持中段直径。'))+
  (stem<.2?'<div class="hint warn">'+tr('Very thin connector. Check the printed strength.','连接较细，请检查打印强度。')+'</div>':'')
}
function bridgeField(post){
 const s=profile()
 const stem=post?dims(j,post,links).stem:Math.max(shaftMinimum(s,true,j.mode),stick.diameter||s.stem*s.scale,
  j.mode==='FDM'?Math.max(2.25*s.nozzle,s.tip*s.scale):.15*s.scale)
 return field('stickDiam',stick.diameter?'Trunk Ø':'Trunk Ø · Auto',stem,0,20,.05,'mm',
  'Sizes only this bridge. Zero restores automatic sizing based on the two endpoints.')
}
function renderStick(){
 const el=$('stickSetup')
 el.hidden=!stick
 $('placeIsland').textContent=stick?'Use point':'Add here'
 $('placeIsland').title=stick?'Pick the focused island as the next endpoint':'Place a support at the focused island'
 if(!stick){el.replaceChildren();return}
 const {post,error,warning,length}=draftConnector(j,g,stick.points)
 view.stickPreview(stick.points,post,error||warning)
 const ready=!!post&&!error
 const next=stick.next===0?'A':'B'
 const note=warning==='Exceeds maximum branch tilt'?warning:warning?(stick.bridge?'This bridge intersects the model. You can create it anyway or reposition an endpoint.':'This stick intersects the model. You can create it anyway or reposition an endpoint.'):
  error?error+' · Pick A or B again.':ready?'Clear path. Check both ends, or choose A or B to reposition.':'Pick '+next+' on the model or a support. Change layers between picks if needed.'
 el.innerHTML=`<h3>${stick.bridge?'Manual bridge':'Straight stick'}<span>${length?length.toFixed(2)+' mm':'Two endpoints'}</span></h3>
 <div class="pair segment"><button id="draftBridge" class="bare ${stick.bridge?'on':''}">Bridge</button><button id="draftStick" class="bare ${stick.bridge?'':'on'}">Stick</button></div>
 ${stick.points.map((pt,i)=>`<button id="end${i}" class="pickEnd ${stick.next===i?'on':''}"><b>${i?'B':'A'}</b><span>${stick.refs[i]?.kind==='Tree'?'FDM tree':stick.refs[i]?'Support #'+stick.refs[i].id:pt?pt.map(x=>x.toFixed(3)).join('  '):'Pick on surface'}</span></button>`).join('')}
 ${connectorFields(post)}
 <p class="hint ${error||warning?'warn':''}" role="status">${note}</p>
 <div class="pair"><button id="cancelStick">Cancel</button><button class="primary" id="confirmStick">${stick.bridge?'Create bridge':'Create stick'}</button></div>`
 for(const i of [0,1])$('end'+i).onclick=()=>{stick.next=i;renderStick()}
 $('draftBridge').onclick=startBridge
 $('draftStick').onclick=()=>switchTool('stick')
 $('stickDiam').onchange=e=>{
  if(!stick||busy)return
  stick.diameter=number(e.target)
  if(j.mode==='Resin'&&stick.diameter<+$('connectorTip').value)stick.tip=stick.diameter
  toolPanel();renderStick()
 }
 if($('connectorTip'))$('connectorTip').onchange=e=>{
  if(!stick||busy)return
  stick.tip=number(e.target)
  if(stick.tip>+$('stickDiam').value)stick.diameter=stick.tip
  toolPanel();renderStick()
 }
 $('confirmStick').disabled=!ready
 if(warning){
  $('confirmStick').textContent='Create anyway'
  $('confirmStick').classList.add('override')
 }
 $('confirmStick').onclick=confirmStick
 $('cancelStick').onclick=()=>switchTool('select')
}
function layoutSelection(){
 return tab==='prepare'&&layoutIds.includes(j.active)&&layoutIds.every(i=>j.parts[i])?layoutIds:[j.active]
}
function selectParts(ids,shift=false,ctrl=false,box=false){
 if(busy||view.dragging()||tab!=='prepare')return
 const previous=layoutSelection(),set=new Set(shift||ctrl?previous:[])
 for(const i of ids){
  if(ctrl||shift&&!box&&set.has(i))set.delete(i)
  else set.add(i)
 }
 const next=set.size?[...set]:[j.active]
 const i=next.includes(j.active)&&box?j.active:next.at(-1)
 if(i===j.active&&next.length===previous.length&&next.every(k=>previous.includes(k)))return
 layoutIds=next
 if(preview)closePreview()
 if(tool!=='select')switchTool('select')
 if(i!==j.active)activate(j,i)
 selected=0;revision=''
 refresh(false,0,false,new Set([i]))
}
function choosePart(i,event){
 if(busy||view.dragging())return
 if(tab==='prepare')return selectParts([i],event?.shiftKey,event?.ctrlKey)
 if(i===j.active)return
 closePreview();switchTool('select')
 activate(j,i);selected=0;revision=''
 refresh(true)
}
function layoutLift(dz){
 const id=layoutSelection().find(i=>configFor(j,i).forest||j.posts.some(p=>p.owner===i))
 return id===undefined?dz:liftDelta(localJob(j,id),dz)
}
let modelClipboard
function modelCommand(key){
 if(busy||view.dragging()||meshTools.drilling()||meshTools.hollow())return
 try{
  if(key==='c'){
   modelClipboard=copyModels(j,layoutSelection())
   toast(tr('Models copied','已复制模型')+' · '+modelClipboard.length)
   return
  }
  const items=key==='d'?copyModels(j,layoutSelection()):modelClipboard
  if(!items?.length)return toast(tr('Copy a model first.','请先复制模型。'))
  const next=snapshot(),ids=pasteModels(next,items)
  closePreview();remember();j=next;layoutIds=ids;selected=0;demo=false;revision=''
  refresh(true);view.frame()
  toast(tr('Models pasted','已粘贴模型')+' · '+ids.length)
 }catch(error){toast(error.message)}
}
function deleteModels(){
 if(tab!=='prepare'||busy||view.dragging()||meshTools.drilling()||meshTools.hollow())return
 const ids=layoutSelection()
 closePreview();meshTools.reset()
 remember();layoutIds=[];selected=0;revision=''
 if(ids.length===j.parts.length){
  j={parts:[],posts:[],active:-1,raw:new Float32Array(),pose:j.pose,mode:j.mode,settings:j.settings,printer:j.printer,customVolume:j.customVolume,beds:j.beds}
 }else removeParts(j,ids)
 refresh(true)
}
async function scaleSelection(factor,confirm=false){
 const ids=layoutSelection(),before=j,percent=+(factor*100).toFixed(3)
 if(!Number.isFinite(factor)||Math.abs(factor-1)<1e-7){refresh();return}
 const clear=ids.some(i=>{
  const p=j.parts[i],c=configFor(j,i)
  return c.forest||c.raft||p.other?.posts.length||p.other?.config.forest||p.other?.config.raft||
    p.solved?.length||p.other?.solved?.length||p.scan||p.other?.scan||i===j.active&&j.review||j.posts.some(t=>t.owner===i)
 })
 if((clear||confirm)&&!await ask(tr('Scale selection?','缩放所选模型？'),
  tr((ids.length===1?'Scale this model':'Scale these '+ids.length+' models together')+' to '+percent+'%? This clears supports, rafts and island records for the selection in both profiles. Ctrl+Z restores them.',
   '将选中的 '+ids.length+' 个模型整体缩放至 '+percent+'%。将清除所选模型两种工艺的支撑、底筏和孤岛记录。Ctrl+Z 可撤销。'),
  clear?tr('Scale and clear','缩放并清除'):tr('Apply scale','应用缩放'))){refresh();return}
 if(before!==j)return
 const job=snapshot()
 try{scaleParts(job,ids,factor,view.activeBox)}catch(e){refresh();return toast(e.message)}
 remember(j);j=job;refresh(true)
 return true
}
async function landModel(face){
 if(busy||view.dragging()||j.mode!=='FDM')return
 const pose=face?await chooseBedFace($,ask,j):bedPose(j)
 if(!pose)return
 if(pose.every((x,i)=>Math.abs(x-j.pose[i])<1e-8))return
 const ids=j.posts.filter(p=>p.owner===j.active||p.anchorOwner===j.active).map(p=>p.id)
 if((j.forest||ids.length||j.raft)&&!await ask('Clear FDM supports?', 'Landing clears this model’s FDM supports, attached connectors and raft. Ctrl+Z restores them.', 'Clear and land'))return
 change(()=>{
  dropPosts(ids);j.forest=undefined;j.raft=null
  moveModel(j,pose)
  j.review=undefined;delete j.parts[j.active].scan
 },true)
}
async function place(pose){
 const m=placementDelta(j,pose),ids=layoutSelection(),active=j.active,job=snapshot()
 const tilted=Math.abs(m.elements[10]-1)>1e-7
 const reroute=tilted&&ids.some(i=>configFor(j,i).forest)
 async function apply(){
  for(const i of ids){
   activate(job,i)
   const next=i===active?pose:m.clone().multiply(new T.Matrix4().fromArray(job.pose)).toArray()
   const f=job.forest
   if(f&&tilted)job.forest=undefined
   moveModel(job,next)
   if(f&&tilted){
    job.forest={...f,tips:f.tips.map(t=>({...t,p:arr(vec(t.p).applyMatrix4(m)),offset:null}))}
    const positions=world(source(job,job.parts[i]),next)
    setForest(job,await work('forest',{raw:positions,job:workingJob(job),edit:{action:'rebuild'}}))
   }
  }
  activate(job,active)
  remember(j);j=job
 }
 if(reroute)await run('Routing FDM trees',apply)
 else try{await apply()}catch(e){refresh();return toast(e.message)}
 refresh(false,0,false,new Set(ids))
 if(j===job&&ids.some(i=>configFor(j,i).forest||j.posts.some(p=>p.owner===i)))toast('Supports moved with the model. Review clearance before printing.')
}
async function orient(){
 if(busy||view.dragging())return
 const tilt=number($('maxTilt')),lift=Math.max(g.boundingBox.min.z,j.supportLift)
 let score
 await run('Comparing orientations',async()=>{
  score=await work('orient',{raw:partRaw,mode:j.mode,lift,tilt,angle:profile().angle})
 })
 if(!score)return
 if(score.best===score.original||score.best.cost>=score.original.cost-.0001)return toast('The current orientation scored best.')
 const prompt=activePosts(j).length||j.forest?'Applying clears supports on this profile. The other profile is unchanged.':'The other profile is unchanged.'
 if(!await ask('Auto orient','Projected overhang area · '+score.original.area.toFixed(1)+' → '+score.best.area.toFixed(1)+' mm² · '+prompt,'Apply orientation'))return
 const rotation=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(score.best.up),vec([0,0,1])))
 const pose=rotation.multiply(new T.Matrix4().fromArray(j.pose))
 const b=meshGeometry(world(source(j,j.parts[j.active]),pose.elements)).boundingBox
 const d=g.boundingBox.getCenter(new T.Vector3()).sub(b.getCenter(new T.Vector3()))
 d.z=lift-b.min.z
 pose.premultiply(new T.Matrix4().makeTranslation(...arr(d)))
 change(()=>{
  j.posts=j.posts.filter(p=>p.owner!==j.active);j.raft=null;j.forest=undefined;j.review=null
  delete j.parts[j.active].solved
  moveModel(j,pose.toArray())
 },true)
}
function switchTab(t){
 if(tab==='prepare'&&t!=='prepare'){const picking=meshTools.drilling();meshTools.reset();if(picking)render()}
 if(t!=='support')trace.clear()
 const hadGroup=layoutIds.length>1
 if(t!=='prepare')layoutIds=[]
 tab=t
 $('tools').classList.toggle('layoutTools',t==='prepare')
 if(hadGroup&&t!=='prepare')render()
 if($('models').matches(':popover-open'))$('models').hidePopover()
 if((placing()||areaTool(tool))&&t!=='support'&&!busy)switchTool('select')
 if(t==='prepare'){
  const cleared=!!selected
  batch.reset();closePreview();switchTool('select');selected=0;view.select(0)
  if(cleared)render()
 }
 view.placement(t==='prepare'?gizmo:null)
 view.overhang(t==='support'&&overhang,profile().angle)
 status()
 for(const b of all('[data-tab]')){
  b.classList.toggle('on',b.dataset.tab===t);$(b.dataset.tab).hidden=b.dataset.tab!==t
 }
 side.update(true)
 if(preview)schedulePreview()
}
import {strengthUI} from './strength-ui.mjs'
import {areaTool} from './area-select.mjs'
const batch=strengthUI(()=>({j,g,links,errors,selected,locked:busy||view.dragging()}),id=>{
 if(tool!=='select'&&!areaTool(tool))switchTool('select')
 select(id,true)
 if(id)side.update(true)
},change,toast,ask,refresh,removeGroup,(ids,offset)=>treeEdit({action:'offset',ids,offset:Math.hypot(...offset)>.01?offset:null}))
function select(id,keep=false){
 if(!keep)batch.reset()
 selected=id
 if(pick()&&j.parts[pick().owner])activate(j,pick().owner)
 view.select(id)
 if(id&&tab==='review')switchTab('support')
 render()
}
function remove(id){removeGroup([id])}
function dropPosts(ids){
 const removed=withConnectors(j.posts,ids)
 j.posts=j.posts.filter(p=>!removed.has(p.id))
 for(const p of j.posts)if(removed.has(p.parent))p.parent=0
 selected=0
 if(removed.size>ids.length)toast('Removed with attached connectors · Ctrl+Z to undo')
}
function removeGroup(group){
 if(busy||view.dragging())return
 const ids=group.filter(id=>id<0).map(id=>-id-1)
 const posts=group.filter(id=>id>0&&links.byId.get(id)?.owner===j.active)
 if(ids.length)return treeEdit({action:'delete',ids,posts})
 if(posts.length)change(()=>dropPosts(posts))
}
function focusIsland(i){
 const point=items[i]
 if(!point)return
 $('notice').hidden=true
 activate(j,markerOwners[i])
 if(selected>0&&pick()?.owner!==markerOwners[i])selected=0
 if(tab==='support'){
  if(selected)switchTool('select')
  else if(tool!=='plate'&&tool!=='autoBridge'&&!stick&&!brush)switchTool('add')
 }
 view.select(selected);render()
 $('timelineLayer').value=Math.floor(point[2]/profile().layer)+1
 const span=Math.max(0,...sites[i].map(s=>vec(s).distanceTo(vec(point))*2))
 view.focusIsland(contacts[i]||point,span)
 showLayer()
}
$('deleteIsland').onclick=async()=>{
 const i=panel.selected()
 if(busy||view.dragging()||!contacts[i]||markerOwners[i]!==j.active)return
 if(stick||brush||meshTools.drilling()||meshTools.hollow())return toast(tr('Finish the current placement first.','请先完成当前放置。'))
 try{
  if(await meshTools.deleteIsland(contacts[i],panel.region())){
   await run('Checking islands',scan)
   if(j.review)toast(tr('Geometry removed · '+items.length+' islands left · Ctrl+Z to undo','已删除几何体 · 剩余 '+items.length+' 个孤岛 · Ctrl+Z 撤销'))
  }
 }catch(e){toast(e.message)}
}
function addFocused(bridge=false,i=panel.selected()){
 if(busy||!items[i])return
 if(brush)return toast('Place or cancel the painted area before adding a single support.')
 if(stick)return stickPick(contacts[i])
 if(markerOwners[i]!==j.active){activate(j,markerOwners[i]);render()}
 const contact=contacts[i]
 if(!contact)return toast('The surface has changed. Check islands again to locate this face.')
 const existing=activePosts(j).find(p=>vec(p.tip).distanceTo(vec(contact))<.02)
 if(existing){
  switchTool('select');select(existing.id)
  return toast('A support already touches this spot. Adjust its joints.')
 }
 if(tool==='tree')return treeEdit({action:'add',point:contact})
 add(contact,bridge,true)
}
function snapState(){
 if(batch.multi())return {hint:tr("Select one support to snap.","请选择一根支撑吸附。")}
 const i=panel.selected(),p=pick()
 if(selected<0&&contacts[i])return {post:{tree:true}}
 if(!p||i<0)return {hint:p?'Select an island in the floating list':'Select a support first'}
 if(!contacts[i])return {error:'Check islands to refresh the surface.'}
 return proposedSnap(j,g,p,contacts[i],markerOwners[i])
}
function updateSnapButtons(state=snapState()){
 const {post,warning,error,hint}=state
 const message=warning?warning+'.':error
 for(const id of ['snapHere','snapIsland']){
  const button=$(id)
  if(!button)continue
  button.disabled=!post
  button.classList.toggle('override',!!warning)
  button.title=message||hint||'Move this support’s upper tip to the focused island'
  const label=warning?'Snap anyway':'Snap here'
  button.querySelector('span').textContent=label+(id==='snapHere'&&selected>0?' · #'+selected:'')
  const note=$(id+'Note')
  note.hidden=!message
  note.textContent=message||''
  button.onclick=snapFocused
 }
}
function snapFocused(event){
 if(busy||view.dragging())return
 if(selected<0&&contacts[panel.selected()])return treeEdit({action:'move',id:-selected-1,point:contacts[panel.selected()]})
 const state=snapState(),{post,warning}=state
 // A resize may have changed the check since the button was drawn.
 if(!post||warning&&!event.currentTarget.classList.contains('override'))return updateSnapButtons(state)
 const p=pick()
 change(()=>{
  if(warning)post.acceptedContact=true
  else delete post.acceptedContact
  j.posts[j.posts.indexOf(p)]=post
 })
 switchTool('select')
 toast('Support #'+p.id+' snapped to the island'+(warning?' · Intersection flagged in Review':''))
}
function removeIntersections(){
 const ids=intersecting(j,g,errors,links)
 if(!ids.size||busy||view.dragging())return
 const result=withoutPosts(j,g,ids)
 change(()=>{
  j.posts=result.posts
  for(const i of result.affected){
   const c=configFor(j,i)
   if(c.raft&&!c.autoRaft)c.raft=raftFit(j,i)
  }
 })
 toast(ids.size+' intersecting removed'+(result.recovered?' · '+result.recovered+' branches rerouted':'')+
  (result.lost?' · '+result.lost+' unsupported branches removed':'')+' · Ctrl+Z to undo')
}
function add(tip,bridge,island=false){
 const id=owner(j,g,tip)
 if(id!==j.active){activate(j,id);selected=0;view.select(0);render()}
 if(j.mode==='FDM'&&!bridge)return treeEdit({action:'add',point:tip,solo:tool==='plate'})
 const placement=supportPlacement(),{mesh,up,commit}=placement
 const fdmPreset=bridge&&placementContact(placement.job,'bridge')
 const job=fdmPreset?{...placement.job,settings:{...placement.job.settings,FDM:{...placement.job.settings.FDM,...fdmPreset}}}:placement.job
 const seed=makePost({...job},up(tip),null,true,island)
 if(!seed)return toast('Not enough height above the plate for this gap.')
 if(fdmPreset)seed.fdmPreset=fdmPreset
 applyPreset(job,seed,placementGrade(job,placing()||'add'))
 const floorOnly=!bridge&&(tool==='plate'||(job.mode==='Resin'&&job.plateOnly))
 const p=floorOnly?plateRoute(job,mesh,seed):bridge?route(job,mesh,seed,job.posts,{intent:'bridge',thorough:true,allowJoin:job.mode!=='FDM'}):automaticRoute(job,mesh,seed,job.posts,{island})
 if(!p){
  if(floorOnly)return toast('No clear path to the plate. Try another point or choose Bridge.')
  if(island)return toast(bridge?'No clear bridge here. Try Add here for automatic routing.':'No clear plate or bridge route. No post added. Select a support and try Snap here.')
  return toast(bridge?'No clear bridge here.':'Plate and bridge blocked. Try a nearby face or a smaller minimum trunk.')
 }
 p.owner=job.active
 refineTapers(job,mesh,job.posts,[p])
 if(island)p.reason='Island'
 commit(()=>{j.next++;p.owner=j.active;j.posts.push(p);selected=p.id})
 if(island)switchTool('select')
 if(errors.has(p.id))toast('Review support · '+errors.get(p.id))
 else if((island||!bridge)&&(p.bridge||p.parent))toast(p.parent?'Joined a nearby trunk':'Plate blocked · Added a model bridge')
}
function convertToPlate(){
 const original=pick()
 if(!original||view.dragging()||busy)return
 const result=toPlate(j,g,original)
 if(!result)return toast('No clear path to the plate. Original support kept.')
 change(()=>{
  j.posts[j.posts.indexOf(original)]=result
  if(j.raft&&!j.autoRaft)j.raft=raftFit(j)
 })
 switchTool('select')
 toast('Converted to a plate trunk. The upper contact stays pinned.')
}
function finish(orig){
 const issue=orig.bridge&&audit(j,g,[pick()],links).get(orig.id)
 if(issue&&!connectorWarning(issue)){
  j.posts[j.posts.indexOf(pick())]=orig;refresh()
  return toast(issue+' · Previous endpoint restored')
 }
 const old=snapshot();old.posts[old.posts.findIndex(p=>p.id===orig.id)]=orig
 if(orig.rib)pick().manual=true
 if(pick().tip.some((n,i)=>n!==orig.tip[i])){
  if(!pick().tipLink)delete pick().owner
  delete pick().acceptedContact
 }
 if(pick().bridge&&pick().root.some((n,i)=>n!==orig.root[i]))delete pick().anchorOwner
 assignOwners(j,g)
 if(pick().owner!==j.active){activate(j,pick().owner);remember(old);refresh();return}
 remember(old);recheck(pick())
 if(errors.has(selected))toast(errors.get(selected)+' · Adjust or undo')
}
// Rebuild just the pad after a joint edit. Only a transition between feet
// with and without a raft changes the geometry of all the other posts.
function refitFoot(p){
 if(p.bridge||p.parent||!j.autoRaft)return false
 const hadRaft=!!j.raft
 if(!syncAutoRaft(j,g,links))return false
 if(hadRaft!==!!j.raft){refresh();return true}
 view.updateRaft(j.active)
 return false
}
function recheck(p){
 if(j.posts.some(q=>q.tipLink||q.rootLink)){refresh();return}
 if(refitFoot(p))return
 if(!p.parent&&!p.bridge)reinforce(j,g,links,q=>view.update(q))
 invalidateLayers()
 const affected=[p,...j.posts.filter(q=>q.parent===p.id)]
 for(const q of affected)errors.delete(q.id)
 for(const [id,msg] of audit(j,g,affected,links))errors.set(id,msg)
 syncMarkers();view.select(p.id);render()
}
let lastEdit=0,lastEditId,coverageTimer
function proximity(p){
 return !errors.has(p.id)&&j.mode==='Resin'&&tightPosts({...j,posts:[p]},g,errors,links).length>0
}
function sizeHint(p){
 const {tip,trunk}=dims(j,p,links)
 return 'Contact Ø '+tip.toFixed(2)+' mm · '+(p.stick?'Center':'Actual shaft')+' Ø '+trunk.toFixed(2)+' mm'
}
function diameter(value){
 const p=pick();if(!p)return
 const gradeBefore=j.mode==='Resin'&&!p.stick&&gradeOf(p,dims(j,p,links),j.resinTypes)
 if(j.mode==='Resin'&&p.bridge&&value){
  const q={...p}
  resizeResin(j,q,'shaft',value)
  value=q.ResinDiameter
  if(value===dims(j,p,links).stem&&q.bridgeTip===p.bridgeTip){
   if($('diam'))$('diam').value=value
   return
  }
 }else if(p.stick){
  value=stickSize(j.mode,profile(),value,p.bridgeTip).stem
  if(value===dims(j,p,links).stem){
   if($('diam'))$('diam').value=value
   return
  }
 }else if(p.bridge&&value){
  // Keep the selected field in sync with the preview's height/nozzle floor.
  value=dims(j,{...p,[j.mode+'Diameter']:value},links).stem
  if(value===p[j.mode+'Diameter']){
   if($('diam'))$('diam').value=+value.toFixed(4)
   return
  }
 }else value=value?Math.max(profile().minStem,value):0
 const now=performance.now()
 if(now-lastEdit>300||!dirty||future.length||lastEditId!==p.id)remember()
 lastEdit=now;lastEditId=p.id
 if(j.mode==='Resin'&&p.bridge&&value)resizeResin(j,p,'shaft',value)
 else p[j.mode+'Diameter']=value
 p.manual=true
 if(j.mode==='Resin'&&!p.stick){delete p.grade;p.fixedShaft=!!value}
 if(refitFoot(p))return
 if(!p.parent&&!p.bridge)reinforce(j,g,links,q=>view.update(q))
 view.update(p)
 const before=errors.get(p.id),msg=audit(j,g,[p],links).get(p.id)
 if(msg)errors.set(p.id,msg);else errors.delete(p.id)
 const changed=before!==msg
 if(changed)syncMarkers()
 else if(j.review?.regions.length){
  clearTimeout(coverageTimer)
  coverageTimer=setTimeout(()=>{
   const remaining=items.length
   syncMarkers()
   if(remaining!==items.length)render()
   else updateSnapButtons()
  },80)
 }
 const hadCheck=!!printState
 invalidateLayers();view.select(p.id)
 if(changed||hadCheck||!$('diam')||p.bridge&&j.mode==='Resin'||gradeBefore&&gradeBefore!==gradeOf(p,dims(j,p,links),j.resinTypes)){
  render()
  lastEdit=now;lastEditId=p.id
 }
 else{
  $('undo').disabled=false;$('redo').disabled=true
  $('diam').value=+dims(j,p,links).stem.toFixed(4)
  if($('proximity'))$('proximity').hidden=!proximity(p)
  if(!msg)document.querySelector('#selection .hint').textContent=sizeHint(p)
 }
}
function resize(d){
 if(stick){
  const el=$('stickDiam')
  el.value=(Number(el.value)+.05*d).toFixed(3)
  el.dispatchEvent(new Event('change'))
  return
 }
 diameter(Math.round((dims(j,pick(),links).stem+.05*d)*100)/100)
}
import {modelSwatch} from './model-colors.mjs'
import {settingMenu} from './setting-menu.mjs'
import {transferNumber,updateProfileNumber,transferable} from './transfer-setting.mjs'
const copyMenu=settingMenu({job:()=>j,number,toast,layoutSelection,
 locked:()=>busy||view.dragging()||meshTools.drilling()||meshTools.hollow()||document.querySelector('dialog[open]'),
 mark(ids,color){
  const changed=ids.filter(i=>j.parts[i]&&(j.parts[i].colorTag||null)!==color)
  if(!changed.length)return
  remember()
  for(const i of changed){
   if(color)j.parts[i].colorTag=color
   else delete j.parts[i].colorTag
   view.recolor(i)
  }
  render()
 },
 apply(ids,setting){
  if((brush||stick)&&ids.includes(j.active))return toast(tr('Finish the current placement first.','请先完成当前放置。'))
  const job=snapshot()
  try{
   const {changed,rebuild,created}=transferNumber(job,ids,setting,(i,pose)=>{
    if(j.parts[i].pose.every((v,k)=>v===pose[k]))return geometryFor({...j,active:i}).g
   })
   if(!changed)return toast(tr('Already set · ','已设置 · ')+setting.text)
   remember()
   if(brush)brush.part=job.parts[job.active]
   j=job
   refresh()
   const message=[setting.text,tr('Updated ','已更新 ')+changed,tr('Ctrl+Z to undo','Ctrl+Z 撤销')]
   if(created)message.push(tr('New profiles · ','新配置 · ')+created)
   if(rebuild)message.push(tr('Rebuild trees · ','需重建树 · ')+rebuild)
   toast(message.join(' · '))
  }catch(e){toast(e.message)}
 }
})
const view=viewport($,{canPaste:copyMenu.available,pasteTarget:copyMenu.target,batch,cancelLayout:()=>refresh(),layoutSelection,layoutLift,scaleSelection,selectParts,supportMode:()=>tab==='support',drilling:()=>meshTools.drilling(),hollow:()=>meshTools.hollow(),edit:id=>{switchTool('select');select(id)},treeAdd:point=>treeEdit({action:'add',point}),treeJoint:forest=>change(()=>{j.forest=forest}),treeMove:(id,point)=>treeEdit({action:'move',id,point}),stickPick,startBridge,addFocused,addMarker:(i,bridge)=>addFocused(bridge,i),place,choosePart,select,add,remove,finish,resize,tool:()=>tool,locked:()=>busy,
 brush:()=>brush,painted:schedulePaint,wrongModel:()=>toast('Select that model in the Supports panel before painting it.')})
const panel=checklist($,{locked:()=>busy||view.dragging(),target:view.mark,focus:focusIsland,add:()=>addFocused(),solve:solveIsland,restore:restoreIsland})
for(const b of all('[data-tab]'))b.onclick=()=>switchTab(b.dataset.tab)
for(const b of all('[data-tool]'))b.onclick=()=>switchTool(b.dataset.tool)
$('ok').onclick=()=>{switchTab('review');side.choose('warnings')}

async function refitExisting(){
 if(stick||brush)return toast(tr('Finish the current placement first.','请先完成当前放置。'))
 if(!await ask(tr('Refit this model?','重新适配此模型？'),
  tr('Resize contacts and move trunks away from the mesh, including painted and hand-placed supports. Model contact positions and sticks stay fixed. Undo with Ctrl+Z.',
     '调整接触直径并将支柱移离模型，包括笔刷和手动放置的支撑。模型接触位置和直杆保持不变。按 Ctrl+Z 撤销。'),tr('Refit','重新适配')))return
 run(tr('Refitting supports','正在重新适配支撑'),async()=>{
  const result=await work('refit',{job:workingJob(j),raw:partRaw})
  change(()=>{j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,result.posts))})
  await scan()
  toast(tr(result.changed+' contacts refitted · '+result.moved+' trunks moved',result.changed+' 个接触端已调整 · '+result.moved+' 根支柱已移动'))
 })
}
async function scan(){
 await prepared(true)
 const result=await work('scan')
 recordScan(j,g,result);syncMarkers()
 printState=rememberCheck(j,result)
 printState.remaining=items.length
 if(items.length)panel.show()
 if(result.total>result.items.length)toast('Showing the first '+items.length+' of '+result.total+' islands.')
 render()
 if(tab==='review')side.update(true)
}
async function checkPaths(){
 if(busy||brush||stick||j.mode!=='FDM'||!j.forest)return
 const s=profile()
 if(needsRebuild(j)||errors.size)return toast('Rebuild trees and resolve flagged contacts before checking paths.')
 if(![.08,.1].includes(s.layer)||s.nozzle!==.4||s.gap>0)
  return toast('Test with a 0.4 mm nozzle, 0.08 or 0.10 mm layers and zero or negative gap.')
 if(!await ask('Check sliced paths','Use local Bambu Studio defaults on this model only. Up to three temporary slices. No printing or upload. Extra contacts can leave marks.','Run check'))return
 const ticket=++probeTicket
 let first,best,plan,added=0
 await run('Checking extrusion paths',async()=>{
  async function test(job){
   const {file,offset}=await work('pathFile',{raw:partRaw,job})
   const slice=await window.desktop.pathCheck({file,layer:s.layer})
   if(ticket!==probeTicket)throw Error('Cancelled')
   if(slice.error)throw Error(slice.error)
   const detail=job.forest?.stability?{forest:job.forest,layer:s.layer,low:g.boundingBox.min.z}:{}
   const data=await work('pathRead',{bytes:slice.bytes,offset,...detail})
   return {...data,warning:slice.warning}
  }
  const job=workingJob(j)
  first=best=await test(job)
  for(let i=0;i<2&&best.spots.length;i++){
   $('progress').value=.35*(i+1)
   const candidate=await work('pathFill',{job,raw:partRaw,spots:best.spots})
   if(!candidate)break
   Object.assign(job,{forest:candidate.forest,posts:candidate.posts,next:candidate.next})
   const after=await test(job)
   if(!improves(best,after))break
   added+=candidate.added;plan=candidate;best=after
  }
  $('progress').value=1
 })
 if(ticket!==probeTicket||!best)return
 const overlap=best.first?best.first.pad+'/'+best.first.n+tr(' overlaps in the first mm · ',' 个触点在首个毫米内重叠 · ')+
   best.early.pad+'/'+best.early.n+tr(' in the first 2 mm · ',' 在前 2 mm 内重叠 · ')+
   (best.incomplete?best.incomplete+tr(' diagonals with gaps · ',' 根斜撑有断点 · '):''):''
 const msg=overlap+first.spots.length+' → '+best.spots.length+' disconnected starts · '+
   first.retractions+' → '+best.retractions+' retract commands · '+
   (best.warning?'Slicer warning. Review layers before printing.':'Check your final print profile separately.')
 if(!plan)return ask('Check sliced paths',msg+' · Original layout kept.')
 if(!await ask('Check sliced paths',msg+' · '+added+' extra contacts','Apply contacts'))return
 await run('Checking supported layers',async()=>{
  change(()=>{
   j.forest=plan.forest
   j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,plan.posts))
   j.next=plan.next;selected=0
  })
  await scan()
 })
}
async function compareResin(loadCheck=null){
 if(busy||brush||stick||j.mode!=='Resin')return
 const lift=Math.max(g.boundingBox.min.z,j.supportLift)
 const tilt=$('maxTilt')?number($('maxTilt')):180
 let best
 await run('Testing resin orientations',async()=>{
  best=await work('compareResin',{pull:loadCheck,job:workingJob(j),raw:source(j,j.parts[j.active]),lift,tilt})
 })
 if(!best)return
 const before=best.attempts[0].info
 const details=[best.attempts.filter(a=>a.info).length+' poses',
  before.left+' → '+best.info.left+' islands remaining',
  before.bridges+' → '+best.info.bridges+' model bridges',
  'Both counts use fresh supports. Applying replaces all supports and solved markers on the active resin model.'].join(' · ')
 if(loadCheck){
  const a=before.pull,b=best.info.pull
  const poses=best.attempts.filter(t=>t.info).length
  const intro=tr('Compared '+poses+' fresh support layouts. ','已比较 '+poses+' 种全新支撑布局。')
  if(best.blocked){
   const ratio=best.high.map(v=>v.ratio.toFixed(2)+'×').join(' → ')
   await ask(tr('Keep the current angle','保持当前角度'),intro+tr('The proposed angle would introduce a tip overload in the sampled high-load check ('+ratio+'). Your layout is unchanged. Try comparing with High load selected.','建议角度在高负载抽样中会新增触点过载（'+ratio+'）。已保留原布局。可选择高负载条件重新比较。'))
   return
  }
  if(!best.choice){
   await ask(tr('Keep the current angle','保持当前角度'),intro+tr('No other angle gave a clear improvement within the limits for tip load, contact area and islands. Your supports are unchanged.','在触点负载、接触面积和孤岛限制下，其他角度均未明显改善。原支撑保持不变。'))
   return
  }
  const num=(k,u)=>a[k].toFixed(2)+' → '+b[k].toFixed(2)+u
  const result=[tr('Peak tip load ','最高触点负载 ')+num('ratio','×'),tr('pull ','剥离力 ')+num('force',' N'),
   tr('combined load ','总负载比 ')+num('combined','×'),tr('contact area ','接触面积 ')+num('area',' mm²'),tr('islands ','孤岛 ')+before.left+' → '+best.info.left].join(' · ')+tr('.','。')
  const warning=tr(' Applying replaces manual and automatic supports and clears solved markers for this resin model. Check plate clearance and drainage again.',' 应用后将替换该树脂模型的所有手动和自动支撑并清除已解决标记。请复查平台间距和排液。')
  let sensitivity='',riskier=false
  if(best.high){
   const [u,v]=best.high
   const amount=u.ratio.toFixed(2)+'× → '+v.ratio.toFixed(2)+'×'
   riskier=v.ratio>Math.max(1,u.ratio)||v.bad/Math.max(1,v.samples)>u.bad/Math.max(1,u.samples)||v.deficit>u.deficit
   sensitivity=tr(' High-load check (sampled) '+amount+'.',' 高负载抽样 '+amount+'。')
   if(riskier)sensitivity+=tr(' More risk under high load. Cancel to keep this angle or compare again with High load selected.',' 高负载下风险上升。可取消以保持原角度，或选择高负载条件重新比较。')
  }
  const title=riskier?tr('Higher risk under heavy pull','强剥离时风险更高'):tr('Compare peel loads','比较剥离负载')
  if(!await ask(title,intro+result+sensitivity+warning,tr('Apply layout','应用布局')))return
  closePreview()
 }else if(!await ask('Compare resin angles',details,'Apply best layout'))return
 run('Checking supported layers',async()=>{
  const manualRaft=!j.autoRaft&&!!j.raft
  change(()=>{
   j.posts=j.posts.filter(p=>p.owner!==j.active)
   j.raft=null;j.review=null;selected=0
   delete j.parts[j.active].solved
   moveModel(j,best.pose)
   j.posts.push(...ownPosts(j,best.posts))
   j.next=best.next
   if(manualRaft)j.raft=raftFit(j)
  },true)
  await scan()
 })
}
async function compareFdm(){
 if(busy||brush||stick||j.mode!=='FDM')return
 const lift=Math.max(g.boundingBox.min.z,j.supportLift)
 const original=activePosts(j).length||j.forest
 const tilt=$('maxTilt')?number($('maxTilt')):180
 let best
 await run('Testing FDM orientations',async()=>{
  best=await work('compareFdm',{job:workingJob(j),raw:source(j,j.parts[j.active]),lift,tilt})
 })
 if(!best)return
 const before=best.attempts[0]?.info
 const pre=original?'Applying replaces supports and solved markers on the active FDM model.':'Only the active FDM model will move.'
 const label=before?before.left+' → '+best.info.left+' islands remaining':best.info.left+' islands remaining'
 if(!await ask('Compare FDM poses',label+' · '+best.attempts.length+' poses · '+pre,'Apply best layout'))return
 run('Checking supported layers',async()=>{
  change(()=>{
   j.posts=j.posts.filter(p=>p.owner!==j.active)
   j.forest=undefined;j.raft=null;j.review=null;selected=0
   delete j.parts[j.active].solved
   moveModel(j,best.pose)
   j.treeOptions=automaticOptions(j);j.forest=best.forest;j.posts.push(...ownPosts(j,best.posts))
   j.next=best.next
  },true)
  await scan()
 })
}
function treeEdit(edit){
 if(busy||brush||stick||j.mode!=='FDM')return
 run('Routing FDM trees',async()=>{
  const {job,positions,up,commit}=supportPlacement()
  const data={...edit,point:up(edit.point),contacts:edit.contacts?.map(up)}
  if(edit.action==='add')data.preset=placementContact(job,placing()||'add')
  const request=workingJob(job)
  const regenerate=edit.action==='auto'||edit.action==='rebuild'||!job.forest
  if(regenerate)request.treeOptions=automaticOptions(job)
  const auto=edit.action==='auto'?await work('autoFdm',{raw:positions,job:request}):null
  const forest=auto?auto.forest:await work('forest',{raw:positions,job:request,edit:data})
  if(['fix','flats'].includes(edit.action)&&forest.tips.length<=(job.forest?.tips.length||0))return toast('No further tree routes. Try short sticks on the remaining islands.')
  commit(()=>{
   if(regenerate)j.treeOptions=request.treeOptions
   if(edit.action==='delete'&&edit.posts?.length)dropPosts(edit.posts)
   setForest(j,forest)
   if(auto){
    j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,auto.posts))
    j.next=auto.next
   }
   selected=edit.action==='add'?-(forest.tips.findIndex(t=>vec(t.p).distanceTo(vec(data.point))<.001)+1):0
  })
  if(!forest)return
  if(edit.action==='auto'||edit.action==='repair'||edit.action==='fix'){
   $('busytext').textContent='Checking supported layers'
   await scan()
  }
  if(auto)return toast(forest.tips.length+' tips · '+(auto.info.placed||0)+' ribs · '+items.length+' islands remaining')
  toast(forest.tips.length+' tips · '+forest.roots+' trunks · '+forest.blocked+' blocked targets')
 })
}
function plan(action){
 if(j.mode==='FDM'&&['auto','update','repair','fix','flats'].includes(action)&&!stick&&!brush){
  if(action!=='repair'||j.forest)return treeEdit({action:action==='update'?'auto':action,contacts:action==='fix'?contacts:undefined})
 }
 if(brush)return toast('Place or cancel the painted area before automatic placement.')
 if(stick)return toast(stick.bridge?'Confirm or cancel the bridge before automatic placement.':'Confirm or cancel the stick before automatic placement.')
 if((action==='fix'||action==='sticks')&&!items.length)return toast('No islands on the active model.')
 run(action==='repair'?'Rebuilding detached supports':action==='auto'?'Checking islands and placing supports':'Placing supports',async()=>{
  const {job,positions,up,commit}=supportPlacement()
  const result=action==='update'?await work('update',{raw:positions,job:workingJob(job)}):action==='sticks'?
   await work('sticks',{raw:positions,job:workingJob(job),contacts:contacts.map(up),sites:sites.map(a=>a.map(up))}):
   await work('generate',{raw:positions,job:workingJob(job),action,markers:items.map(up),sites:sites.map(list=>list.map(up)),markerLayer:j.review?.layer})
  if(action==='update'&&!result)return toast('No new routes found. Existing supports kept.')
  if(action==='branches'&&!result.count)return toast('No clear branch routes found. Current supports kept.')
  if(action==='sticks'&&!result.count)return toast('No nearby lower surface found for a stick. Try manual placement.')
  commit(()=>{
   j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,result.posts))
   j.next=result.next;selected=0
  })
  $('busytext').textContent='Checking supported layers'
  await scan()
  if(action==='update')return toast('Updated supports · '+result.count+' placed · '+items.length+' islands remaining · Ctrl+Z to undo')
  if(action==='branches')return toast('Branches added · '+result.count+' · Islands remaining · '+items.length)
  if(action==='auto'&&j.mode==='Resin'&&j.plateOnly)return toast('Plate trunks added · '+result.count+' · Islands remaining · '+items.length)
  if(action==='sticks'&&result.risks)return toast(result.count+' ribs · '+result.risks+' edge contacts · '+items.length+' islands remaining')
  if(action==='sticks')return toast(result.count+(result.count===1?' stick':' sticks')+' added · '+result.warnings+' orange to review · '+items.length+' islands remaining')
  if(action==='auto'&&j.mode==='Resin'&&profile().smart!==0){
   const bridges=activePosts(j).filter(p=>p.bridge&&!p.tipLink&&!p.rootLink).length
   return toast(result.count+' placed · '+bridges+' model bridges · '+items.length+' islands remaining'+(warnings?' · Approximate outlines':''))
  }
  if(result.unresolved){
   panel.show()
   return toast(result.count+' placed · '+result.unresolved+' blocked route'+(result.unresolved===1?'':'s')+' skipped · '+items.length+' island'+(items.length===1?'':'s')+' remaining')
  }
  if(action==='repair'){
   revision='';render()
   return toast(result.kept+' kept · '+result.removed+' removed · '+result.replaced+' replaced nearby · '+(result.count-result.replaced)+' added · '+items.length+' islands')
  }
  const flats=result.flatCount?' · '+result.flatTips+' on '+result.flatCount+' flat area'+(result.flatCount===1?'':'s'):''
  toast(result.count+' placed'+flats+' · '+result.skipped+' skipped · '+items.length+' islands remaining'+(warnings?' · Approximate outlines':''))
 })
}
function filterControls(){
 const f=filterSettings(j),ignored=j.review?.ignored||0
 $('speckTitle').textContent='Tiny islands · '+(f.pixels?f.pixels+' px²':'Off')+(ignored?' · '+ignored+' hidden':'')
 $('speckFields').innerHTML=field('speckArea','Ignore below',f.pixels,0,100,.25,'px²')+
  field('speckPitch','Pixel pitch',f.microns,1,500,1,'µm')+
  '<p class="hint">Only isolated single-layer areas under '+Number(areaLimit(f).toPrecision(4))+' mm². Use your printer’s XY pitch. Set area to 0 to disable.</p>'
 for(const [id,key] of [['speckArea','pixels'],['speckPitch','microns']]){
  $(id).onchange=e=>{
   if(busy)return filterControls()
   const value=number(e.target)
   if(value===f[key])return filterControls()
   remember()
   j.islandFilter={...f,[key]:value}
   invalidateLayers();render()
   if(j.review)run('Applying island threshold',scan)
  }
 }
}
const icon=n=>`<i data-lucide="${n}"></i>`
const button=(id,n,label,cls='',title='')=>`<button id="${id}" class="${cls}" title="${title}">${n?icon(n):''}${label}</button>`
const field=(id,label,value,min,max,step=.05,unit='mm',title='')=>`<label class="setting" title="${title}">${label}<span class="field"><input id="${id}" type="number" ${transferable(j,id)?'title="'+[title,tr('Right-click to copy this setting','右键复制此设置')].filter(Boolean).join(' · ')+'"':''} value="${+value.toFixed(4)}" min="${min}" max="${max}" step="${step}">${unit}</span></label>`
const check=(key,label,help,value=j[key])=>`<label class="setting" title="${help}">${label}<input type="checkbox" id="${key}" ${value?'checked':''}></label>`
function number(el){return Math.max(+el.min,Math.min(+el.max,Number(el.value)))}
function bind(id,fn){if($(id))$(id).onclick=()=>{if(!busy)fn()}}
function render(){
 copyMenu.close()
 batch.close()
 lastEdit=0
 const multi=j.parts.length>1,posts=activePosts(j)
 filterControls();toolPanel();renderStick()
 const hitCount=intersecting(j,g,errors,links).size
 const members=layoutSelection()
 modelList($,j,tab,{choose:choosePart,selected:members})
 for(const b of all('[data-layout]')){
  b.classList.toggle('on',b.dataset.layout===gizmo)
  b.setAttribute('aria-pressed',String(b.dataset.layout===gizmo))
  b.onclick=()=>setGizmo(b.dataset.layout)
 }
 const raft=raftProfile(j),outline=j.raftShapes?.[j.mode]||'HULL'
 const s=profile(),fdm=j.mode==='FDM',p=pick(),box=view.activeBox(),advanced=$('advanced')?.open
 const reports=printState?risks(j,printState.stats,printState.contacts,errors,items.length,zh()):[]
 if(printState)printState.remaining=items.length
 const setting=(key,label,min,max,step,unit,title)=>field(key,label,s[key],min,max,step,unit,title)
 $('name').dataset.settingModel=j.active
 $('name').textContent=(j.parts.length>1?'['+(j.active+1)+'/'+j.parts.length+'] ':'')+j.name
 $('export').title=multi?'Export separate models or combine the plate.':'Export STL'
 $('dimensions').textContent=arr(box.getSize(new T.Vector3())).map(n=>n.toFixed(1)).join(' × ')+' mm'
 $('info').innerHTML=(multi?'Model '+(j.active+1):'Build plate')+'<span>'+Math.floor(partRaw.length/9).toLocaleString()+' triangles · mm</span>'
 $('np').textContent=posts.length+(j.forest?.tips.length||0);$('nf').textContent=posts.filter(p=>!p.parent&&!p.bridge).length+(j.forest?.roots||0)
 const unresolved=posts.filter(p=>p.reason==='Island'&&errors.has(p.id)).length
 const detached=[...errors.values()].filter(m=>m==='Contact off surface').length
 const n=(printState?reports.length:errors.size+items.length)+(!fdm&&j.parts[j.active].shellInfo?.sealed?1:0)
 $('ok').textContent=n?n+' to review':printState?'Checked':'Review →'
 $('ok').className=n?'warn':'positive';$('badge').textContent=n||''
 $('undo').disabled=!history.length;$('redo').disabled=!future.length
 renderSurface()
 $('process').innerHTML=`
 ${setting('layer','Layer height',.01,1,.01)}${fdm?typePanel(s,field)+setting('gap','Contact gap',-maxPaddingLayers,8,1,'layers','Negative layers embed the tip. Positive layers leave space.'):''}
 <details id="layerOptions" ${$('layerOptions')?.open?'open':''}><summary>${fdm?tr('Layer presets, nozzle & lift','层高预设、喷嘴与抬升'):tr('Support lift','支撑抬升')}<span>${fdm?s.nozzle+' mm · ':''}${j.supportLift} mm</span></summary>
 ${fdm?'<div class="pair layerPresets"><button id="fine08">0.08 mm</button><button id="fine10">0.10 mm</button><button id="fine16">0.16 mm</button></div>'+
 field('tipPadding','Tip padding',padDepth(s),0,+(maxPaddingLayers*s.layer).toFixed(4),s.layer,'mm','Rounds to the nearest layer and updates Contact gap. Up to 12 layers.')+
 '<div class="pair layerPresets"><button id="gapEmbed">−1 Embed</button><button id="gapTouch">0 Touch</button><button id="gapSpace">+1 Gap</button></div>'+
 (s.gap<0?'<div class="hint warn">Overlap '+padDepth(s).toFixed(3)+' mm · Check for fusion or breakthrough on thin walls.</div>':'<div class="hint">Gap '+(s.layer*s.gap).toFixed(3)+' mm</div>')+
 setting('nozzle','Nozzle diameter',.1,2,.05):''}
 ${field('supportLift','Support lift',j.supportLift,.1,500,.1,'mm','Height above the plate at the lowest point. Placing supports raises low models and preserves higher placements.')}
 ${keepHeight(j)?'<div class="hint">'+tr('Height locked for supports. Edit lift to set a new height.','添加支撑时保持高度。修改抬升值可重新设置高度。')+'</div>':''}
 ${supportLiftDelta(j,box.min.z)?'<div class="hint">This model will rise before supports are placed.</div>':''}</details>`
 const rotation=new T.Euler().setFromRotationMatrix(new T.Matrix4().fromArray(j.pose))
 $('prepare').innerHTML=`${printerPanel(j,view,field)}${meshTools.content({button,field})}<div class="group" data-pane="layout"><h3>Model placement<span>${tr(members.length+' selected','已选 '+members.length+' 个')}</span></h3>
 <div class="pair segment layoutModes">${[['moveModel','translate','Move'],['rotateModel','rotate','Rotate'],['scaleModel','scale','Scale']].map(([id,mode,label])=>button(id,null,label,'bare '+(gizmo===mode?'on':''))).join('')}</div>
 <p class="hint">${tr('Drag a box to select parts. Shift adds, Ctrl subtracts. G moves, R rotates and S scales the selection.','拖动框选模型。Shift 加选，Ctrl 减选。G 移动，R 旋转，S 等比缩放。')}</p>
 ${fdm?'<div class="pair">'+button('bedFace',null,'Lay on face')+button('bedDrop',null,'Drop to plate')+'</div><p class="hint">'+(members.length>1?tr('Active model only. ','仅当前模型。 '):'')+tr('To support in place, enable Keep current height in Supports. Feet will avoid the base.','如需原位支撑，请在“支撑”中勾选“保持当前高度”。支撑脚会避开底座。')+'</p>':''}
 <div class="pair">${button('duplicateModels',null,tr('Duplicate','创建副本'))}${button('pasteModels',null,tr('Paste','粘贴'))}</div>
 <p class="hint">${tr('Ctrl+C copies selected models. Ctrl+V pastes. Ctrl+D duplicates.','Ctrl+C 复制所选模型，Ctrl+V 粘贴，Ctrl+D 创建副本。')}</p>
 <div id="pivotControls"></div>
 ${gizmo==='scale'||members.length>1?'<div class="pair">'+field('layoutPercent',tr('Scale by','整体缩放'),100,.1,10000,1,'%')+button('applyLayoutScale','scaling',tr('Apply','应用'),'bare')+'</div>':''}
 ${members.length>1?'<div class="pair">'+button('clearLayout',null,tr('Keep active','仅选当前模型'))+button('deleteLayout','trash-2',tr('Delete selected','删除所选'),'danger')+'</div>':''}
 <div class="pair">${button('autoOrient','rotate-3d','Auto orient','wide')}${field('maxTilt','Tilt limit',180,0,180,5,'°')}</div>
 ${fdm?'':button('compareResin','rotate-3d','Compare resin angles','wide','Try up to four complete layouts within the tilt limit. Review island and bridge counts before applying.')}
 ${check('layerMoves','Move Z in whole layers','With supports, round vertical moves to a multiple of the layer height. Disable for exact heights.',j.layerMoves!==false)}
 <p class="hint">Supported models move in ${s.layer} mm steps when enabled. XY moves freely.</p>
 ${button('quickScale','scaling',tr('Scale model','缩放模型'),'wide')}
 <details id="exact" ${$('exact')?.open?'open':''}><summary>Exact placement</summary>
 ${['x','y'].map(k=>field('pos'+k,'Center '+k.toUpperCase(),box.getCenter(new T.Vector3())[k],-10000,10000,.1)).join('')}
 ${['x','y','z'].map(k=>field('rot'+k,'Rotate '+k.toUpperCase(),rotation[k]*180/Math.PI,-360,360,1,'°')).join('')}
 ${field('lift','Bottom above plate',box.min.z,0,500,.5)}
 <br>${button('place','move-3d','Apply placement','wide')}</details>
 </div><div class="group" data-pane="files"><h3>${tr('Models','模型')}</h3><div id="parts"></div><p class="hint">${tr('Right-click a model to set or clear its color.','右键单击模型设置或清除颜色。')}</p>
 <div class="pair">${button('addMore','plus','Add models')}${button('removeModel','minus','Remove')}</div>
 </div><div class="group" data-pane="files"><h3>Reuse this layout</h3><p class="hint">Export your revised mesh with the same origin, axes and scale. Replace keeps this placement, raft and all joint coordinates. Check orange supports in Review.</p>
 ${button('swap','refresh-cw','Replace model','wide')}
 <div id="origin" class="hint"></div>
 ${button('back','box','Export in source coordinates','wide','Active model and its supports in the original file frame. Includes its own raft.')}
 <details><summary>Source to plate transform</summary><pre id="matrix"></pre><button id="copyMatrix" class="wide">Copy transform</button></details></div>`
 $('support').innerHTML=`<button data-pane="auto" id="printOverview" class="wide overview ${reports.length?'attention':''}">${tr('Print check','打印检查')}<span>${!printState?tr('Run check','运行检查'):reports.length+' '+tr('warnings','条警告')} ›</span></button>${batch.multi()?`<div id="selection">${batch.controls(p)}</div>`:p?`<div id="selection"><h3>Support #${p.id}<span>${fdm&&p.fdmPads?'FDM · ':''}${p.stick?'Stick':p.parent?'Branch':p.tipLink||p.rootLink?'Bridge':p.bridge?'Model bridge':'Plate'}</span></h3>
 <div class="xyz">${p.stick?'Center':'Elbow'} · ${p.high.map((v,i)=>'XYZ'[i]+' '+v.toFixed(2)).join('  ')}</div>
 ${!fdm&&!p.stick?'<div class="xyz"><span>'+tr('Strength','强度')+'</span> · <span>'+gradeOf(p,dims(j,p,links),j.resinTypes)+'</span> · Ø '+dims(j,p,links).tip.toFixed(2)+' mm <span>contact</span></div>':''}
 ${p.stick?stickField('diam',dims(j,p,links).stem):field('diam','Trunk Ø',dims(j,p,links).stem,0,20,.05,'mm','Zero restores automatic sizing. Loaded trunks may be thicker.')}
 ${p.stick?'<p class="hint">'+tr('Drag A to move the lower end or B to move the upper end.','拖动 A 移动下端，拖动 B 移动上端。')+'</p>'+button('addElbows',null,tr('Convert to bridge with elbows','转换为双关节桥接'),'wide'):p.bridge?'<p class="hint">'+tr('Drag either gold ball to move one elbow. Use the blue arrows for height. Drag the shaft to move both.','拖动金色圆球移动单个关节，拖动蓝色箭头调整高度。拖动支柱同时移动两个关节。')+'</p>':''}
 ${batch.sizes(p,false)}
 <p class="hint">${errors.get(p.id)||sizeHint(p)}</p>
 <p id="proximity" class="warn" ${proximity(p)?'':'hidden'}>${tr('Fusion risk. Move the trunk or elbow farther from the model.','有粘连风险。请把支柱或关节移离模型。')}</p>
 ${batch.controls(p)}
 <p id="snapIslandNote" class="snapNote warn" role="status" hidden></p>
 ${button('snapIsland','magnet','<span>Snap here</span>','wide')}
 ${!fdm&&!p.tipLink&&(p.bridge||p.parent)?button('toPlate','arrow-down-to-line','Convert to plate','wide','Replace this support with a separate plate trunk at the same upper contact.'):''}
 <div class="pair">${button('detach','git-merge',p.parent?'Separate':'Join trunk')}${button('del','trash-2','Delete','danger')}</div>
 ${errors.has(p.id)?button('snap','magnet','Snap contacts within 1 mm','wide'):''}</div>`:''}
 ${fdm?treePanel(j,batch.multi()?0:selected,{button,field,check,setting,locked:keepHeight(j),seated:Math.abs(box.min.z)<.0001},items.length):`<div class="group" data-pane="auto"><div class="pair segment routeMode">
 ${button('mixedMode',null,'Mixed','bare '+(!j.plateOnly?'on':''),'Allow plate trunks, branches and model bridges.')}
 ${button('plateMode',null,'Plate only','bare '+(j.plateOnly?'on':''),'Each new automatic support gets its own foot. Keep manual supports.')}
 </div>`}
 ${fdm?'':button('auto','wand-sparkles',j.plateOnly?'Build plate trunks':'Auto support & check','wide primary','Replace automatic supports on the active model, keep manual edits and scan it')}
 ${fdm?'':check('smart','Smart resin supports','On the next Auto run, size contacts by load, prefer shared trunks and retry small islands. Plate only still requires separate feet.',s.smart!==0)}
 ${!fdm&&s.smart!==0?contactControls(s,j.resinTypes):''}
 ${!fdm&&allowsPeelAssist(s,j.resinTypes)?check('peelAssist',tr('Peel reinforcement (beta)','剥离加固（测试）'),tr('Auto support uses the reference scenario to spread loads across new contacts. Larger tips may leave marks.','自动支撑将按参考剥离条件分摊新触点的负载。较大触点可能留痕。'),s.peelAssist===1):''}
 ${!fdm?button('pullOpen','scan-search',tr('Preview pull forces','预览剥离力'),'wide'):''}
 ${!fdm&&posts.some(q=>!q.stick)&&s.tones!==0?batch.legend(posts):''}
 ${!fdm&&j.plateOnly?`<p class="hint">Every new trunk goes to the plate. Manual supports stay. Blocked islands remain on the list.</p>
 ${button('branches','git-fork','Add branches','wide','Fill gaps from existing trunks at 85% of support spacing. Keep every foot.')}
 `:''}
 ${items.length?'<div data-pane="auto">'+button('autoSticks','move-diagonal-2','Try sticks on remaining islands','wide','Keep current supports. Try short sticks on unresolved islands. Review orange crossings.')+'</div>':''}
 ${fdm?'':'</div>'}
 <div class="group" data-pane="trace">
 ${check('overhang','Shade overhangs','Gold to orange marks downward faces at or above the threshold, including faces already supported. Use Below to inspect.',overhang)}
 ${setting('angle','Overhang threshold',0,90,1,'°','Measured from vertical. Lower values support more slopes. Higher values focus on flatter undersides.')}
 ${trace.content({button,field,check})}
 ${button('flats','scan-line','Support flat areas only','wide')}
 </div>
 <div class="group" data-pane="size">
 ${fdm?'':'<h3>'+tr('Routing & dimensions','路径与尺寸')+'</h3>'+batch.typeButton()+check('tones','Color by strength','Show automatic load classes. Orange still means a geometry warning.',s.tones!==0)}
 ${!fdm&&s.smart!==0?'<div class="fitExtra">'+setting('clearance',tr('Trunk clearance','支柱间距'),0,2,.05,'mm',tr('Target space between the model and support bodies. Increase if they fuse.','支柱与模型的目标间距。如有粘连请增大。'))+(posts.length?'<button class="wide" id="refit">'+tr('Refit existing supports','重新适配现有支撑')+'</button>':'')+'</div>':''}
 ${fdm?'':setting('spacing','Support spacing',.35,30,.1,'mm','Smaller distances produce denser coverage.')}
 ${setting('minStem','Minimum trunk Ø',.1,15,.05,'mm','Use smaller shafts in tight gaps. FDM nozzle and height limits still apply.')}
 ${fdm?'':setting('minBridge',tr('Auto bridge minimum Ø','自动桥接最小直径'),connectorMinimum,15,.01,'mm',tr('Automatic bridges only. Manual dimensions override this limit.','仅限自动桥接。手动设置可低于此值。'))}
 ${fdm||j.plateOnly?'':check('trees','Join nearby trunks','Group suitable paths onto shared feet')}
 ${fdm?'':check('bracing','Reinforce tall trunks','Widen resin stems near the plate and add clear diagonal braces between slender trunks.')}
 ${!fdm&&(j.trees||j.plateOnly)?setting('joinDistance','Join distance',.4,20,.25,'mm','Normal branch range. Smart routing can reach up to 2.1 times farther around a blocked path.'):''}
 ${fdm?'':check('flat','Reinforce flat areas','Add denser support around rims and across broad undersides')}
 </div>
 <div class="group" data-pane="size"><h3>Manual supports<span>${fdm?'FDM':'Model or support'}</span></h3>
 ${fdm?'<p class="hint">Add and Surface grow FDM trees. Plate keeps a separate foot. Bridge and Stick use flat pads.</p>':''}
 ${fdm||!j.plateOnly?button('plate','arrow-down-to-line','Add to plate','wide','Always place a separate trunk to the build plate (G)'):''}
 <div class="pair">${button('add','circle-plus',!fdm&&j.plateOnly?'Add to plate':'Add support')+button('autoBridge','git-fork','Auto bridge',tool==='autoBridge'?'on':'','Pick one model face to find a lower anchor (Shift + B)')}</div>
 ${button('bridge','git-fork','Bridge · Pick two points','wide','Pick two points for a bridge (B). Shift + B routes from one face.')}
 ${button('surface','paintbrush','Surface support','wide','Paint evenly spaced contacts on a surface (S)')}
 ${button('stick','move-diagonal-2','Stick · Pick two points','wide','Pick two points on the model or existing supports (T)')}
 ${setting('scale',fdm?'Bridge size':'New support size',.2,4,.05,'×','Scale new manual supports. Sticks use their own center diameter.')}
 <details id="advanced" ${fdm?'hidden':''} ${advanced?'open':''}><summary>Support settings</summary>
 
 ${fdm?'':setting('stem','Trunk diameter',.1,15)+setting('tip','Contact diameter',.04,5,.01)}
 ${fdm?'':setting('bite','Contact depth',0,1,.01)+setting('low','Broad base contact',.05,2,.01)+setting('band','Lower height band',0,100,1,'%','New auto supports receive larger tips near broad low surfaces.')}
 </details></div>
 <div class="group" data-pane="raft"><h3>Build plate${multi?'<span>Model '+(j.active+1)+'</span>':''}</h3>
 ${check('autoRaft',fdm?'Raft for individual posts':'Automatic raft','Fit a raft to plate feet on this model. Turn off to remove it and use manual controls.')}
 ${j.autoRaft?(j.raft?'<p class="hint">Fitted to this model’s plate feet.</p>':posts.some(p=>!p.parent&&!p.bridge)?
 '<p class="hint warn">Raft skipped for clearance. Raise the model or reduce the raft dimensions.</p>':
 '<p class="hint">Appears with the first plate foot.</p>'):
 '<div class="pair">'+button('raft','layers',j.raft?'Refit raft':'Add raft')+button('unraft','minus','Remove raft')+'</div>'}
 ${fdm?'':button('releaseRaft','layers',tr('Apply easy-release raft','应用易拆底筏参数'),'wide')+
 '<div id="raftSection">'+raftSection(s)+'</div>'}
 <details id="raftSettings" ${$('raftSettings')?.open?'open':''}><summary>Raft shape &amp; rim</summary>
 <div class="segment" id="raftOutline">${['HULL','BOX','ROUND'].map((k,i)=>button(k,null,['Hull','Box','Circle'][i],outline===k?'bare on':'bare')).join('')}</div>
 ${fdm?`<p class="hint">Elephant foot · ${raft.height.toFixed(2)} mm thick · ${raft.flare.toFixed(2)} mm flare · ${raft.margin.toFixed(2)} mm margin</p>`:
 setting('margin','Margin',.05,30,.1)+setting('thickness','Thickness',.05,5,.05)+setting('flare','Flare',.05,10,.05)+setting('lip','Raised rim',0,5,.05)+
 (raft.lip?setting('shelfPercent',tr('Flat lip width','顶缘宽度'),1,100,1,'%',tr('Flat shelf as a percentage of the flare.','顶缘平台宽度占外扩量的百分比。')):'')}
 </details>
 </div>
 <div class="quickActions" data-pane="auto">${button('quickScan','scan-search',tr('Check islands','检查孤岛'))}${button('clear','trash-2',tr('Clear '+j.mode+' supports','清除'+(fdm?'FDM':'树脂')+'支撑'),'danger',tr('Active model and process only','仅当前模型和当前工艺'))}</div>`
 const sealed=Number(j.parts[j.active].shellInfo?.sealed)||0
 $('review').innerHTML=`${pull.html()}<div data-pane="warnings">${!fdm&&sealed?'<div class="revision">'+tr(sealed+(sealed===1?' sealed chamber':' sealed chambers')+' · Check drain holes in Prepare.',sealed+' 个封闭腔 · 请在准备页检查排液孔。')+'</div>':''}${checkPanel(printState,reports)}${revision?'<div class="revision">Model replaced. Placement and supports kept.</div>':''}
 ${g.boundingBox.min.z<-.001?'<p class="warn">Model extends below the plate.</p>':''}
 ${unresolved?`<div class="revision">${unresolved} island support${unresolved===1?' needs':'s need'} manual adjustment. Orange posts did not pass clearance or contact checks. Click an intersection below to inspect it in X-ray.</div>`:''}
 </div><div class="group" data-pane="repair"><h3>Support reuse<span>${detached} detached</span></h3>
 ${button('repair','refresh-cw','Repair supports','wide primary','Keep attached posts, replace detached contacts and support remaining islands. Undo with Ctrl+Z.')}
 <div class="hint">Keep ${posts.length-detached} attached supports. Replace detached ones and support uncovered islands.</div>
 ${!fdm&&posts.some(q=>!q.manual&&!q.stick)?button('tapers','move-diagonal-2','Lengthen short tips','wide','Keep contacts in place and extend short automatic tapers where clear.'):''}
 ${posts.length?button('updateSupports','refresh-cw','Update supports','wide')+'<p class="hint">Rerun the current algorithm on this model. Keep manual edits, painted supports and sticks. Undo with Ctrl+Z.</p>':''}
 </div>
 <div class="group" data-pane="repair"><h3>Support checks<span>${errors.size} flagged</span></h3>
 ${button('removeHits','trash-2','Remove intersecting supports ('+hitCount+')','wide danger','Active model only. Reconnect orphan branches when possible and remove unroutable branches. Ctrl+Z undoes the cleanup.')}
 ${[...errors].map(([id,msg])=>`<button class="issue" data-id="${id}">#${id}<span>${msg}</span></button>`).join('')||'<p class="hint">No detached contacts or model collisions detected.</p>'}</div>
 <div class="group" data-pane="islands"><h3>Islands<span>${items.length} markers</span></h3>
 ${button('list','list-checks','Show floating checklist','wide')}
 ${button('scan','scan-search','Check islands','wide primary')}
 ${button('fix','circle-plus','Support islands','wide','Try straight posts first, then offset, thin or bridge. Blocked routes stay on the checklist.')}
 ${button('reset','eraser','Clear markers','wide')}
 <p class="hint">${scanned?'Checked at '+j.review.layer+' mm. Select a row to focus its surface. Use Mark solved to dismiss a false alarm. Accepted crossings count only at the tip.':'Scan after edits to refresh the list.'} ${fdm&&s.gap>0?'Intentional FDM gaps can appear as islands.':''}</p>
 ${warnings?'<p class="warn">Open or inconsistent outlines. Fill and islands are approximate.</p>':''}
 </div>`
 const runCheck=()=>run(tr('Checking layers','正在检查切层'),scan)
 bind('runCheck',runCheck)
 bind('printOverview',()=>{switchTab('review');side.choose('warnings');if(!printState)runCheck()})
 pull.wire()
 bind('pullOpen',()=>{switchTab('review');side.choose('pull');pull.analyze()})
 bind('riskIslands',()=>panel.show())
 bind('refit',refitExisting)
 for(const b of all('[data-purpose]'))b.onclick=()=>{
  if(!busy&&s.purpose!==+b.dataset.purpose)change(()=>{s.purpose=+b.dataset.purpose})
 }
 for(const b of all('[data-risk-layer]'))b.onclick=()=>{
  if(busy)return
  $('timelineLayer').value=+b.dataset.riskLayer+1
  showLayer()
 }
 for(const b of all('[data-risk-id]'))b.onclick=()=>{
  if(busy)return
  closePreview();switchTool('select');select(+b.dataset.riskId);view.reveal(selected)
 }
 $('removeHits').disabled=!hitCount
 bind('removeHits',removeIntersections)
 updateSnapButtons()
 if($('unraft'))$('unraft').disabled=!j.raft
 $('clear').disabled=!j.forest&&!j.posts.some(p=>p.owner===j.active)
 $('fixAll').title='Support listed islands on the active model'
 $('trySticks').hidden=false
 $('trySticks').disabled=!items.length
 $('trySticks').onclick=()=>plan('sticks')
 if($('autoSticks'))bind('autoSticks',()=>plan('sticks'))
 $('fix').disabled=!items.length;$('reset').disabled=!j.review?.regions.length
 for(const m of ['Resin','FDM']){
  const active=j.parts.every((_,i)=>configFor(j,i).mode===m)
  $(m).classList.toggle('on',active)
  $(m).setAttribute('aria-pressed',String(active))
  $(m).title=tr('Use '+m+' for all models in this project','将所有模型切换到 '+m)
  bind(m,()=>{
   if(active||view.dragging())return
   if(meshTools.drilling()||meshTools.hollow()||stick?.points.some(Boolean)||brush?.strokes.length)return toast(tr('Finish or cancel the current edit first.','请先完成或取消当前编辑。'))
   const job=snapshot()
   try{switchPlateProcess(job,m)}catch(e){return toast(e.message)}
   switchTool('select');closePreview();batch.reset();selected=0
   remember(j);j=job;revision='';refresh(true)
   toast(tr(m+' applied to all models',m+' 已应用到所有模型'))
  })
 }
 $('supportLift').onchange=e=>{
  const value=number(e.target)
  if(busy||view.dragging()||value===j.supportLift&&!(keepHeight(j)))return render()
  const job=snapshot()
  job.supportLift=value
  const dz=brush||stick?0:supportLiftDelta(job,box.min.z,true)
  try{raiseModel(job,dz)}catch(e){render();return toast(e.message)}
  remember();j=job;refresh(false,dz)
 }
 function setFdmHeight(key,value){
  if(s[key]===value||busy||view.dragging())return render()
  const old=snapshot()
  try{updateProfileNumber(j,key,value,()=>g)}catch(e){render();return toast(e.message)}
  remember(old);refresh()
  if(needsRebuild(j))toast('Rebuild trees to apply all settings.')
 }
 for(const key of Object.keys(s))if($(key))$(key).onchange=e=>{
  if(busy)return render()
  if(key==='angle'&&trace.active()){
   const angle=number(e.target)
   if(angle!==s.angle){remember();s.angle=angle;printState=null;render()}
   $('angle').value=angle
   trace.request()
   return
  }
  if(fdm&&(key==='gap'||key==='layer'))return setFdmHeight(key,key==='gap'?Math.round(number(e.target)):number(e.target))
  const old=snapshot()
  try{updateProfileNumber(j,key,number(e.target),()=>g)}catch(error){render();return toast(error.message)}
  remember(old);refresh()
 }
 trace.bind(number)
 const showSlope=()=>view.overhang(tab==='support'&&overhang,number($('angle')))
 $('overhang').onchange=e=>{overhang=e.target.checked;showSlope()}
 $('angle').oninput=()=>{
  showSlope()
  if($('angle').value!=='')trace.request()
 }
 showSlope()
 for(const k of ['trees','flat'])if($(k))$(k).onchange=e=>{if(!busy){remember();j[k]=e.target.checked}render()}
 if($('bracing'))$('bracing').onchange=e=>{if(!busy)change(()=>j.bracing=e.target.checked)}
 j.parts.forEach((part,i)=>{
  const b=document.createElement('button'),label=document.createElement('span')
  label.textContent=(i+1)+'  ·  '+part.name
  b.append(label)
  const swatch=modelSwatch(part)
  if(swatch)b.append(swatch)
  b.title=part.name+tr(' · Right-click to set color',' · 右键设置颜色')
  b.dataset.settingModel=i
  b.className=layoutSelection().includes(i)?'on':'';b.onclick=e=>choosePart(i,e);$('parts').append(b)
 })
 $('removeModel').disabled=!!(meshTools.drilling()||meshTools.hollow())
 bind('addMore',()=>$('append').click())
 meshTools.bind()
 bind('quickScan',()=>$('scan').click())
 bind('keepHeight',()=>change(()=>{j.keepHeight=$('keepHeight').checked}))
 bind('duplicateModels',()=>modelCommand('d'))
 bind('pasteModels',()=>modelCommand('v'))
 bind('bedFace',()=>landModel(true))
 bind('bedDrop',()=>landModel(false))
 bindPivots({$,j,ask,change,place,members})
 bind('quickScale',()=>{side.choose('mesh');if(!$('mesh_percent'))$('meshTab_scale').click()})
 bind('removeModel',deleteModels)
 bind('layerMoves',()=>{remember();j.layerMoves=$('layerMoves').checked;render()})
 for(const [id,mode] of [['moveModel','translate'],['rotateModel','rotate'],['scaleModel','scale']])bind(id,()=>setGizmo(mode))
 bind('applyLayoutScale',()=>scaleSelection(number($('layoutPercent'))/100))
 bind('clearLayout',()=>selectParts([j.active]))
 bind('deleteLayout',deleteModels)
 if(members.length>1){
  $('autoOrient').parentElement.hidden=true
  if($('compareResin'))$('compareResin').hidden=true
  $('quickScale').hidden=true
  $('exact').querySelector('summary').textContent=tr('Exact placement by active model','以当前模型为基准精确摆放')
 }
 bind('autoOrient',orient)
 bind('place',()=>{
  const changed=id=>number($(id))!==Number($(id).defaultValue)
  if(!['rotx','roty','rotz'].some(changed)){
   // Never reconstruct an unchanged rotation or position from rounded text.
   const pose=j.pose.slice(),center=box.getCenter(new T.Vector3())
   if(changed('posx'))pose[12]+=number($('posx'))-center.x
   if(changed('posy'))pose[13]+=number($('posy'))-center.y
   if(changed('lift'))pose[14]+=layoutLift(number($('lift'))-box.min.z)
   return place(pose)
  }
  const mat=new T.Matrix4().makeRotationFromEuler(new T.Euler(...['x','y','z'].map(k=>number($('rot'+k))*Math.PI/180)))
  const b=meshGeometry(world(source(j,j.parts[j.active]),mat.elements)).boundingBox
  const c=b.getCenter(new T.Vector3())
  mat.setPosition(number($('posx'))-c.x,number($('posy'))-c.y,number($('lift'))-b.min.z)
  place(mat.toArray())
 })
 const part=j.parts[j.active],fmt=a=>a.map(v=>v.toFixed(3)).join(', ')
 $('origin').textContent='Original file · '+part.original.name+'\nFile origin on plate · '+fmt(j.pose.slice(12,15))+' mm\nOriginal bounds · '+fmt(part.original.min)+' to '+fmt(part.original.max)+' mm'
 if(part.sourceScale)$('origin').textContent+=tr('\nImported scale · ','\n导入缩放 · ')+(part.sourceScale*100).toFixed(2)+'%'
 const rows=[0,1,2,3].map(i=>[0,1,2,3].map(k=>j.pose[k*4+i]*(k===3?1:part.sourceScale||1)))
 $('matrix').textContent=rows.map(fmt).join('\n')
 bind('copyMatrix',async()=>{
  await navigator.clipboard.writeText(JSON.stringify({original:part.original,current:part.name,units:'mm',sourceToPlate:rows}))
  toast('Copied matrix and source bounds')
 })
 bind('back',()=>save(false,true))
 bind('swap',()=>$('replace').click())
 bindPrinter($,j,view,fieldUpdate,offsets=>{
  if(busy)return
  change(()=>shiftLayout(j,offsets))
 },toast)
 function savePrinter(includeSettings){
  const data=window.desktop.printerDefaults(printerChoice(j,includeSettings))
  if(!data)return toast(tr('Could not save printer defaults.','无法保存打印机默认设置。'))
  defaults=readDefaults(data)
  if(includeSettings)toast(j.mode+tr(' defaults saved for new jobs.',' 默认设置已保存，将用于新任务。'))
 }
 bind('savePrinter',()=>savePrinter(true))
 function fieldUpdate(printer,customVolume){
  if(busy)return
  // A printer choice on the sample must not turn the sample into a new part
  // when the user drops their own file.
  if(demo&&!dirty){Object.assign(j,{printer,customVolume});refresh()}
  else change(()=>Object.assign(j,{printer,customVolume}))
  savePrinter(false)
 }
 bind('repair',()=>plan('repair'))
 bind('tapers',()=>{
  const job=snapshot(),all=activePosts(job)
  const n=refineTapers(job,g,all.filter(p=>p.manual||p.stick),all.filter(p=>!p.manual&&!p.stick))
  if(!n)return toast('No short tips could be extended safely.')
  change(()=>j=job)
  toast('Supports with longer tapers · '+n+' · Ctrl+Z to undo')
 })
 bind('updateSupports',()=>plan('update'))
 bind('compareResin',compareResin)
 if(!fdm){
  for(const k of ['smart','tones','peelAssist'])if($(k))$(k).onchange=e=>{
   if(busy)return render()
   const value=Number(e.target.checked)
   remember();s[k]=value
   if(k==='tones')view.select(selected)
   render()
  }
 }
 for(const [id,value] of [['plateMode',true],['mixedMode',false]]){
  if(!$(id))continue
  $(id).setAttribute('aria-pressed',String(j.plateOnly===value))
  bind(id,()=>{if(j.plateOnly!==value){remember();j.plateOnly=value;render()}})
 }
 if($('branches'))$('branches').disabled=!posts.some(q=>!q.parent&&!q.bridge)
 bind('branches',()=>plan('branches'))
 bind('auto',()=>plan('auto'));bind('flats',()=>plan('flats'));bind('fix',()=>plan('fix'))
 bind('list',()=>panel.show())
 bind('scan',()=>{panel.show();run('Checking layers',scan)})
 bind('reset',()=>{remember();printState=null;j.review=null;syncMarkers();render()})
 if(fdm){
  bindTypes($,j,g,batch.ids(),{bind,change,toast,remember,locked:()=>busy||view.dragging()})
  $('typeTip').onchange=e=>$('tip').onchange(e)
  $('tipPadding').onchange=e=>setFdmHeight('gap',gapFromPadding(number(e.target),s.layer))
  bindTree($,j,bind,change,number,treeEdit,switchTool,()=>change(()=>{
   const remove=activePosts(j).filter(p=>p.rib&&!p.manual&&!j.posts.some(q=>q.tipLink?.id===p.id||q.rootLink?.id===p.id))
   j.posts=j.posts.filter(p=>!remove.includes(p))
   setForest(j,undefined);selected=0
  }))
  bind('focusRib',()=>{
   const ribs=activePosts(j).filter(p=>p.rib&&p.graze).sort((a,b)=>Number(b.relief)-Number(a.relief))
   const id=ribs[(ribs.findIndex(p=>p.id===selected)+1)%ribs.length]?.id
   if(id){switchTool('select');select(id);view.reveal(id)}
  })
  bind('compareFdm',compareFdm)
  bind('checkPaths',checkPaths)
  for(const [id,value] of [['fine08',.08],['fine10',.10],['fine16',.16]]){
   $(id).classList.toggle('on',s.layer===value)
   bind(id,()=>setFdmHeight('layer',value))
  }
  for(const [id,value] of [['gapEmbed',-1],['gapTouch',0],['gapSpace',1]]){
   $(id).classList.toggle('on',s.gap===value)
   $(id).setAttribute('aria-pressed',String(s.gap===value))
   bind(id,()=>setFdmHeight('gap',value))
  }
  if(selected<0&&!batch.multi()){
   bind('del',()=>remove(selected))
   bind('setOffset',()=>{
    const offset=[number($('treeX')),number($('treeY'))]
    treeEdit({action:'offset',id:-selected-1,offset:Math.hypot(...offset)>.01?offset:null})
   })
  }
 }
 bind('plate',()=>switchTool('plate'))
 bind('add',()=>switchTool(!fdm&&j.plateOnly?'plate':'add'));bind('bridge',startBridge)
 bind('autoBridge',()=>switchTool('autoBridge'))
 bind('stick',()=>switchTool('stick'))
 bind('surface',()=>switchTool('surface'))
 bindRaftSection($,s,number)
 bind('releaseRaft',()=>change(()=>Object.assign(j.settings.Resin,easyReleaseRaft)))
 for(const k of ['HULL','BOX','ROUND'])bind(k,()=>change(()=>{j.raftShapes??={};j.raftShapes[j.mode]=k}))
 $('autoRaft').onchange=e=>{
  if(busy)return render()
  change(()=>{j.autoRaft=e.target.checked;j.raft=null})
 }
 bind('raft',()=>{const r=raftFit(j);if(r)change(()=>j.raft=r);else toast('Add supports with plate feet first.')})
 bind('unraft',()=>change(()=>j.raft=null))
 const clearMode=j.mode,clearOwner=j.active
 bind('clear',()=>{
  if(j.mode!==clearMode||j.active!==clearOwner||busy||view.dragging())return
  change(()=>{clearActiveSupports(j,clearMode,clearOwner);batch.reset();selected=0})
 })
 batch.bind($('support'))
 if(p&&!batch.multi()){
  bind('toPlate',convertToPlate)
  $('detach').hidden=p.bridge||p.bend!==undefined||(!fdm&&p.parent)
  $('diam').onchange=e=>{if(!busy)diameter(number(e.target))}
  if(p.stick)bind('addElbows',()=>{
   const next=articulatedStick(j,p)
   if(!next)return toast(tr('Too little height for two elbows.','高度不足以容纳两个关节。'))
   const issue=audit(j,g,[next],links).get(p.id)
   if(issue&&!connectorWarning(issue))return toast(issue)
   change(()=>Object.assign(p,next))
   if(issue)toast(issue)
  })
  bind('del',()=>remove(p.id))
  bind('detach',()=>{
   const q=p.parent?{...p,parent:0}:joinRoute(j,g,p,j.posts,{reduce:false})
   if(!q||audit(j,g,[q],links).has(p.id))return toast('No clear route. Move this support first.')
   change(()=>Object.assign(p,q,{manual:true}))
  })
  bind('snap',()=>change(()=>{
   for(const key of p.bridge?['tip','root']:['tip']){
    if(p[key+'Link'])continue
    const h=closest(g,p[key],1)
    if(h)p[key]=arr(h.point)
   }
   if(p.stick)midpoint(p)
   p.manual=true
  }))
 }
 for(const b of all('[data-id]'))b.onclick=()=>{switchTool('select');select(+b.dataset.id);if(errors.get(selected)!=='Contact off surface')view.reveal(selected)}
 side.update();createIcons({icons});status()
}
let replacing=false,appending=false
function choose(replace,append=false){
 if(busy)return
 appending=append;$('picker').multiple=append;replacing=replace;$('picker').value='';$('picker').accept=replace||append?'.stl,.obj':'.stl,.obj,.uslice';$('picker').click()
}
async function loadFile(file,replace=false){
 if(!file||busy)return
 const saved=/\.uslice$/i.test(file.name)
 if(saved&&replace)return toast('Choose an STL or OBJ revision.')
 if(!replace&&dirty&&!await ask('Open another job?','Unsaved changes in the current project will be lost.','Open'))return
 await run('Reading model',async()=>{
  const buffer=await file.arrayBuffer()
  closePreview()
  if(replace){
   const data=readMesh(buffer,file.name)
   change(()=>{meshTools.resetChoices();replacePart(j,file.name,data);demo=false;selected=0;revision=file.name})
   toast(activePosts(j).length+' supports retained · '+errors.size+' flagged')
  }else{
   const job=saved?openProject(buffer):newJob(file.name,readMesh(buffer,file.name))
   if(!saved)withDefaults(job,defaults,j.mode)
   initPlate(job);checkReview(job)
   await window.desktop.projectFile(saved?file:null)
   panel.show(false)
   $('notice').hidden=true
   layoutIds=[];j=job;demo=false;revision='';selected=0;dirty=false;history.length=future.length=0
   refresh(true,0,true)
  }
  if(placing()){stick=null;brush=null;tool='select';view.stickPreview();view.paintPreview();render()}
  tool='select';$('view').style.cursor='default';view.selectionMode()
  for(const b of all('[data-tool]'))b.classList.toggle('on',b.dataset.tool===tool)
  status()
 })
}
$('open').onclick=()=>choose(false);$('replace').onclick=()=>choose(true)
async function appendFiles(files,drop=false){
 if(!files.length||busy)return
 if(placing())switchTool('select')
 if(files.length===1&&/\.uslice$/i.test(files[0].name))return loadFile(files[0])
 await run('Adding models',async()=>{
  const models=await Promise.all([...files].map(async f=>({name:f.name,raw:readMesh(await f.arrayBuffer(),f.name)})))
  closePreview()
  const fresh=!j.parts.length||drop&&demo&&!dirty
  layoutIds=[]
  change(()=>{
   if(fresh){
    const first=models.shift()
    j=initPlate(withDefaults(newJob(first.name,first.raw),defaults,j.mode))
   }
   if(models.length)addModels(j,models,fresh?undefined:plateGeometry.boundingBox.max.x)
   demo=false;selected=0;revision=''
  },true)
  if(fresh)view.frame()
 })
}
$('append').onclick=()=>choose(false,true)
$('picker').onchange=e=>appending?appendFiles(e.target.files):loadFile(e.target.files[0],replacing)
document.ondragover=e=>{e.preventDefault();$('drop').hidden=false}
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true}
document.ondrop=e=>{e.preventDefault();$('drop').hidden=true;if(live.open()||document.querySelector('dialog[open]'))return;appendFiles(e.dataTransfer.files,true)}
async function exportChoice(){
 const multi=j.parts.length>1,selection=new Set(layoutSelection())
 const canChoose=multi&&selection.size<j.parts.length
 let selectedOnly=canChoose&&localStorage.getItem('exportScope')!=='all'
 const dialog=ask(tr('Export models','导出模型'),'Choose a profile for this export.','Export')
 const el=$('dialogContent')
 el.insertAdjacentHTML('beforeend',`
  ${canChoose?'<div class="pair segment"><button id="exportSelected">'+tr('Selected models','选中模型')+' ('+selection.size+')</button><button id="exportAll">'+tr('All models','全部模型')+' ('+j.parts.length+')</button></div>':''}
  <div class="pair segment"><button id="exportResin">Resin</button><button id="exportFDM">FDM</button></div>
  <div class="pair segment" id="exportFormats"><button id="formatSTL">STL</button><button id="format3MF">Bambu 3MF</button></div>
  <div id="multipartOptions">
   <label class="setting">${tr('Support wall loops','支撑墙层数')}<select id="exportWallLoops"><option value="1">1</option><option value="2">2</option></select></label>
   <p class="hint">${tr('Open as a project in Bambu Studio. Each model keeps its own support part with 0% sparse infill. Check your printer and layer height before slicing.','请在 Bambu Studio 中作为项目打开。每个模型的支撑单独成件，稀疏填充为 0%。切片前请检查打印机和层高。')}</p>
  </div>
  <p id="included"></p>
  <div class="volume" id="exportVolume"></div>
  <p id="exportLimit" class="warn"></p>
  ${multi?'<div class="pair segment"><button id="byModel">Per model</button><button id="allModels">Combined plate</button></div>':''}
  ${check('splitSupport','Separate supports and rafts','Save a matching support STL beside each model file.',false)}
  ${check('overwrite',tr('Replace existing files','替换已有文件'),'Uncheck to keep existing files and number new copies.',localStorage.getItem('overwriteSTL')!=='no')}
  ${check('openExportFolder','Open folder after export',tr('Open the destination folder after saving.','保存后打开目标文件夹。'),localStorage.getItem('openExportFolder')==='yes')}
  <p id="fileSummary"></p>
  <div class="exportChecks" id="exportChecks" hidden></div>
  <p class="warn" id="exportWarning" hidden>Some contacts, shafts or model bounds need review. The current geometry will be exported unchanged.</p>
  <p class="warn" id="staleWarning" hidden>Trees need rebuilding. Saved geometry still uses the previous settings or mesh.</p>
 `)
 let separate=multi,target,positions,hasSupports
 let use3mf=localStorage.getItem('fdmFormat')==='3mf'
 $('exportWallLoops').value=localStorage.getItem('exportWallLoops')==='1'?'1':'2'
 const multipart=()=>target.mode==='FDM'&&use3mf
 $('formatSTL').onclick=()=>{use3mf=false;summary()}
 $('format3MF').onclick=()=>{use3mf=true;summary()}
 const splitByMode={}
 if(canChoose)for(const [id,value] of [['exportSelected',true],['exportAll',false]]){
  $(id).onclick=()=>{
   if(selectedOnly===value)return
   selectedOnly=value
   show(target.mode)
  }
 }
 function summary(){
  const pairs=hasSupports&&$('splitSupport').checked
  if(multi)for(const [id,value] of [['byModel',true],['allModels',false]]){
   $(id).className='bare '+(separate===value?'on':'')
   $(id).setAttribute('aria-pressed',String(separate===value))
   $(id).onclick=()=>{separate=value;summary()}
  }
  const single=target.parts.length===1
  $('exportFormats').hidden=target.mode!=='FDM'
  $('multipartOptions').hidden=!multipart()
  $('formatSTL').className='bare '+(!use3mf?'on':'')
  $('format3MF').className='bare '+(use3mf?'on':'')
  $('splitSupport').parentElement.hidden=!hasSupports||multipart()
  if(multi)$('byModel').parentElement.hidden=single||multipart()
  if(multipart()){
   $('fileSummary').textContent=tr('One 3MF file · '+target.parts.length+' objects','单个 3MF 文件 · '+target.parts.length+' 个对象')
   return
  }
  $('fileSummary').textContent=separate&&!single?
   (pairs?'Choose a folder. Each supported model gets a model STL and a matching support STL.':'Choose a folder. Each model gets one STL with its own supports and raft.'):
   (pairs?'Two aligned files, one for models and one for supports and rafts.':'One STL containing the models, supports and rafts.')
 }
 function show(mode){
  const scope=selectedOnly?selection:null
  if(!countLayouts(j,mode,scope))mode=j.mode
  target=exportPlate(j,mode,scope)
  if(canChoose)for(const [id,value] of [['exportSelected',true],['exportAll',false]]){
   $(id).className='bare '+(selectedOnly===value?'on':'')
   $(id).setAttribute('aria-pressed',String(selectedOnly===value))
  }
  const volume=buildVolume(target)
  $('exportVolume').hidden=!volume
  if(volume)$('exportVolume').innerHTML=`<span>${target.printer==='custom'?'Custom size':target.printer}</span><strong>${volume.join(' × ')} mm</strong>`
  const same=target.raw===j.raw&&target.parts.length===j.parts.length&&target.parts.every((p,i)=>j.parts[i].pose===p.pose)
  positions=same?raw:assembled(target)
  const mesh=same?plateGeometry:index(positions)
  const configs=target.parts.map((_,i)=>configFor(target,i))
  const extra=supports(target)
  hasSupports=extra.length>0
  const outside=outsideVolume(volume,[mesh.boundingBox,...hasSupports?[new T.Box3().setFromArray(extra)]:[]])
  const stale=configs.some(needsRebuild)
  const bad=audit(target,mesh),flagged=bad.size||mesh.boundingBox.min.z<-.001
  const sealed=mode==='Resin'?target.parts.filter(p=>p.shellInfo?.sealed).map(p=>p.name+' ('+p.shellInfo.sealed+')'):[]
  const advisory=[sealed.length?tr('Sealed chambers can trap resin. Check drain holes on ','封闭腔会积存树脂。请检查排液孔 ')+sealed.join(', '):'',exportSummary(j,target,mesh,bad)].filter(Boolean).join('\n')
  $('exportChecks').hidden=!advisory
  $('exportChecks').textContent=advisory
  $('exportLimit').hidden=!outside.length
  $('exportLimit').textContent=outside.length?'Outside build volume · '+outside.join(', '):''
  $('exportWarning').hidden=!flagged
  $('staleWarning').hidden=!stale
  $('confirm').textContent=advisory||flagged||outside.length||stale?'Export anyway':'Export'
  const names=target.parts.map(p=>'#'+(p.sourceIndex+1)+' '+p.name)
  const skipped=target.parts.length<(scope?.size??j.parts.length)
  $('included').title=names.join('\n')
  $('included').textContent=target.parts.length+' / '+j.parts.length+' '+tr('models','个模型')+' · '+
   (selectedOnly?names.slice(0,3).join(', ')+(names.length>3?' …':''):skipped?'':tr('All models included.','已包含所有模型。'))+
   (skipped?(selectedOnly?' · ':'')+tr('Models without this profile are skipped.','未创建此配置的模型将跳过。'):'')
  $('splitSupport').checked=hasSupports&&(splitByMode[mode]??(mode==='FDM'))
  $('splitSupport').parentElement.hidden=!hasSupports
  for(const option of ['Resin','FDM']){
   const btn=$('export'+option)
   btn.disabled=!countLayouts(j,option,scope)
   btn.className='bare '+(mode===option?'on':'')
   btn.setAttribute('aria-pressed',String(mode===option))
   btn.onclick=()=>show(option)
  }
  summary()
 }
 $('splitSupport').onchange=()=>{splitByMode[target.mode]=$('splitSupport').checked;summary()}
 show(j.mode)
 if(!await dialog)return null
 const overwrite=$('overwrite').checked
 localStorage.setItem('openExportFolder',$('openExportFolder').checked?'yes':'no')
 localStorage.setItem('overwriteSTL',overwrite?'yes':'no')
 if(canChoose)localStorage.setItem('exportScope',selectedOnly?'selected':'all')
 const walls=Number($('exportWallLoops').value)
 if(target.mode==='FDM'){
  localStorage.setItem('fdmFormat',multipart()?'3mf':'stl')
  localStorage.setItem('exportWallLoops',String(walls))
 }
 return {target,positions,selectedOnly,multipart:multipart(),walls,separate:separate&&target.parts.length>1,split:hasSupports&&$('splitSupport').checked,overwrite}
}
async function save(asProject,local=false,saveAs=false){
 if(busy)return
 const options=asProject||local?{}:await exportChoice()
 if(!options)return
 if(local&&(errors.size||g.boundingBox.min.z<-.001||needsRebuild(j))&&!await ask('Export with warnings?','Some contacts, shafts or model bounds need review. The current geometry will be exported unchanged.','Export anyway'))return
 await run('Preparing files',async()=>{
  const output=local?{files:originalFrame(j).map(stl)}:asProject?{files:[project(j)]}:options.multipart?{files:[multipart3mf(options.target,options.positions,options.walls)]}:stlFiles(options.target,options.positions,options)
  const prefix=options.selectedOnly?(options.target.parts.length===1?String(options.target.parts[0].sourceIndex+1).padStart(2,'0')+'_':'Selection_'):''
  const name=asProject?j.name:prefix+(options.target?.name||j.name).replace(/\.(stl|obj)$/i,'')+'_'+(options.target?.mode||j.mode)+(local?'_source':'')
  const result=await window.desktop.save({name,saveAs,openFolder:!asProject&&localStorage.getItem('openExportFolder')==='yes',overwrite:options.overwrite??(localStorage.getItem('overwriteSTL')!=='no'),kind:asProject?'uslice':options.multipart?'3mf':'stl',...output})
  if(result){if(asProject)dirty=false;toast('Saved '+result)}
 })
}
$('saveAs').onclick=()=>save(true,false,true)
$('save').onclick=()=>save(true);$('export').onclick=()=>save(false)
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=false}}
// One history entry per drag. A plain click still allows typed values.
document.addEventListener('pointerdown',e=>{
 const input=e.target.closest('.field')?.querySelector('input[type=number]')
 if(!input||e.button||busy)return
 const start=e.clientX,initial=+(input.value||input.dataset.start||0),step=+input.step,field=input.parentElement
 let moved=false
 function move(ev){
  const dx=ev.clientX-start
  if(!moved&&Math.abs(dx)<4)return
  moved=true;field.classList.add('scrub')
  input.value=(initial+Math.round(dx/(ev.shiftKey?24:6))*step).toFixed(5)
  input.value=number(input)
  if(input.id==='angle'||['mesh_wall','mesh_pitch','mesh_chamber','mesh_diameter','mesh_depth','dialogCutoff','reduceNumber'].includes(input.id)||input.closest('.paintDensity,#traceOptions,#typeEditor,#raftSettings'))input.dispatchEvent(new Event('input'))
  ev.preventDefault()
 }
 function done(ev){
  window.removeEventListener('pointermove',move)
  window.removeEventListener('pointerup',done)
  window.removeEventListener('pointercancel',done)
  field.classList.remove('scrub')
  if(ev.type==='pointercancel'){
   input.value=initial
   if(input.id==='angle'||['mesh_wall','mesh_pitch','mesh_chamber','mesh_diameter','mesh_depth','dialogCutoff','reduceNumber'].includes(input.id)||input.closest('.paintDensity,#traceOptions,#typeEditor,#raftSettings'))input.dispatchEvent(new Event('input'))
  }
  else if(moved)input.dispatchEvent(new Event('change',{bubbles:true}))
  else{input.focus();input.select()}
 }
 e.preventDefault()
 window.addEventListener('pointermove',move)
 window.addEventListener('pointerup',done)
 window.addEventListener('pointercancel',done)
})
import {sidebar} from './sidebar.mjs'
import {installGuide} from './tool-guide.mjs'
const pull=pullPanel($,()=>({j,errors,busy,raw:partRaw}),{render,run,work,ask,toast,compare:compareResin,
 apply(result){
  change(()=>{
   j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,result.posts))
   j.next=result.next
  })
 },
 preview(i){if(!busy){$('timelineLayer').value=i+1;schedulePreview(true)}},
 focus(point){if(!busy)view.focusIsland(point,4)},
 locate(id){
  if(busy||!activePosts(j).some(p=>p.id===id))return
  closePreview();switchTool('select');select(id);view.reveal(id,true)
 }
})
const side=sidebar($,()=>({j,tab,busy,redrawCut:schedulePreview,draft:!!placing(),reset:()=>{meshTools.reset();render()},clear:()=>select(0),trace:()=>trace.clear()}))
const guideReference=()=>ask('Quick guide','Open STL or OBJ in millimeters with Z up. Drop meshes to add models. Prepare moves or rotates the selected model and its supports. Orbit with middle drag, pan with Shift + middle drag. Drag number fields left or right. Prepare shows the whole plate. Click a name to work on that model alone in Supports and Review. Auto support checks islands and reinforces broad flats. In Resin, choose Plate only and Build plate trunks for independent roots. Add branches fills gaps from existing trunks. G places one plate trunk. Select a branch, bridge or stick and choose Convert to plate to keep its upper tip. Select a trunk to move XY with the gold ball or adjust height with the blue arrow, Ctrl + scroll to resize, or drag a green tip on the surface. Use Below for undersides. S starts Surface support. Gold diamonds show rim tips and lavender dots show interior tips. Drag each spacing to update the preview. Normal limit controls how far faces can tilt from the first face in each stroke. Shift + drag erases paint. Enter places the proposed tips. I opens the island checklist. Mark solved dismisses a false alarm. Expand Solved manually to restore it. Select a support and an island, then Snap here moves just the upper tip. Expand Tiny islands to set printer pitch and area. Review removes intersecting supports. Select a row to focus that point, then click the gold target or Add here. L toggles the layer cut. B starts Bridge and T starts Stick. Pick A and B on the model or supports. Switch shapes without losing either point. Ctrl + wheel adjusts thickness. Enter creates the support. Shift + B finds a lower anchor automatically. Orange undersides meet the overhang threshold, including surfaces with existing supports. P peels layers from below. Click a red marker to add a support on that face. O isolates the current support. You can edit supports while clipped. Save project keeps the source and editable supports. Replace needs the same source coordinates. Review can lengthen short tips or update automatic supports. Choose a printer and Auto orient in Prepare. Resin and FDM store independent poses, supports and island lists. In FDM use Grow trees & check, then inspect remaining islands and try short sticks. Export either profile per model or as a combined plate. Supports and rafts can be exported separately.')
import {meshUI} from './mesh-ui.mjs'
function applySplit(pieces){
 const job=snapshot()
 splitPart(job,pieces)
 remember();layoutIds=[];selected=0;revision='';j=job
 refresh(true)
}
const meshTools=meshUI($,()=>({j,g,view,gizmo,tab,busy,render,layoutSelection}),{ask,change,toast,applySplit,scaleSelection,run,showLayer,closePreview,schedulePreview,number})
import {traceUI} from './trace-ui.mjs'
const trace=traceUI($,()=>({j,markDirty:()=>{dirty=true},raw:partRaw,view,posts:paintNeighbors(),tab,locked:busy||view.dragging()||stick||brush,prepare:()=>{
 closePreview();switchTool('select');overhang=true;$('overhang').checked=true;view.overhang(true,profile().angle)
}}),applyPaint,toast)
import {liveUI} from './live-ui.mjs'
const live=liveUI($,()=>({j,raw:partRaw,locked:busy||!!stick||!!brush||!!meshTools.drilling()||!!meshTools.hollow()||view.dragging()||$('dialog').open||$('mcpSetup').open}),edit=>{
 closePreview();switchTool('select')
 change(()=>{
  j.posts=j.posts.filter(p=>p.owner!==j.active).concat(ownPosts(j,edit.posts))
  j.next=edit.next;j.raft=edit.raft;j.forest=edit.forest
  j.settings[j.mode]=edit.settings[j.mode]
  selected=0
 })
 toast(tr('Proposal applied · Ctrl+Z to undo','已应用方案 · Ctrl+Z 撤销'))
 run(tr('Checking applied supports','正在检查支撑'),scan)
},toast)
$('emptyAdd').onclick=()=>$('append').click()
function setGizmo(mode){
 if(busy||view.dragging()||tab!=='prepare')return
 meshTools.reset();if(preview)closePreview()
 gizmo=mode;view.placement(mode);render()
 if(mode==='scale')side.choose('layout')
}
window.onkeydown=e=>{
 if(live.open()||$('toolGuide').open)return
 if(e.key==='F1'&&!$('dialog').open){e.preventDefault();$('help').click();return}
 const bore=meshTools.drilling()
 if(!busy&&!$('dialog').open&&bore&&e.key==='Escape'){
  e.preventDefault()
  if(view.cancelDrillDrag())return
  if(bore.editing>=0)bore.select(-1)
  else if(bore.holes.length)toast(tr('Choose Cancel to discard all pending holes.','选择取消可放弃所有待打孔位。'))
  else{meshTools.reset();render()}
  return
 }
 if(!busy&&!$('dialog').open&&e.key==='Escape'&&meshTools.hollow()){e.preventDefault();meshTools.reset();render();return}
 if(busy||view.dragging()||document.querySelector('dialog[open]')||e.target.matches('textarea,select,input:not([type=range]):not([type=checkbox])')||e.target.isContentEditable)return
 const k=e.key.toLowerCase()
 if(bore&&(k==='delete'||k==='backspace')){e.preventDefault();bore.remove();return}
 if(tab==='prepare'&&!bore&&!meshTools.hollow()&&(e.ctrlKey||e.metaKey)&&!e.altKey&&['c','v','d'].includes(k)&&(j.parts.length||k==='v'&&modelClipboard)){
  e.preventDefault();if(!e.repeat)modelCommand(k);return
 }
 if(!j.parts.length&&(!e.ctrlKey||!['z','y','o'].includes(k)))return
 if(tab==='prepare'&&!bore&&!meshTools.hollow()){
  if(k==='delete'){e.preventDefault();if(!e.repeat)deleteModels();return}
  if(e.ctrlKey&&k==='a'){e.preventDefault();selectParts([...j.parts.keys()],false,false,true);return}
  const mode=({g:'translate',r:'rotate',s:'scale',b:'box',escape:'translate'})[k]
  if(!e.ctrlKey&&!e.altKey&&mode){
   e.preventDefault()
   if(k==='escape')selectParts([j.active])
   setGizmo(mode);return
  }
 }
 if(k==='delete'&&tab==='support'&&batch.multi()){e.preventDefault();return removeGroup([...batch.ids()])}
 if(k==='escape'&&tool==='select'&&selected){select(0);return}
 if(k==='s'&&!e.ctrlKey){e.preventDefault();switchTool('surface');return}
 if(k==='enter'&&brush){e.preventDefault();applyPaint();return}
 if(k==='enter'&&stick){e.preventDefault();confirmStick();return}
 const id=e.ctrlKey?({z:e.shiftKey?'redo':'undo',y:'redo',r:'replace',s:e.shiftKey?'saveAs':'save',o:'open'})[k]:({r:'box',q:'lasso',g:'plate',t:'stick',i:'islandToggle',o:'isolate',p:'peel',v:'select',a:'add',b:e.shiftKey?'autoBridge':'bridge',d:'remove',escape:'select',delete:'del',l:'slice',f:'frame',u:'under',arrowright:'next',arrowleft:'prev'})[k]
 if(id){e.preventDefault();const btn=document.querySelector('[data-tool="'+id+'"]')||$(id);btn?.click()}
}
installGuide($,guideReference)
installLanguage($('language'))
$('language').addEventListener('click',()=>{if(j?.parts.length&&g)render()})
refresh(true,0,true)
