import {checkGap} from './fdm-gap.mjs'
import {seatHeight} from './fdm-clearance.mjs'

export const types=['Light','Medium','Heavy']
export const currentType=s=>s.contactType??'Medium'
export function validateContact(value){
 if(!value||!Number.isFinite(value.tip)||value.tip<.04||value.tip>5)throw Error('Invalid FDM tip size.')
 checkGap(value.gap)
}
export function validateTypes(s){
 if(!types.includes(currentType(s)))throw Error('Unknown FDM support type.')
 if(s.contactPresets)for(const [k,v] of Object.entries(s.contactPresets)){
  if(!types.includes(k))throw Error('Unknown FDM support type.')
  validateContact(v)
 }
}
export function presets(s){
 const byNozzle=k=>Math.min(5,Math.max(.04,+(s.nozzle*k).toFixed(4)))
 return {Light:{tip:byNozzle(.75),gap:1},Medium:{tip:byNozzle(1.5),gap:1},Heavy:{tip:byNozzle(2),gap:0},
  [currentType(s)]:{tip:s.tip,gap:s.gap},...s.contactPresets}
}
export function editType(s,name,key,value){
 if(!types.includes(name)||!['tip','gap'].includes(key))throw Error('Invalid type setting.')
 const library=presets(s)
 const next={...library[name],[key]:value}
 validateContact(next)
 s.contactPresets={...library,[name]:next}
}
export function appliedType(s){
 const name=currentType(s),v=presets(s)[name]
 return v.tip===s.tip&&v.gap===s.gap?name:null
}
export function chooseType(s,name){
 if(!types.includes(name))throw Error('Unknown FDM support type.')
 const contactPresets=presets(s)
 return {...s,contactPresets,contactType:name,...contactPresets[name]}
}

// Refit the contact caps on existing lofts. Keep every trunk and unrelated
// tip in place. Explicit overrides are pinned for future route searches.
export function fitTypes(forest,g,settings,overrides=new Map(),updateDefault=false){
 if(!forest)return forest
 if(forest.stale)throw Error('Rebuild trees before changing tip types.')
 const signature=JSON.parse(forest.signature)
 const tips=[]
 const parts=forest.parts.map(part=>{
  if(part.kind!=='tip'&&part.kind!=='stick')return part
  const id=tips.length,t=forest.tips[id],end=part.rows.at(-1)
  if(!t||Math.abs(end[2]-t.top)>.00001)throw Error('Rebuild trees before changing tip types.')
  if(!overrides.has(id)&&(!updateDefault||t.override)){tips.push(t);return part}
  const override=overrides.get(id),{tip,gap}=override||settings
  validateContact({tip,gap})
  const row=end.slice()
  row[3]=tip
  if(tip<settings.nozzle){row[4]=0;row[5]=0}
  else if(settings.fin&&!row[4]&&!row[5]&&end[3]<settings.nozzle){row[4]=settings.nozzle*1.25;row[5]=0}
  // Always start below the contact, including when replacing an embedded pad.
  row[2]=Math.min(t.top,t.p[2])-Math.max(.35,tip)
  const seat=seatHeight(g,row,t.p[2],forest.yaw)
  const top=seat-gap*settings.layer
  const rows=part.rows.slice(0,-1)
  while(rows.length>1&&rows.at(-1)[2]>=top-.00001&&
    Math.hypot(rows.at(-1)[0]-row[0],rows.at(-1)[1]-row[1])<.00001)rows.pop()
  if(rows.at(-1)[2]>=top-.00001)throw Error('Too little height for this tip. Try a smaller gap or rebuild trees.')
  row[2]=top
  rows.push(row)
  tips.push({...t,override,pin:override?true:t.pin,seat,top,contact:gap<=0})
  return {...part,rows}
 })
 if(tips.length!==forest.tips.length)throw Error('Rebuild trees before changing tip types.')
 if(updateDefault)Object.assign(signature,{tip:settings.tip,gap:settings.gap,fin:settings.fin})
 return {...forest,parts,tips,signature:JSON.stringify(signature)}
}
