import {currentType,fitTypes} from './fdm-types.mjs'
import {defaultTrunk,treeSettings,treeDefaults,applyDetailDefaults,withContactGap,needsRebuild} from './fdm-mesh.mjs'
import {gapFromPadding} from './fdm-gap.mjs'
import {activate,source,supportLiftDelta,raiseModel} from './plate.mjs'
import {switchProcess} from './processes.mjs'
import {setForest,syncLinks} from './anchors.mjs'
import {index,world,relation,syncAutoRaft} from './geometry.mjs'
import {reinforce} from './bracing.mjs'
import {filterSettings} from './specks.mjs'

const tree={treeTilt:'tilt',treeLimit:'limit',treeSide:'side'}
const paint={brushDiameter:'diameter',brushSpacing:'spacing',brushRimSpacing:'rimSpacing',brushAngle:'angle'}
const trace={traceArea:'area',tracespacing:'spacing',tracerimSpacing:'rimSpacing'}
const speck={speckArea:'pixels',speckPitch:'microns'}
export function transferable(j,id){
 return Object.hasOwn(j.settings[j.mode],id)||[tree,paint,trace,speck].some(map=>Object.hasOwn(map,id))||
  id==='supportLift'||id==='typeTip'||id==='tipPadding'
}

// Direct entry and pasting use the same nozzle limits and fitted tree contacts.
export function updateProfileNumber(job,key,value,geometry){
 const s=job.settings[job.mode],fdm=job.mode==='FDM'
 if(key==='tipPadding'){key='gap';value=gapFromPadding(value,s.layer)}
 if(key==='gap')value=Math.round(value)
 if(key==='tip'&&fdm)value=Math.max(.04,value)
 if(s[key]===value)return false
 if(fdm&&job.forest&&key==='tip'&&!job.forest.stale){
  const settings=treeSettings({...job,settings:{...job.settings,FDM:{...s,tip:value}}})
  setForest(job,fitTypes(job.forest,geometry(),settings,new Map(),true))
 }
 if(fdm&&job.forest&&(key==='gap'||key==='layer'&&(s.gap!==0||job.forest.tips.some(t=>t.override)))){
  const f=withContactGap(job.forest,geometry(),key==='gap'?value:s.gap,key==='layer'?value:s.layer)
  if(f!==job.forest)setForest(job,f)
  else if(key==='gap'&&!f.stale){
   const settings=treeSettings({...job,settings:{...job.settings,FDM:{...s,gap:value}}})
   setForest(job,fitTypes(f,geometry(),settings,new Map(),true))
  }
 }
 // Preserve separately edited presets. Live adjustments follow the
 // current type only while its value still matches the applied value.
 const entry=fdm&&s.contactPresets?.[currentType(s)]
 if(entry&&(key==='tip'||key==='gap')&&entry[key]===s[key])entry[key]=value
 s[key]=value
 if(key==='nozzle'){
  const type=currentType(s)
  s.tip=+(value*(type==='Light'?.75:type==='Heavy'?2:job.treeOptions?.detail===false?1:1.5)).toFixed(4)
  if(s.contactPresets)for(const name of Object.keys(s.contactPresets)){
   s.contactPresets[name]={...s.contactPresets[name],tip:+(value*({Light:.75,Medium:1.5,Heavy:2})[name]).toFixed(4)}
  }
  s.stem=defaultTrunk(value)
 }
 return true
}

function applyNumber(job,{id,value},geometry){
 const part=job.parts[job.active]
 if(!transferable(job,id)||!Number.isFinite(value))throw Error('Invalid support setting.')
 if(paint[id]){
  if(part.brushSettings?.[job.mode]?.[paint[id]]===value)return false
  const options=part.brushSettings??={}
  options[job.mode]={...options[job.mode],[paint[id]]:value}
 }else if(trace[id]){
  if(part.traceSettings?.[job.mode]?.[trace[id]]===value)return false
  const options=part.traceSettings??={}
  options[job.mode]={...options[job.mode],[trace[id]]:value}
 }else if(tree[id]){
  const next=id==='treeLimit'?Math.round(value):value
  if((job.treeOptions?.[tree[id]]??treeDefaults[tree[id]])===next)return false
  job.treeOptions={...treeDefaults,...job.treeOptions,[tree[id]]:next}
 }else if(speck[id]){
  if(filterSettings(job)[speck[id]]===value)return false
  job.islandFilter={...filterSettings(job),[speck[id]]:value}
  job.review=undefined
 }else if(id==='supportLift'){
  if(job.supportLift===value)return false
  job.supportLift=value
  raiseModel(job,supportLiftDelta(job,geometry().boundingBox.min.z,true))
 }else return updateProfileNumber(job,id,value,geometry)
 return true
}

// Work on an undo snapshot. Never leave a partially updated plate on failure.
// A temporary process switch also handles the saved layout's own posts and pose.
export function transferNumber(job,ids,setting,cachedMesh){
 const active=job.active
 let changed=0,rebuild=0,created=0
 for(const i of ids){
  activate(job,i)
  const prior=job.mode,fresh=prior!==setting.mode&&!job.parts[i].other
  if(prior!==setting.mode)switchProcess(job,setting.mode)
  if(fresh){
   created++
   if(job.mode==='FDM')applyDetailDefaults(job)
  }
  let mesh,pose
  const geometry=()=>{
   if(pose!==job.pose){
    pose=job.pose
    mesh=cachedMesh?.(i,pose)??index(world(source(job,job.parts[i]),pose))
   }
   return mesh
  }
  if(applyNumber(job,setting,geometry)||fresh){
   changed++
   if(!paint[setting.id]&&!trace[setting.id]&&!speck[setting.id]&&job.posts.some(p=>p.owner===i)){
    const links=relation(job)
    syncAutoRaft(job,geometry(),links)
    syncLinks(job,links)
    reinforce(job,geometry(),links)
   }
   if(needsRebuild(job))rebuild++
  }
  if(prior!==setting.mode)switchProcess(job,prior)
 }
 activate(job,active)
 return {changed,rebuild,created}
}
