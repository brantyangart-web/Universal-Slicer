import {appliedType,editType,types,presets,chooseType,fitTypes} from './fdm-types.mjs'
import {maxPaddingLayers} from './fdm-gap.mjs'
import {treeSettings,needsRebuild} from './fdm-mesh.mjs'
import {setForest} from './anchors.mjs'
import {tr} from './check-panel.mjs'

function buttons(s,local,active){
 const options=presets(s)
 return '<div class="fdmTypes segment">'+types.map((name,i)=>{
  const {tip,gap}=options[name]
  const title=tr(name,['轻型','中型','重型'][i])
  return '<button class="bare grade'+name+' '+(active===name?'on':'')+'" aria-pressed="'+(active===name)+'" id="'+(local?'assign':'fdm')+name+'">'+title+
   '<small>Ø '+Number(tip.toFixed(3))+' · '+(gap>0?'+':'')+gap+'</small></button>'
 }).join('')+'</div>'
}
export function typeSettings(s,field){
 const library=presets(s)
 return '<div class="group" data-pane="size"><h3>'+tr('FDM support presets','FDM 支撑预设')+'</h3>'+
  '<p class="hint">'+tr('Editing a preset leaves existing supports unchanged. Choose the type in Auto or on selected tips to apply it.','编辑预设不改变现有支撑。在自动或选中的触点上选择类型以应用。')+'</p>'+
  types.map((name,i)=>{
   const {tip,gap}=library[name]
   return '<div class="presetRow"><h3 class="grade'+name+'">'+tr(name,['轻型','中型','重型'][i])+
    '<span id="distance'+name+'">'+distance(s,gap)+'</span></h3>'+
    field('presetTip'+name,tr('Tip diameter','尖端直径'),tip,.04,5,.01)+
    field('presetGap'+name,tr('Contact gap','接触间隙'),gap,-maxPaddingLayers,8,1,tr('layers','层'))+'</div>'
  }).join('')+'</div>'
}
function distance(s,gap){
 return (gap>0?'+':'')+Number((gap*s.layer).toFixed(4))+' mm'
}
export function typePanel(s,field){
 return '<h3>'+tr('Support type','支撑类型')+'<span>'+tr('Model default','模型默认')+'</span></h3>'+
  buttons(s,false,appliedType(s))+
  '<div class="hint">'+tr('Right-click a tree to set its tip type. Shift-click to group tips.','右键设置树状支撑触点类型。Shift 单击多选。')+'</div>'+
  field('typeTip',tr('Tip diameter','尖端直径'),s.tip,.04,5,.01)+
  (s.tip<s.nozzle?'<div class="hint warn">'+tr('Below nozzle width. Check that the tip survives slicing.','小于喷嘴宽度，请检查切片后是否保留尖端。')+'</div>':'')
}
export function bindTypes($,job,g,ids,{bind,change,toast,remember,locked}){
 const s=job.settings.FDM
 for(const name of types)for(const key of ['tip','gap']){
  const el=$((key==='gap'?'presetGap':'presetTip')+name)
  el.onchange=()=>{
   const previous=presets(s)[name][key]
   if(locked()||!Number.isFinite(el.valueAsNumber)){el.value=previous;return}
   const value=Math.min(+el.max,Math.max(+el.min,key==='gap'?Math.round(el.valueAsNumber):el.valueAsNumber))
   el.value=value
   if(value===previous)return
   remember()
   $('undo').disabled=false;$('redo').disabled=true
   editType(s,name,key,value)
   $('distance'+name).textContent=distance(s,presets(s)[name].gap)
   // Keep focus in the editor while updating the hidden Auto controls.
   const row=document.querySelector('#process .fdmTypes')
   if(row){row.outerHTML=buttons(s,false,appliedType(s));bindModel()}
  }
 }
 const chosen=[...ids].filter(i=>i<0)
 const individual=chosen.length&&$('selection')
 if(individual){
  const overrides=chosen.map(i=>job.forest.tips[-i-1].override)
  const single=overrides.every(v=>v?.name===overrides[0]?.name&&v?.tip===overrides[0]?.tip&&v?.gap===overrides[0]?.gap)
  const active=single?overrides[0]?.name:null
  const stored=active&&presets(s)[active]
  const info=single?(active?('Ø '+overrides[0].tip+' · '+(overrides[0].gap>0?'+':'')+overrides[0].gap+' '+tr(Math.abs(overrides[0].gap)===1?'layer':'layers','层')):tr('Model default','模型默认')):tr('Mixed','混合')
  individual.insertAdjacentHTML('afterbegin','<h3>'+tr('Selected tips ('+chosen.length+')','选中的尖端')+'<span>'+info+'</span></h3>'+
   buttons(s,true,stored&&stored.tip===overrides[0].tip&&stored.gap===overrides[0].gap?active:null)+'<button id="inheritType" class="wide">'+tr('Use model default','使用模型默认值')+'</button>')
 }
 function apply(name,local){
  try{
   const next=local?s:chooseType(s,name)
   const options=treeSettings({...job,settings:{...job.settings,FDM:next}})
   const changes=new Map()
   if(local)for(const i of chosen)changes.set(-i-1,name?{name,...presets(s)[name]}:null)
   const forest=fitTypes(job.forest,g,options,changes,!local)
   change(()=>{
    job.settings.FDM=next
    if(forest)setForest(job,forest)
   })
   if(needsRebuild(job))toast(tr('Rebuild trees to apply all settings.','重建树状支撑以应用所有参数。'))
   else if(local&&name&&presets(s)[name].tip<s.nozzle)toast(tr('Thin tip · Verify the sliced path.','尖端较细，请检查切片路径。'))
  }catch(error){toast(error.message)}
 }
 function bindModel(){
  for(const name of types)bind('fdm'+name,()=>{if(appliedType(s)!==name)apply(name,false)})
 }
 bindModel()
 if(individual)for(const name of types)bind('assign'+name,()=>apply(name,true))
 if(individual)bind('inheritType',()=>apply(null,true))
}
