import {tr} from './check-panel.mjs'
export function traceUI($,state,apply,toast){
 let preview,session
 function options(){
  const {j}=state()
  return {area:24,rim:true,interior:true,rimSpacing:2.2,spacing:3,...j.parts[j.active].traceSettings?.[j.mode]}
 }
 function content({field,button,check}){
  const o=options()
  return '<details id="traceOptions" class="meshGroup" '+($('traceOptions')?.open?'open':'')+'><summary>'+tr('Reinforce overhangs','悬垂区域补强')+'</summary>'+
   '<p class="hint">'+tr('Drag a value to preview live. Gold diamonds trace the rim and lavender dots fill the interior. Existing supports stay in place.','拖动数值实时预览。金色菱形标记边缘，淡紫色圆点标记内部，保留已有支撑。')+'</p>'+
   field('traceArea',tr('Minimum area','最小面积'),o.area,.2,50000,1,'mm²')+
   [['rim','Rim','边缘','rimSpacing'],['interior','Interior','内部','spacing']].map(([key,en,cn,d])=>
    '<div class="traceGroup">'+check('trace'+key,tr(en,cn),'',o[key])+field('trace'+d,tr('Spacing','间距'),o[d],.35,30,.1)+'</div>').join('')+
   button('traceNow','scan-line',tr('Preview overhangs','预览悬垂补强'),'wide')+
   '<p class="hint" id="traceCount"></p><div class="pair" id="traceApply" hidden>'+button('traceCancel',null,tr('Cancel','取消'))+button('tracePlace','check',tr('Add supports','添加支撑'),'primary')+'</div></details>'
 }
 function clear(){
  session?.worker.terminate();session=null
  if(preview)state().view.tracePreview()
  preview=null
  if($('traceNow'))$('traceNow').hidden=false
  if($('traceApply'))$('traceApply').hidden=true
  if($('traceCount'))$('traceCount').textContent=''
 }
 function show(){
  if(!session)return
  $('traceNow').hidden=true
  $('traceApply').hidden=false
  const pending=!!session.inFlight
  $('tracePlace').disabled=true
  $('traceCount').setAttribute('aria-busy',String(pending))
  if(!preview){
   $('traceCount').textContent=tr('Tracing overhangs…','正在追踪悬垂区域…')
   return
  }
  const {patches,surface,tips,limited,rimCount,interiorCount}=preview
  $('traceCount').textContent=tr(patches+(patches===1?' area · ':' areas · ')+surface.toFixed(0)+' mm² · '+rimCount+' rim · '+interiorCount+' inside',
   patches+' 个区域 · '+surface.toFixed(0)+' mm² · 边缘 '+rimCount+' · 内部 '+interiorCount)+
    (limited?tr(' · Over 600 tips. Increase spacing.',' · 超过 600 个触点，请增大间距。'):!tips.length?tr(' · No new contacts.',' · 无需添加触点。'):'')
  if(pending)$('traceCount').textContent+=' …'
  $('tracePlace').disabled=pending||limited||!tips.length
 }
 function request(explicit=false){
  const {j,raw,view,posts,locked,prepare,tab}=state()
  if(tab!=='support'||!$('traceOptions')?.open||$('traceOptions').closest('.offPage'))return
  if(locked){if(explicit)toast(tr('Finish the current edit first.','请先完成当前编辑。'));return}
  const o=options()
  if(!o.rim&&!o.interior){
   clear();$('traceCount').textContent=tr('Choose rim or interior.','请选择边缘或内部。');return
  }
  const s=j.settings[j.mode],angle=Math.min(90,Math.max(0,+$('angle').value))
  const config={...o,angle,inset:Math.max(.22,.6*Math.max(j.mode==='FDM'?s.nozzle:0,s.tip*s.scale))}
  const signature=JSON.stringify(config)
  if(!session){
   prepare()
   const worker=new Worker('worker.js')
   const job=session={worker,j,raw}
   const fail=msg=>{if(job===session){clear();toast(msg)}}
   worker.onerror=e=>fail(e.message)
   worker.onmessage=({data})=>{
    if(session!==job)return
    const now=state()
    if(now.j!==j||now.raw!==raw||now.tab!=='support'||!$('traceOptions')?.open){clear();return}
    const next=job.queued
    job.inFlight=false;job.queued=null
    if(data.error&&!next)return fail(data.error)
    if(data.result){
     preview=data.result
     view.tracePreview(preview.tips,preview.rimCount)
    }
    if(next)submit(next)
    show()
   }
   job.first={raw,posts:posts.map(p=>({tip:p.tip}))}
   view.overhang(true,angle)
  }
  if(signature===session.requested)return
  session.requested=signature
  if(session.inFlight)session.queued=config
  else submit(config)
  show()
 }
 function submit(config){
  const job=session
  job.inFlight=true
  job.worker.postMessage({op:'trace',...job.first,options:config})
  job.first=null
 }
 function bind(number){
  const o=options()
  for(const [id,k] of [['Area','area'],['rim','rim'],['interior','interior'],['spacing','spacing'],['rimSpacing','rimSpacing']]){
   const el=$('trace'+id)
   const update=()=>{
    if(el.value==='')return
    o[k]=el.type==='checkbox'?el.checked:number(el)
    const {j,markDirty}=state(),part=j.parts[j.active]
    markDirty()
    part.traceSettings??={}
    part.traceSettings[j.mode]=o
    request()
   }
   if(el.type!=='checkbox')el.oninput=update
   el.onchange=()=>{
    update()
    if(el.type!=='checkbox')el.value=o[k]
   }
  }
  $('traceOptions').ontoggle=()=>{if(!$('traceOptions').open)clear()}
  $('traceCancel').onclick=clear
  $('tracePlace').onclick=()=>{if(preview&&!session?.inFlight&&!preview.limited&&preview.tips.length)apply(preview.tips)}
  $('traceNow').onclick=()=>request(true)
  show()
 }
 return {content,bind,clear,request,active:()=>!!session}
}
