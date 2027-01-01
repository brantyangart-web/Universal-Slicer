import {repairSummary} from './repair-summary.mjs'
import {drillReview} from './drill-review.mjs'
import {drillEditor} from './drill-editor.mjs'
import {tr} from './check-panel.mjs'
import {splitDialog} from './split-ui.mjs'
import {thinReview} from './thin-ui.mjs'
import {source,replacePart,thickenPart} from './plate.mjs'
import {world,vec} from './geometry.mjs'

import {Matrix4} from 'three'
import {agentView} from './agent-view.mjs'
import {shellLegend} from './chamber-review.mjs'
import {previewDecimation} from './decimate-ui.mjs'
import {cavityPreview} from './cavity-preview.mjs'

export function meshUI($,state,actions){
 const {ask,change,toast,run,showLayer,closePreview,number}=actions
 const params=new WeakMap()
 let active='',drain=false,hollow=false,cancelWork
 const editor=drillEditor($,state,values,actions)
 const cavities=cavityPreview($,state,actions,values,()=>hollow)
 const part=()=>state().j.parts[state().j.active]
 function layoutHeight(){
  const {view,layoutSelection}=state()
  const bounds=layoutSelection().map(i=>view.activeBox(i))
  return Math.max(...bounds.map(b=>b.max.z))-Math.min(...bounds.map(b=>b.min.z))
 }
 function values(){
  const p=part()
  if(!params.has(p))params.set(p,{minimum:0,thinWidth:+(state().j.settings.FDM.nozzle*2).toFixed(3),thinLayers:3,percent:100,limit:1,joinSolids:false,patchLimit:2,weldLimit:.02,wall:1.5,pitch:.25,chamber:20,choices:{},cuts:[],diameter:3,depth:0})
  return params.get(p)
 }
 const titles=()=>({split:tr('Split','\u5206\u5272'),thin:tr('Thicken','局部加厚'),repairMesh:tr('Make manifold','修复为流形'),island:tr('Delete geometry?','删除几何体？'),decimate:tr('Decimate','减面'),scale:tr('Scale','缩放'),cleanup:tr('Clean up','清理'),hollow:tr('Hollow','抽壳'),holes:tr('Drain holes','排液孔'),rebuild:tr('Rebuild solid','重建实体')})
 function content({field,button}){
  const {g}=state(),size=active==='scale'?layoutHeight():g.boundingBox.max.z-g.boundingBox.min.z,o=values()
  const f=(key,label,min,max,step=.1,unit='mm')=>field('mesh_'+key,label,o[key],min,max,step,unit)
  const btn=(id,label,css='wide')=>button(id,null,label,css)
  const hint=text=>'<p class="hint">'+text+'</p>'
  const runBtn=label=>btn('processMesh',label,'primary wide')
  const resolution=()=>f('pitch',tr('Grid step','网格精度'),.05,3,.05)+hint(tr('Preview and Apply use the same grid. Fine steps take more time and memory.','预览与应用使用相同的网格精度。精度越高，耗时和内存占用越多。'))
  const limits=()=>f('patchLimit',tr('Max opening','最大开口'),0,100,.1)+f('weldLimit',tr('Weld distance','焊接距离'),0,.15,.005)
  const autoRepair=()=>'<details class="meshGroup"><summary>'+tr('Automatic repair','自动修复')+'</summary>'+limits()+hint(tr('Set both to zero to skip filling and welding. Check small vents before applying.','均设为 0 跳过填孔和焊接。'))+'</details>'
  let body=''
  if(active==='split'){
   body=hint('Split model #'+(state().j.active+1)+' in both processes. Other models stay in place.')+
    runBtn('Cut with a plane')+
    '<h3>Disconnected pieces</h3>'+f('minimum','Minimum span',0,500,.1)+
    hint('Smaller fragments stay with the largest piece. Zero separates every loose piece.')+
    btn('splitLoose','Preview loose pieces')
  }else if(active==='thin'&&state().j.mode==='FDM'){
   body=hint(tr('Find thin walls, tips and connections across layers. Choose areas to thicken in the preview. Resin keeps its original mesh.','检测薄壁和细尖。在预览中选择需要加厚的区域。'))+
    f('thinWidth',tr('Flag below','厚度低于'),.05,10,.05)+
    f('thinLayers',tr('Minimum span','最小层数'),1,500,1,'layers')+
    runBtn(tr('Scan thin areas','扫描薄弱区域'))
  }else if(active==='scale'){
   body=f('percent',tr('Uniform scale','等比缩放'),.1,10000,1,'%')+
    field('scaleZ',tr('Target height','目标高度'),size*o.percent/100,.001,100000,.1)+
    hint(state().layoutSelection().length>1?
     tr('Scale the selected models together. Supports and rafts will be cleared in both profiles.','整体缩放选中模型。将清除两种工艺的支撑和底筏。'):
     tr('Keeps the footprint center and bottom height. Scaling clears this model’s supports and rafts in both profiles.','保留底部中心和离地高度。缩放会清除本模型两种工艺的支撑和底筏。'))+
    runBtn(tr('Apply scale','应用缩放'))
  }else if(active==='decimate'){
   body=hint(tr('Reduce the current mesh directly. Preprocess once, then drag the percentage to preview the result.','直接减少当前网格的面数。预处理一次，拖动保留比例即可实时预览。'))+
    runBtn(tr('Preprocess & preview','预处理并预览'))
  }else if(active==='cleanup'){
   body=hint(tr('Repair cracks, dangling faces and winding. Merge solids only if needed. Preview before applying. Larger limits may seal vents or join nearby details.','修复裂缝、悬空面、面朝向和重叠实体。请预览检查排液孔和细节。'))+
    limits()+
    (part().shellInfo?.innerFaces?'':f('limit',tr('Remove loose below','移除小于'),0,500,.1))+
    (part().shellInfo?.innerFaces?'':'<label class="setting">'+tr('Merge overlapping solids','合并重叠实体')+'<input id="joinSolids" type="checkbox" '+(o.joinSolids?'checked':'')+'></label>')+
    runBtn(titles().repairMesh)+
    (part().shellInfo?.innerFaces?'':btn('looseOnly',tr('Loose pieces only','仅清理碎片')))+
    '<details class="meshGroup"><summary>'+titles().rebuild+'</summary>'+
    hint(tr('For open or overlapping surfaces. Fills sealed spaces and resamples the exterior. Small features may soften. Preview carefully.','适用于开放或重叠表面。封闭空腔将被填充。重采样外表面可能损失小细节，请仔细预览。'))+
    resolution()+btn('rebuildSolid',tr('Preview rebuild','预览重建'))+'</details>'
   }else if(active==='hollow'&&part().shellInfo?.wall){
   body=hint(tr('Wall already built at '+(+part().shellInfo.wall.toFixed(3))+' mm. Use Layer preview to inspect the actual mesh. Undo or replace the model to change thickness.', '已生成 '+(+part().shellInfo.wall.toFixed(3))+' mm 壁厚。请在层预览检查实际网格。撤销或替换模型即可修改壁厚。'))
  }else if(active==='hollow'){
   body=f('wall',tr('Wall thickness','壁厚'),.3,50)+
    shellLegend()+
    btn('shellSlice',hollow?tr('Exit 2D preview','退出二维预览'):tr('Preview on layers','逐层预览'),hollow?'wide on':'wide')+
    f('chamber',tr('Fill cavities below','填充小于'),0,100000000,1,'mm³')+
    '<div class="measureLine"><span id="measureInfo" role="status"></span><button id="jumpFilled" hidden>'+tr('Find filled','定位填充')+'</button></div>'+
    btn('editChambers',tr('View all chambers','查看全部空腔'))+
    hint(tr('Delete fills a whole chamber. Use Lasso in the preview for connected pockets.','按 Delete 填实整个空腔。用预览中的套索裁去相连的小腔。'))+
    f('pitch',tr('Target grid','目标精度'),.05,3,.05)+
    autoRepair()+runBtn(tr('Build hollow mesh','生成空心网格'))
  }else if(active==='holes'){
   if(drain)return editor.content(field,button)
   body=f('diameter',tr('Hole diameter','孔径'),.2,100)+f('depth',tr('Depth · 0 auto','深度 · 0 自动'),0,1000,.5)+
    hint(tr('Pick an outside face. Auto samples the wall across the bore. It can pass through a solid part.','点选外表面。自动深度会沿整个孔径采样壁厚，可能贯穿实心部件。'))+
    autoRepair()+btn('startBore',tr('Pick hole locations','点选孔位'),'primary wide')
  }
  const shell=part().shellInfo
  return '<div class="group" id="meshTools" data-pane="mesh"><h3>'+tr('Mesh tools','网格工具')+'</h3><div class="meshTabs">'+
   ['scale','split','cleanup','hollow','holes','decimate',...state().j.mode==='FDM'?['thin']:[]].map(k=>btn('meshTab_'+k,titles()[k],active===k?'on':'')).join('')+'</div>'+
   (part().alternateRaw?'<p class="hint">'+tr('Separate process meshes · Surface edits affect '+state().j.mode+' only. Scale, Split and Replace affect both.', '两种工艺的网格已分离。表面编辑只影响当前工艺，缩放、分割和替换仍影响两者。')+'</p>':'')+
   (shell?.sealed?'<p class="warn">'+tr(Number(shell.sealed)+(shell.sealed===1?' sealed chamber':' sealed chambers')+' · Add drain holes.',Number(shell.sealed)+' 个封闭空腔 · 请添加排液孔。')+'</p>':'')+
   (body?'<div class="meshForm">'+body+'</div>':'')+'</div>'
 }
 function leaveDrill(){
  if(!drain)return
  drain=false;editor.reset()
  const {view,gizmo,tab}=state()
  view.drills([])
  if(tab==='prepare')view.placement(gizmo)
 }
 function exitSlice(){
  if(!hollow)return
  hollow=false
  if($('shellSlice')){$('shellSlice').classList.remove('on');$('shellSlice').textContent=tr('Preview on layers','逐层预览')}
  const {view,gizmo,tab}=state()
  if(tab==='prepare')view.placement(gizmo)
 }
 function reset(){
  cavities.clear()
  leaveDrill()
  if(hollow)closePreview()
 }
 function task(raw,op,options){
  return new Promise((resolve,reject)=>{
   const worker=new Worker('mesh-worker.js',{type:'module'})
   const end=()=>{worker.terminate();cancelWork=undefined}
   cancelWork=()=>{end();reject(Error(tr('Cancelled','已取消')))}
   worker.onerror=e=>{end();reject(Error(e.message||'Mesh worker failed.'))}
   worker.onmessage=({data:m})=>{
    if(m.progress!==undefined){$('progress').value=m.progress;return}
    end()
    m.error?reject(Error(m.error)):resolve(m.result)
   }
   worker.postMessage({raw:raw.slice(),op,options})
  })
 }
 function resultText(op,r){
  if(op==='repairMesh')return tr('Closed surface check passed. Inspect the repaired surface and any orange loose pieces.','应用前检查修复的表面。')
  if(op==='island')return r.trim?tr('Trim the orange area through the first unsupported layer. The island may continue above it.','切除首个悬空层的橙色区域。上方可能仍有孤岛。'):tr('Remove the entire orange piece ('+r.span.toFixed(3)+' mm).','删除整个橙色碎片（'+r.span.toFixed(3)+' mm）。')
  if(op==='cleanup')return tr(r.count+(r.count===1?' loose piece':' loose pieces')+' in orange · '+r.duplicates+' duplicate or collapsed faces.',r.count+' 个橙色碎片 · '+r.duplicates+' 个重复或退化面。')
  if(op==='holes'){
   const n=r.paths.filter(h=>h.status!=='open').length
   return tr(r.paths.length+(r.paths.length===1?' hole':' holes')+' · '+r.sealed+(r.sealed===1?' sealed cavity remains. ':' sealed cavities remain. ')+(n?n+(n===1?' path needs review.':' paths need review.'):'Inspect the drain paths.'),r.paths.length+' 个孔 · 剩余 '+r.sealed+' 个封闭腔。'+(n?n+' 个孔需检查。':'请检查排液路径。'))
  }
  const grid=tr('Grid ','步长 ')+r.step.toFixed(3)+' mm · '+tr(r.ambiguous+' open columns. ',r.ambiguous+' 列开放轮廓。')
  return grid+(r.raw.length/9).toLocaleString()+tr(' triangles. Preview and Apply use this same mesh.',' 个三角面。预览与应用使用同一网格。')
 }
 async function review(op,result,pose){
  const viewer=agentView(world(result.raw,pose))
  const d=$('dialog')
  let disposeReview
  try{
   const note=repairSummary(result.repair)
   const prompt=ask(titles()[op],resultText(op,result)+' '+(note?note+'. ':'')+(part().alternateRaw?tr('Only the current process mesh changes. Check existing supports again.','仅当前工艺网格更新。'):tr('Both profiles share this mesh. Check existing supports again.','两种工艺共享此网格，请重新检查支撑。')),tr('Apply mesh','应用网格'))
   d.classList.add('meshReview')
   const box=$('dialogContent')
   if(op==='holes'){
    d.classList.add('drillReview')
    const cancel=$('cancel'),previous=cancel.textContent
    cancel.textContent=tr('Edit holes','编辑孔位')
    try{
     disposeReview=drillReview($,viewer,result,pose,editor.editing)
     const apply=await prompt
     if(!apply)editor.select(+$('boreSelect').value)
     return apply
    }finally{cancel.textContent=previous}
   }
   box.append(viewer.canvas)
   box.insertAdjacentHTML('beforeend','<label class="sectionControl">'+tr('Cutaway · drag the model to orbit','剖切 · 拖动模型旋转')+'<input type="range" id="meshSection" min="1" max="100" value="100"></label>')
   viewer.meshReview(result.removed?.length?world(result.removed,pose):null,op==='island')
   const cut=$('meshSection')
   cut.oninput=()=>viewer.section(+cut.value)
   cut.oninput()
   return await prompt
  }finally{disposeReview?.();viewer.dispose();d.classList.remove('meshReview','drillReview')}
 }
 async function process(op,cut=true,island){
  if(state().busy||state().view.dragging())return
  const {j,g}=state(),p=part(),o=values(),raw=source(j,p)
  if(op==='split'||op==='loose'){
   closePreview()
   const loose=op==='loose'
   const plane=loose?{}:await splitDialog($,ask,raw,j.pose)
   if(!plane||state().j!==j||part()!==p)return
   let pieces
   await run('Splitting model',async()=>{
    pieces=await task(raw,'split',{...plane,loose,minimum:o.minimum,shellInfo:p.shellInfo,alternateRaw:p.alternateRaw,alternateShell:p.alternateShell})
   })
   if(!pieces||state().j!==j||part()!==p)return
   if(pieces.some(p=>p.localSeal)&&!await ask('Cut outline closed locally','The source failed the closed-solid check. The cut outlines closed, but existing defects may remain. Inspect both pieces before printing.','Keep split'))return
   if(loose&&!await splitDialog($,ask,raw,j.pose,pieces))return
   if(state().j!==j||part()!==p)return
   actions.applySplit(pieces)
   return toast(pieces.length+' models in place. Select a piece to move it. Ctrl+Z to undo.')
  }
  if(op==='thin'){
   if(j.mode!=='FDM')return
   closePreview()
   let scan
   const width=o.thinWidth,layer=j.settings.FDM.layer,layers=Math.round(o.thinLayers)
   await run('Scanning thin areas',async()=>{scan=await task(raw,op,{pose:j.pose,width,layer,layers})})
   if(!scan||state().j!==j||p!==part())return
   const updated=await thinReview($,ask,raw,j.pose,scan,width)
   if(!updated||state().j!==j||p!==part())return
   reset()
   change(()=>{thickenPart(j,updated);o.choices={};o.cuts=[]})
   return toast('FDM mesh updated · Check support contacts and slice again · Ctrl+Z to undo')
  }
  if(op==='scale'){
   if(o.percent===100)return toast(tr('Choose a new scale.','请选择新的缩放比例。'))
   const k=o.percent/100
   if(k*(p.sourceScale||1)>100000||k*(p.sourceScale||1)<1e-6)return toast(tr('Scale outside limits.','缩放超出范围。'))
   await actions.scaleSelection(k,true)
   return
  }
  if(op==='hollow'&&p.shellInfo?.wall)return toast(tr('Already hollowed. Undo or replace the mesh to change the wall.','已抽壳，请撤销或替换原模型再更改壁厚。'))
  let result
  if(op==='hollow')result=await cavities.open(cut)
  else if(op==='decimate'){
   if(hollow)closePreview()
   result=await previewDecimation($,ask,raw,j.pose)
  }else{
   if(hollow)closePreview()
   const inv=new Matrix4().fromArray(j.pose).invert()
   const points=editor.holes.map(h=>({diameter:h.diameter,depth:h.depth,tangent:vec(h.path.tangent).transformDirection(inv).toArray(),point:vec(h.point).applyMatrix4(inv).toArray(),normal:vec(h.normal).transformDirection(inv).toArray()}))
   await run(titles()[op],async()=>{result=await task(raw,op,{...o,...island,holes:points,innerFaces:p.shellInfo?.innerFaces})})
  }
  if(!result||state().j!==j||p!==part())return
  if(!result.changed&&op==='repairMesh')return toast(tr('Closed surface check passed. No changes needed.','无需修复接缝。'))
  if(!result.changed)return toast(tr('No loose pieces or duplicate faces found at this size.','此阈值下没有独立碎片或重复面。'))
  if(op!=='hollow'&&op!=='decimate'&&(!await review(op,result,j.pose)||state().j!==j||p!==part()))return
  reset()
  change(()=>{
   o.choices={};o.cuts=[]
   if(op==='hollow')p.shellInfo={sealed:result.sealed,wall:o.wall}
   if(op==='holes'||op==='repairMesh'||result.trim)p.shellInfo={...p.shellInfo,sealed:result.sealed}
   if(op==='rebuild')delete p.shellInfo
   if(p.shellInfo){
    if(result.innerFaces)p.shellInfo.innerFaces=result.innerFaces
    else delete p.shellInfo.innerFaces
   }
   replacePart(j,p.name,result.raw,true)
  },op==='cleanup')
  if(op==='island')return true
  if(op==='hollow')return toast(tr(result.chambers+' kept · '+result.filled+' filled · Check drains and supports · Ctrl+Z to undo','保留 '+result.chambers+' · 填实 '+result.filled+' · 请检查排液和支撑 · Ctrl+Z 撤销'))
  toast(tr('Mesh updated · Check supports again · Ctrl+Z to undo','网格已更新 · 请重新检查支撑 · Ctrl+Z 撤销'))
 }
 function bind(){
  const {g,view,render}=state(),o=values(),size=active==='scale'?layoutHeight():g.boundingBox.max.z-g.boundingBox.min.z
  const click=(id,fn)=>{if($(id))$(id).onclick=()=>{if(!state().busy&&!view.dragging())fn()}}
  for(const k of ['scale','split','cleanup','hollow','holes','decimate','thin'])click('meshTab_'+k,()=>{
   reset();active=active===k?'':k;render()
   $('meshTools').scrollIntoView({block:'nearest'})
  })
  if(drain){
   editor.bind()
   click('cancelBore',()=>{leaveDrill();render()})
   click('processMesh',()=>process('holes').catch(e=>toast(e.message)))
   return
  }
  for(const k of Object.keys(o)){
   const el=$('mesh_'+k)
   if(!el)continue
   const update=()=>{
    const next=number(el)
    if(next===o[k])return
    o[k]=next
    if(k==='percent')$('scaleZ').value=+(size*o.percent/100).toFixed(4)
    if(['wall','pitch','patchLimit','weldLimit'].includes(k))cavities.resetMeasurements()
    if(k==='chamber')cavities.info()
    if(hollow)actions.schedulePreview()
   }
   el.onchange=()=>{update();el.value=o[k]}
   if(['wall','pitch','chamber','diameter','depth'].includes(k))el.oninput=()=>{if(el.value!=='')update()}
  }
  if($('joinSolids'))$('joinSolids').onchange=e=>{o.joinSolids=e.target.checked}
  if($('scaleZ'))$('scaleZ').onchange=()=>{
   const p=$('mesh_percent')
   p.value=+(number($('scaleZ'))*100/Math.max(.000001,size)).toFixed(5)
   p.onchange()
  }
  cavities.info()
  click('editChambers',()=>process('hollow',false).catch(e=>toast(e.message)))
  click('jumpFilled',cavities.jump)
  click('shellSlice',()=>{
   if(hollow)return closePreview()
   hollow=true;view.placement(null);cavities.refresh()
   $('shellSlice').textContent=tr('Exit 2D preview','退出二维预览');$('shellSlice').classList.add('on')
   const layer=$('timelineLayer'),z=(+layer.value-.5)*state().j.settings[state().j.mode].layer
   if(z<=g.boundingBox.min.z||z>=g.boundingBox.max.z)layer.value=Math.ceil((g.boundingBox.max.z+g.boundingBox.min.z)/2/state().j.settings[state().j.mode].layer)
   showLayer()
  })
  click('startBore',()=>{
   closePreview();drain=true;editor.reset();view.placement(null)
   if(!$('showModel').classList.contains('on'))$('showModel').click()
   render()
  })
  click('processMesh',()=>process(active==='cleanup'?'repairMesh':active).catch(e=>toast(e.message)))
  click('splitLoose',()=>process('loose').catch(e=>toast(e.message)))
  click('looseOnly',()=>process('cleanup').catch(e=>toast(e.message)))
  click('rebuildSolid',()=>process('rebuild').catch(e=>toast(e.message)))
 }
 return {deleteIsland:(contact,region)=>{
  const {j}=state()
  const {poses,layer,pitch}=j.review
  const local=vec(contact).applyMatrix4(new Matrix4().fromArray(j.pose).invert()).toArray()
  return process('island',true,{contact:local,region,pose:poses[j.active],layer,pitch})
 },bind,content,reset,resetChoices:()=>{values().choices={};values().cuts=[]},canPreview:()=>active==='hollow'&&!part().shellInfo?.wall,exitSlice,drilling:()=>drain?editor:null,stop:()=>{cancelWork?.();cavities.clear();cavities.info()},tint:cavities.tint,
  hollow:()=>hollow?{measured:cavities.token(),wall:values().wall,bottom:state().g.boundingBox.min.z,top:state().g.boundingBox.max.z}:null}
}
