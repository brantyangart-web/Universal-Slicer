import {buildVolume} from './printers.mjs'
import {currentType,presets,validateTypes,validateContact} from './fdm-types.mjs'
import {checkGap} from './fdm-gap.mjs'
import {switchProcess} from './processes.mjs'
import {applyDetailDefaults,defaultTrunk} from './fdm-mesh.mjs'

// Only machine defaults are shared between jobs. A project always supplies
// its own layouts, including intentionally empty printer selections.
export function readDefaults(data){
 const out={mode:data?.mode==='FDM'?'FDM':'Resin',beds:{},profiles:{}}
 for(const mode of ['Resin','FDM']){
  const item=data?.[mode]
  if(!item||typeof item.printer!=='string')continue
  try{
   const {printer,customVolume}=item
   buildVolume(item)
   out.beds[mode]={printer}
   if(customVolume!==undefined){
    buildVolume({printer:'custom',customVolume})
    out.beds[mode].customVolume=customVolume
   }
   const {layer,nozzle,gap}=item
   if(!Number.isFinite(layer)||layer<.01||layer>1)continue
   if(mode==='FDM'){
    if(!Number.isFinite(nozzle)||nozzle<.1||nozzle>2)continue
    checkGap(gap)
    out.profiles.FDM={layer,nozzle,gap}
    if(item.contactType){
     validateTypes(item);validateContact(item)
     Object.assign(out.profiles.FDM,{contactType:item.contactType,contactPresets:item.contactPresets,tip:item.tip})
    }
   }else out.profiles.Resin={layer}
  }catch{ /* Ignore an invalid preset without affecting the other process. */ }
 }
 return out
}
export function printerChoice(job,includeSettings){
 const {mode,printer='',customVolume}=job
 const {layer,nozzle,gap}=job.settings[mode]
 return {mode,printer,customVolume,...includeSettings?{layer,...mode==='FDM'?{nozzle,gap,tip:job.settings.FDM.tip,contactType:currentType(job.settings.FDM),contactPresets:presets(job.settings.FDM)}:{}}:{}}
}
export function withDefaults(job,defaults,mode=defaults.mode){
 const {beds,profiles}=structuredClone(defaults)
 job.beds=beds
 Object.assign(job,beds[job.mode])
 if(mode!==job.mode){
  if(job.parts)switchProcess(job,mode)
  else job.mode=mode
 }
 Object.assign(job,{printer:'',customVolume:undefined},beds[mode])
 if(profiles.Resin)Object.assign(job.settings.Resin,profiles.Resin)
 if(profiles.FDM){
  const {nozzle}=profiles.FDM
  Object.assign(job.settings.FDM,{tip:1.5*nozzle,stem:defaultTrunk(nozzle)},profiles.FDM)
 }else if(mode==='FDM'&&defaults.beds.FDM)applyDetailDefaults(job)
 return job
}
