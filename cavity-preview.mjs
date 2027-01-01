import {tr} from './check-panel.mjs'
import {source} from './plate.mjs'
import {chamberSections,measuredLayer} from './hollow-layer.mjs'
import {chamberGroups,savingFraction} from './chamber-policy.mjs'
import {reviewChambers} from './chamber-review.mjs'

export function cavityPreview($,state,actions,values,showing){
 let session,timer,id=0,last=-1
 function info(){
  const line=$('measureInfo')
  if(!line)return
  const s=session,opts=values(),result=s?.result
  let text=tr('Preview to measure connected cavities in 3D.','开启预览后将测量三维连通空腔。')
  $('jumpFilled').hidden=true
  if(result){
   const {kept,filled}=chamberGroups(result.plan.parts,opts)
   const manual=Object.keys(opts.choices).length
   text=tr(kept.length+' kept · '+filled.length+' filled', '保留 '+kept.length+' · 填实 '+filled.length)
   const removed=kept.reduce((v,i)=>v+result.plan.parts[i].volume,0)
   const share=savingFraction(removed,result.solidVolume,result.ambiguous)
   if(!opts.cuts.length&&share!==null)text+=tr(' · ≈'+(removed/1000).toFixed(2)+' mL saved ('+(share*100).toFixed(1)+'%)',' · 约节省 '+(removed/1000).toFixed(2)+' mL ('+(share*100).toFixed(1)+'%)')
   if(Math.abs(result.step-opts.pitch)>1e-6)text+=tr(' · Effective grid ',' · 实际精度 ')+result.step.toFixed(3)+' mm'
   if(manual)text+=tr(' · '+manual+' manual',' · 手动 '+manual)
   if(opts.cuts.length)text+=tr(' · '+opts.cuts.length+(opts.cuts.length===1?' lasso mark':' lasso marks'),' · 套索标记 '+opts.cuts.length+' 次')
   if(result.ambiguous)text+=tr(' · Open contours',' · 轮廓开放')
   $('jumpFilled').hidden=!filled.length
  }else if(s?.error)text=s.error
  else if(s||timer)text=tr('Measuring 3D chambers… ','正在测量三维空腔… ')+Math.round((s?.progress||0)*100)+'%'
  line.dataset.ready=result?'yes':'no'
  line.classList.toggle('warn',!!s?.error)
  line.textContent=text
 }
 function clear(){
  clearTimeout(timer);timer=0;last=-1
  const old=session;session=null
  old?.worker.terminate()
  old?.reject?.(Error(tr('Cancelled','已取消')))
 }
 function send(s,op,extra){
  return new Promise((resolve,reject)=>{
   s.reject=reject
   s.worker.onmessage=({data})=>{
    if(session!==s)return
    if(data.progress!==undefined){
     s.progress=data.progress
     if(s.blocking)$('progress').value=data.progress
     else info()
     return
    }
    s.reject=null
    if(data.error)reject(Error(data.error))
    else resolve(data.result)
   }
   s.worker.onerror=e=>reject(Error(e.message||'Chamber analysis failed.'))
   s.worker.postMessage({op,...extra},extra.raw?[extra.raw.buffer]:[])
  })
 }
 function start(){
  clearTimeout(timer);timer=0
  if(session&&!session.error)return session
  clear()
  const {j}=state(),p=j.parts[j.active],o=values()
  const s=session={id:++id,worker:new Worker('mesh-worker.js',{type:'module'}),part:p,wall:o.wall,pitch:o.pitch}
  s.pending=send(s,'chambers',{raw:source(j,p).slice(),options:{wall:o.wall,pitch:o.pitch,patchLimit:o.patchLimit,weldLimit:o.weldLimit,pose:j.pose}})
   .then(result=>{
    if(session!==s)return
    s.result=result
    info();if(showing())actions.schedulePreview()
    return result
   }).catch(e=>{
    if(session!==s)return
    s.worker.terminate();s.reject=null;s.error=e.message
    info()
   })
  info()
  return s
 }
 function refresh(){
  if(!session&&!timer){
   timer=setTimeout(start,220)
  }
  info()
 }
 function resetMeasurements(){
  if(values().cuts.length||Object.keys(values().choices).length)actions.toast(tr('Wall or grid changed. Manual chamber choices reset.','壁厚或精度已改变，手动空腔选择已重置。'))
  values().choices={};values().cuts=[]
  clear()
  if(showing())refresh()
  else info()
 }
 function tint({roles,warnings},grid,i,token){
  const s=session
  if(s?.id!==token||!s.result)return
  const {plan}=s.result
  if(!s.labels||s.grid!==grid){
   s.labels=chamberSections(plan,grid);s.grid=grid
  }
  return measuredLayer({mask:roles,warnings},grid,s.labels(i),plan.parts,values(),-1,i,state().j.pose)
 }
 function go(layer){
  if(!showing())$('shellSlice').click()
  if(layer!=null){
   $('timelineLayer').value=layer+1
   actions.showLayer()
  }
 }
 function jump(){
  if(!session?.result)return
  const {j}=state(),{parts}=session.result.plan
  const {filled}=chamberGroups(parts,values())
  if(!filled.length)return
  last=filled[(filled.indexOf(last)+1)%filled.length]
  go(Math.floor(parts[last].z/j.settings[j.mode].layer))
  actions.toast(tr('Filled #','已填实 #')+(last+1)+' · '+Number(parts[last].volume.toPrecision(3))+' mm³')
 }
 async function open(cut){
  const {j,g}=state(),opts=values(),s=start()
  if(!s.result){
   s.blocking=true
   await actions.run(tr('Measuring chambers','测量空腔'),async()=>{await s.pending})
   s.blocking=false
  }
  if(session!==s||state().j!==j)return
  if(!s.result)return actions.toast(s.error)
  s.history??=[]
  const result=await reviewChambers($,actions.ask,g.attributes.position.array,s.result,j.settings[j.mode].layer,opts,cut,s.history,j.pose,j.mode)
  if(session!==s||state().j!==j)return
  $('mesh_chamber').value=opts.chamber
  info()
  if(!result.apply){go(result.layer);actions.schedulePreview();return}
  if(showing())actions.closePreview()
  let output
  s.blocking=true
  try{
   await actions.run(tr('Building hollow mesh','生成空心网格'),async()=>{
    output=await send(s,'applyChambers',{options:{chamber:opts.chamber,choices:opts.choices,cuts:opts.cuts}})
   })
   if(session===s&&state().j===j)return output
  }finally{if(session===s){clear();info()}}
 }
 return {info,clear,refresh,resetMeasurements,open,tint,jump,token:()=>session?.result?session.id:0}
}

