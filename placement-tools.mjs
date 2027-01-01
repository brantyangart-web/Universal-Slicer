import {presets} from './fdm-types.mjs'
import {strength,grades} from './strength.mjs'
import {labels} from './strength-library.mjs'
import {tr} from './check-panel.mjs'

// These choices belong to the active part. Placed posts hold their dimensions,
// so picking a different preset never modifies a previous stroke or support.
export function placementName(tool,stick){
 if(stick)return stick.bridge?'bridge':'stick'
 if(tool==='tree')return 'add'
 if(tool==='autoBridge')return 'bridge'
 return ['add','plate','surface'].includes(tool)?tool:null
}
export function placementGrade(j,name){
 const part=j.parts[j.active]
 const value=(j.mode==='FDM'?part.fdmGrades:part.manualGrades)?.[name]
 return grades.includes(value)?value:'Auto'
}
export function chooseGrade(j,name,value){
 if(!name||!['Auto',...grades].includes(value))return
 const part=j.parts[j.active]
 const key=j.mode==='FDM'?'fdmGrades':'manualGrades'
 part[key]={...part[key],[name]:value}
}
export function placementContact(j,name){
 if(j.mode!=='FDM')return
 const grade=placementGrade(j,name)
 if(grade!=='Auto')return {name:grade,...presets(j.settings.FDM)[grade]}
}
export function dimensions(j,name,stick){
 const grade=placementGrade(j,name)
 const t=(j.resinTypes||strength)[grade]
 const s=j.settings.Resin
 const pair=name==='bridge'||name==='stick'
 const width=pair?stick?.diameter||t?.bridge||(name==='stick' ? .3 : 0):Math.max(s.minStem,t?.shaft??s.stem*s.scale)
 const tip=pair?Math.min(width||Infinity,stick?.tip||t?.bridgeTip||(name==='stick' ? .15 : .15*s.scale)):t?.contact??s.tip*s.scale
 return {width,tip,grade}
}

export function renderPlacement(el,{j,tool,stick,finish,preset,switchTool}){
 const name=placementName(tool,stick)
 el.hidden=!name
 if(!name){el.replaceChildren();return}
 const pair=name==='bridge'||name==='stick'
 const fdm=j.mode==='FDM'
 const solo=tool==='plate'
 const point=name==='add'||solo
 el.classList.toggle('withDraft',!!stick||name==='surface')

 const title=point?(solo?tr('Plate support','平台支撑'):tr('Add support','添加支撑')):
  tool==='autoBridge'?tr('Auto bridge','自动桥接'):tr('Support type','支撑类型')
 const label={Auto:tr('Auto','自动'),...labels()}
 const {width,tip,grade}=dimensions(j,name,stick)
 const chosen=placementContact(j,name)
 const s=j.settings.FDM
 const gap=chosen?.gap??s.gap
 const contact=chosen?.tip??(name==='stick'?s.nozzle:s.tip)
 const fdmInfo=fdm?'<p class="hint placementContact">'+tr('Tip','\u5c16\u7aef')+' \u00d8 '+Number(contact.toFixed(3))+' mm \u00b7 '+tr('Gap','\u95f4\u9699')+' '+gap+' '+tr(Math.abs(gap)===1?'layer':'layers','\u5c42')+'<br>'+s.nozzle+' mm '+tr('nozzle','\u55b7\u5634')+' \u00b7 '+(chosen?tr('Fixed preset','\u56fa\u5b9a\u9884\u8bbe'):tr('Model default','\u6a21\u578b\u9ed8\u8ba4'))+'</p>':''

 const choices=['Auto',...grades].map(g=>'<button type="button" class="bare grade'+g+
  (grade===g?' on':'')+'" aria-pressed="'+(grade===g)+'" data-placement-grade="'+g+'">'+
  (g==='Auto'?'':'<i></i>')+label[g]+'</button>').join('')
 const caption=grade==='Auto'?tr('Starting size','起始尺寸'):tr('Fixed preset','固定预设')
 const info=pair?tr('Uses two-ended sizes','使用双端尺寸'):tr('Trunk','支柱')+' Ø '+width.toFixed(2)+' · '+tr('Tip','接触端')+' Ø '+tip.toFixed(2)+' mm'
 const hint=solo||point&&j.plateOnly&&!fdm?tr('Click an underside for a separate foot on the plate.','点击下表面添加独立落地支撑。'):
  point?tr('Click a face to place. Keep clicking for more.','点击表面放置，可连续添加。'):
  tr('Click one face for a lower anchor, or pick both ends.','点击表面自动寻找下端，或手动选择两端。')
 const custom=stick&&(stick.diameter||stick.tip)
 el.innerHTML='<h3>'+title+'<span>'+(custom?tr('Custom size','自定义尺寸'):fdm?'FDM':tr('Resin','树脂'))+'</span></h3>'+
  (point?'<div class="newGradeLabel">'+tr('New support type','\u65b0\u652f\u6491\u7c7b\u578b')+'</div>':'')+
  '<div class="segment placementGrades" role="group" aria-label="'+tr('New support type','新支撑类型')+'">'+choices+'</div>'+
   (fdm?fdmInfo:stick?'':'<div class="placementSizes"><span>'+caption+'</span><span>'+info+'</span></div>')+
  (point||tool==='autoBridge'?'<p class="hint">'+hint+'</p><div class="pair"><button data-next-tool>'+
   (point?(solo?tr('Switch to Add','切换到添加'):tr('Plate only','仅平台')):tr('Pick both ends','选择两端'))+'</button><button class="primary" data-finish-tool>'+
   tr('Done','完成')+'</button></div>':'')
 for(const b of el.querySelectorAll('[data-placement-grade]'))b.onclick=()=>preset(name,b.dataset.placementGrade)
 const next=el.querySelector('[data-next-tool]')
 if(next)next.onclick=()=>switchTool(point?(solo?'add':'plate'):'bridge')
 const done=el.querySelector('[data-finish-tool]')
 if(done)done.onclick=finish
}
