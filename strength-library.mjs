import {strength,grades,ranges,validateTypes} from './strength.mjs'
import {tr} from './check-panel.mjs'

export const labels=()=>({Light:tr('Light','轻型'),Medium:tr('Medium','中型'),Heavy:tr('Heavy','重型')})
export const typeTitle=()=>tr('Support types','支撑类型')
const storageKey='uslice.resinTypes.1'
export function readLibrary(){
 try{
  const {types,match}=JSON.parse(localStorage.getItem(storageKey))
  return {types:validateTypes(types),match:match===true}
 }catch{return null}
}
export async function editLibrary(ask,types,match,toast){
 const promise=ask(typeTitle(),tr('Resin defaults for all models, in mm. Existing supports stay as placed. Select supports and choose a type to resize them.',
 '所有模型共用的树脂支撑默认值，单位 mm。现有支撑保持不变。选中支撑再选类型即可调整。'),tr('Save defaults','保存默认值'))
 const box=document.getElementById('dialogContent'),confirm=document.getElementById('confirm')
 const fields={
  shaft:tr('Trunk Ø','支柱直径'),contact:tr('Contact Ø','接触直径'),shoulder:tr('Taper base Ø','锥底直径'),
  bridge:tr('Bridge Ø','桥接直径'),bridgeTip:tr('Bridge tip Ø','桥接接触直径')
 }
 const form=document.createElement('div')
 form.id='typeEditor'
 form.innerHTML='<div class="typeGrid"><span>mm</span>'+grades.map(g=>'<strong class="grade'+g+'">'+labels()[g]+'</strong>').join('')+
  Object.entries(fields).map(([k,title])=>'<span>'+title+'</span>'+grades.map(g=>{
   const [min,max]=ranges[k]
   return '<label class="setting"><span class="field"><input type="number" data-grade="'+g+'" data-key="'+k+'" aria-label="'+labels()[g]+' '+title+'" min="'+min+'" max="'+max+'" step="0.01" value="'+types[g][k]+'"></span></label>'
  }).join('')).join('')+'</div>'+
  '<p class="hint" id="typeStatus" role="status"></p>'+
  '<label class="setting">'+tr('Match contacts when assigning a type','指定类型时同步触点')+'<input id="typeMatch" type="checkbox" '+(match?'checked':'')+'></label>'+
  '<button id="factoryTypes" class="wide">'+tr('Restore factory sizes','恢复出厂尺寸')+'</button>'
 box.append(form)
 const inputs=[...form.querySelectorAll('input[type=number]')],status=form.querySelector('#typeStatus')
 const values=structuredClone(strength)
 function check(){
  for(const el of inputs){
   const n=el.valueAsNumber
   values[el.dataset.grade][el.dataset.key]=n
   el.setAttribute('aria-invalid',String(!Number.isFinite(n)||n<+el.min||n>+el.max))
  }
  try{validateTypes(values);confirm.disabled=false}
  catch{confirm.disabled=true}
  const bad=inputs.find(el=>el.getAttribute('aria-invalid')==='true')
  status.classList.toggle('warn',confirm.disabled)
  status.textContent=bad?bad.getAttribute('aria-label')+' · '+bad.min+'–'+bad.max+' mm':
   confirm.disabled?tr('Contacts must fit the trunk and taper, or the bridge.','接触直径不能大于对应的支柱、锥底或桥接直径。'):
   tr('Smart resin uses Light contacts for detail and stronger contacts on broad bases. Clearance, shaft minimums and load can adjust these targets. The taper base is limited to the trunk width.',
    '智能树脂支撑在细节处使用轻型触点，在宽底座加强触点。间距、最小直径和载荷可能调整目标值。锥底不超过支柱直径。')
 }
 for(const input of inputs)input.oninput=input.onchange=check
 form.querySelector('#factoryTypes').onclick=()=>{
  for(const el of inputs)el.value=strength[el.dataset.grade][el.dataset.key]
  check()
 }
 check()
 try{
  if(!await promise||confirm.disabled)return
  const result={types:values,match:form.querySelector('#typeMatch').checked}
  try{localStorage.setItem(storageKey,JSON.stringify(result))}
  catch{toast(tr('Defaults saved for this session only.','默认值仅在本次使用期间有效。'))}
  return result
 }finally{confirm.disabled=false;form.remove()}
}
