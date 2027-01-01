import {tr} from './check-panel.mjs'
import {workingJob} from './models.mjs'
import {agentView} from './agent-view.mjs'

const metrics={
 collisionsOrDetached:['Collisions / detached','相交或脱离'],islands:['Islands','孤岛'],fusion:['Fusion risk','粘连风险'],
 underPointOne:['Clearance < 0.10 mm','间距小于 0.10 mm'],plateRisk:['Bed adhesion risk','平台附着风险'],
 anchorDeficit:['Missing anchors','缺少锚点'],overlaps:['Overlaps','重叠'],crowded:['Crowded tips','接触点过密'],
 shortTapers:['Short tapers','锥尖过短'],slender:['Slender shafts','细长支柱'],largeDetailTips:['Large detail tips','细节触点过大'],
 truncated:['Incomplete scan','扫描不完整'],processWarnings:['Process warnings','工艺警告']
}
export function liveUI($,state,apply,toast){
 const api=window.desktop,button=$('mcp')
 const setup=document.createElement('dialog'),review=document.createElement('dialog')
 setup.id='mcpSetup';review.id='mcpReview';document.body.append(setup,review)
 let enabled=false,worker,client,identity,waiter,picture,current
 function status(){
  button.classList.toggle('enabled',enabled)
  button.classList.toggle('reading',!!waiter)
  button.textContent=waiter?'MCP …':enabled?'● MCP':'MCP'
  button.title=tr('Connect a local MCP client','连接本地 MCP 客户端')
 }
 const close=()=>{
  if(review.open)review.close()
  current=null
 }
 function invalidate(){
  close()
  worker?.terminate();worker=client=identity=null
  waiter?.reject(Error('Model or settings changed. Inspect again.'));waiter=null
  picture?.dispose();picture=null
  status()
 }
 const hide=()=>{setup.close()}
 button.onclick=async()=>{
  const info=await api.agentInfo()
  const config=JSON.stringify({mcpServers:{'universal-slicer':{command:info.command,args:[info.launcher]}}},null,2)
  setup.innerHTML='<h2>'+tr('Live MCP','实时 MCP')+'</h2><p>'+tr('Allow a local client to inspect the active model, including unsaved changes, render model views and propose support edits. You decide what to apply. The connection ends when this window closes.','允许本地客户端查看当前模型和未保存的改动、渲染模型视图并建议调整支撑。由你决定是否应用，关闭窗口即断开。')+'</p>'+
   '<button id="toggleMcp" class="wide primary"></button><p id="connectionNote"></p>'+
   '<strong>'+tr('LM Studio · Local command','LM Studio · 本地命令')+'</strong><p>'+tr('Command','命令')+' <code id="nodeCommand"></code><br>'+tr('One argument (copy the entire path)','一个参数（复制完整路径）')+'</p>'+
   '<textarea id="agentPath" rows="3" readonly></textarea><div class="pair"><button id="copyCmd">'+tr('Copy command','复制命令')+'</button><button id="copyArg">'+tr('Copy argument','复制参数')+'</button><button id="copyMcp">'+tr('Copy MCP JSON','复制 MCP JSON')+'</button></div>'+
   '<p>'+tr('Node.js 20+. Start with inspect_supports. Only enable tools for clients you trust. A cloud model can receive results and images.','需要 Node.js 20+。先调用 inspect_supports。仅向可信客户端开启工具，云端模型可能收到结果和图片。')+'</p><footer><button id="closeMcp">'+tr('Done','完成')+'</button></footer>'
  $('nodeCommand').textContent=info.command
  $('agentPath').value=info.launcher
  function sync(){
   $('toggleMcp').textContent=enabled?tr('Disable live MCP','关闭实时 MCP'):tr('Enable live MCP','开启实时 MCP')
   $('connectionNote').textContent=enabled?tr('Ready · Active model only','就绪 · 仅当前模型'):tr('Off · No client access','已关闭 · 无客户端访问')
   status()
  }
  enabled=info.enabled;sync()
  $('toggleMcp').onclick=async e=>{
   const b=e.target;b.disabled=true
   try{
    enabled=await api.agentEnable(!enabled)
    if(!enabled)invalidate()
    sync()
   }catch(err){$('connectionNote').textContent=err.message}
   finally{b.disabled=false}
  }
  async function copy(text){
   try{await navigator.clipboard.writeText(text);$('connectionNote').textContent=tr('Copied','已复制')}
   catch{$('agentPath').value=text;$('agentPath').select()}
  }
  $('copyCmd').onclick=()=>copy(info.command)
  $('copyArg').onclick=()=>copy(info.launcher);$('copyMcp').onclick=()=>copy(config)
  $('closeMcp').onclick=hide;setup.showModal()
 }
 function show(info,original,preview,result){
  current=preview
  const verdict=result.vsOriginal.verdict
  const words={better:tr('Improved','改善'),mixed:tr('Mixed results','有利有弊'),worse:tr('More risks','风险增加'),unchanged:tr('Same score','评分相同')}
  const row=(label,a,b)=>'<div class="metric"><span>'+label+'</span><b>'+a+'</b><b class="'+(a<b?'riskier':a>b?'better':'')+'">'+b+'</b></div>'
  review.innerHTML='<div class="compareTitle"><h2>MCP · '+tr('Proposal','方案')+' #'+result.candidate+'</h2><strong id="mcpPart"></strong></div>'+
   '<div class="compareBody"><div class="compareMain"><div id="compareView"></div><div class="pair"><button id="mcpBefore">'+tr('Original','原始')+'</button><button id="mcpAfter">'+tr('Proposed','建议')+'</button></div><small>'+tr('Drag to orbit · Wheel to zoom · Gold marks changed posts','拖动旋转 · 滚轮缩放 · 金色为变化的支柱')+'</small></div>'+
   '<div class="compareStats"><h3>'+words[verdict]+'</h3><div class="metric"><strong>'+tr('Print check','打印检查')+'</strong><span>'+tr('Before','之前')+'</span><span>'+tr('After','之后')+'</span></div>'+
   '<div class="metric"><span>'+tr('Supports','支撑')+'</span><b>'+original.count+'</b><b>'+preview.count+'</b></div>'+
   Object.entries(metrics).map(([k,labels])=>row(tr(...labels),original.score[k],preview.score[k])).join('')+'</div></div>'+
   '<footer><small>'+tr('Geometry estimates only. Accept creates one undo step.','仅为几何估算。应用后可一次撤销。')+'</small><div class="flex"></div><button id="rejectMcp">'+tr('Reject','拒绝')+'</button><button id="acceptMcp" class="primary">'+tr('Accept proposal','应用方案')+'</button></footer>'
  $('mcpPart').textContent=info.model+' · '+info.name+' · '+identity.mode
  $('compareView').append(picture.canvas)
  function draw(after){
   $('mcpAfter').classList.toggle('on',after)
   $('mcpBefore').classList.toggle('on',!after)
   $('acceptMcp').disabled=!after||!!waiter
   picture.show(after?preview:original,after?original:preview)
  }
  $('mcpBefore').onclick=()=>draw(false);$('mcpAfter').onclick=()=>draw(true)
  $('rejectMcp').onclick=invalidate
  $('acceptMcp').onclick=()=>{
   if(waiter||!current||!same()||state().locked)return
   const edit=current
   invalidate()
   apply(edit)
  }
  draw(true)
  if(!review.open)review.showModal()
 }
 review.oncancel=e=>{e.preventDefault();invalidate()}
 function same(){
  const {j,raw}=state()
  return identity&&identity.raw===raw&&identity.active===j.active&&identity.mode===j.mode
 }
 function submit(payload){
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{if(waiter){invalidate();toast(tr('MCP scan timed out','MCP 扫描超时'))}},175000)
   waiter={resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}}
   if(review.open)$('acceptMcp').disabled=true
   status()
   worker.postMessage(payload)
  })
 }
 async function handle(m){
  if(!enabled)throw Error('Enable live MCP in Universal Slicer first.')
  if(waiter||state().locked)throw Error('Slicer busy. Finish placement or close the current dialog, then retry.')
  if(worker&&!same())invalidate()
  const {j,raw}=state(),info={model:j.active+1,name:j.parts[j.active].name,totalModels:j.parts.length}
  let start
  if(!worker||client!==m.client){
   if(review.open)throw Error('Another client has an open proposal. Review it first.')
   if(m.name!=='inspect_supports')throw Error('Inspect the current model with inspect_supports first. Previous proposals expired.')
   if(m.input.candidate)throw Error('Inspect candidate 0 first.')
   invalidate()
   identity={raw,active:j.active,mode:j.mode}
   start={raw,job:workingJob(j),info}
   worker=new Worker('live-worker.js')
   worker.onmessage=e=>waiter?.resolve(e.data)
   worker.onerror=e=>{waiter?.reject(Error(e.message||'Analysis worker error'));invalidate()}
  }
  const {result,error,preview,original}=await submit({start,name:m.name,input:m.input})
  if(error)throw Error(error)
  if(!same()||state().locked)throw Error('Active layout changed or busy. Inspect again.')
  client=m.client
  if(preview){
   picture??=agentView(raw)
   if(m.name==='capture_view')return {image:picture.capture(preview,m.input)}
   show(info,original,preview,result)
  }
  return {...result,activeModel:info.model,process:j.mode}
 }
 api.onAgent(async m=>{
  if(waiter)return api.agentAnswer({id:m.id,error:'Slicer is checking another request. Retry.'})
  try{api.agentAnswer({id:m.id,result:await handle(m)})}
  catch(e){api.agentAnswer({id:m.id,error:e.message})}
  finally{
   waiter=null;status()
   if(review.open)$('acceptMcp').disabled=!$('mcpAfter').classList.contains('on')
  }
 })
 return {invalidate,open:()=>review.open||setup.open}
}
