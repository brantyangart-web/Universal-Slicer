import {risks,contactMetrics} from './print-check.mjs'
import {baseMode} from './contact-fit.mjs'
import {workingJob,configFor} from './models.mjs'

export const zh=()=>document.documentElement.lang==='zh-CN'
export const tr=(en,cn)=>zh()?cn:en
import {strength} from './strength.mjs'
export function contactControls(s,types=strength){
 const light=types.Light.contact.toFixed(2),base=types.Medium.contact.toFixed(2)+' / '+types.Heavy.contact.toFixed(2)
 const options=[tr('Auto','自动'),tr('Character','角色'),tr('Base','底座')]
 const note=[
  tr('Light tips for small parts. Broad or bulky parts get stronger low anchors.','小模型使用轻型接触点，宽大或厚重模型加强下部锚点。'),
  tr('Aim for '+light+' mm or smaller tips. Keep load-bearing trunks sturdy.','接触直径目标不超过 '+light+' mm，承重支柱保持强度。'),
  tr('Spread '+base+' mm anchors over broad, low surfaces.','在底部宽阔区域分散布置 '+base+' mm 锚点。')
 ][s.purpose]
 return '<div class="fitControls"><h3>'+tr('Contact style','接触类型')+'</h3><div class="fitModes segment">'+options.map((name,i)=>
  '<button data-purpose="'+i+'" aria-pressed="'+(i===s.purpose)+'" class="bare '+(i===s.purpose?'on':'')+'">'+name+'</button>').join('')+
  '</div><p class="hint">'+note+'</p></div>'
}
export function checkPanel(state,list){
 const stats=state?.stats
 let html='<div class="group report"><h3>'+tr('Print check','打印检查')+'<span>'+(!stats?tr('Not checked','待检查'):list.length+' '+tr('warnings','条警告'))+'</span></h3>'
 if(stats)html+='<div class="readings"><div>'+tr('First layer','首层')+'<b>'+stats.bed.toFixed(1)+' mm²</b></div><div>'+tr('Peak model','模型峰值')+'<b>'+stats.peak.toFixed(1)+' mm²</b></div></div>'
 html+='<button id="runCheck" class="wide primary">'+(stats?tr('Recheck layers','重新检查切层'):tr('Check this model','检查此模型'))+'</button>'
 if(stats&&state.resin)html+='<p class="hint">'+tr('Contact target','接触目标')+' · '+(state.base?tr('Base','底座'):tr('Character','角色'))+' · '+state.contacts.anchors.length+' '+tr('early anchor zones','个早期锚固区')+'</p>'
 if(stats&&!list.length)html+='<p class="positive">'+tr('No warnings in the checks run.','已执行的检查未发现警告。')+'</p>'
 for(const item of list){
  html+='<article data-risk="'+item.key+'" class="'+(item.severe?'critical':'advice')+'"><strong>'+item.title+'</strong><p>'+item.detail+'</p>'
  if(item.layer!==undefined)html+='<button data-risk-layer="'+item.layer+'">'+tr('Preview layer ','预览层 ')+(item.layer+1)+'</button>'
  if(item.markers)html+='<button id="riskIslands">'+tr('Open island list','查看孤岛列表')+'</button>'
  if(item.ids?.length)html+='<div class="riskIds">'+item.ids.map(id=>'<button data-risk-id="'+id+'">#'+id+'</button>').join('')+'</div>'
  html+='</article>'
 }
 return html+'<p class="hint">'+tr('Geometry estimates for the active model. Exposure, material, lift forces and printer calibration are unknown.','仅估算当前模型几何。未模拟曝光、材料、剥离力和打印机校准。')+'</p></div>'
}

// Never reuse a check after a geometry, placement, process or mask change.
// Key by source buffer so reopening another project cannot inherit results.
const checked=new WeakMap()
function key(j){return j.mode+':'+j.active}
function stamp(j){
 const {settings,raft,bracing,raftShapes,forest,treeOptions,posts,mode,pose,islandFilter}=workingJob(j)
 return JSON.stringify([settings[mode],raft,bracing,raftShapes,forest,treeOptions,posts,pose,islandFilter,j.parts[j.active].solved])
}
export function rememberCheck(j,result){
 const {stats,contacts}=result,resin=j.mode==='Resin'
 const state={stats,contacts,resin,base:resin&&baseMode(j.settings.Resin,stats),stamp:stamp(j)}
 if(!checked.has(j.raw))checked.set(j.raw,new Map())
 checked.get(j.raw).set(key(j),state)
 return state
}
export function previousCheck(j){
 const state=checked.get(j.raw)?.get(key(j))
 return state&&j.review&&state.stamp===stamp(j)?state:null
}
export function exportSummary(source,target,mesh,errors){
 const lines=[]
 for(const [i,part] of target.parts.entries()){
  const original=part.sourceIndex,same=configFor(source,original).mode===target.mode
  const current={...source,...configFor(source,original),active:original,pose:source.parts[original].pose,
   review:original===source.active?source.review:source.parts[original].scan}
  const state=same&&previousCheck(current)
  const local={...target,...configFor(target,i),active:i,pose:part.pose}
  const job=workingJob(local),bad=new Map(job.posts.filter(p=>errors.has(p.id)).map(p=>[p.id,errors.get(p.id)]))
  const contacts=state?.contacts||contactMetrics(job,mesh,bad)
  const issues=risks(job,state?.stats,contacts,bad,state?.remaining||0,zh())
  const reasons=issues.map(r=>r.title)
  if(!state)reasons.unshift(tr('Layers unchecked. Run Print check in Review.','切层待检查。请在复查页面运行打印检查。'))
  if(reasons.length)lines.push(part.name+' · '+reasons.join(' / '))
 }
 return lines.join('\n')
}
