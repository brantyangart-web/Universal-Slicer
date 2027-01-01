// Nominal resin sizes, mm. Store applied dimensions on the post so editing
// the library never changes an already placed support.
export const strength=Object.freeze({
 Light:Object.freeze({shaft:.80,bridge:.30,contact:.20,shoulder:.80,bridgeTip:.15}),
 Medium:Object.freeze({shaft:.95,bridge:.45,contact:.30,shoulder:1,bridgeTip:.15}),
 Heavy:Object.freeze({shaft:1.25,bridge:.60,contact:.40,shoulder:1.2,bridgeTip:.15})
})
export const grades=Object.keys(strength)
export const connectorMinimum=.10
export const ranges={shaft:[.1,15],contact:[.04,5],shoulder:[.1,15],bridge:[connectorMinimum,15],bridgeTip:[.04,5]}
export function validateTypes(types){
 for(const grade of grades){
  const t=types?.[grade]
  for(const [key,[min,max]] of Object.entries(ranges)){
   const value=t?.[key]
   if(!Number.isFinite(value)||value<min||value>max)throw Error('Invalid resin support size.')
  }
  if(t.contact>Math.min(t.shaft,t.shoulder)||t.bridgeTip>t.bridge)throw Error('Contact exceeds support width.')
 }
 return types
}
export function shaftMinimum(s,bridge,mode){
 return mode==='Resin'&&bridge?Math.max(connectorMinimum,s.minBridge??.25):s.minStem
}
export function gradeOf(p,d,types=strength){
 if(!p||p.stick)return null
 if((!p.manual||p.fixedShaft)&&Object.hasOwn(strength,p.grade))return p.grade
 const key=p.bridge?'bridge':'shaft'
 let best='Light',gap=Infinity
 for(const name of grades){
  const delta=Math.abs(types[name][key]-d.trunk)
  if(delta<=gap+1e-8){best=name;gap=delta}
 }
 return best
}
export function setStrength(j,p,grade,match=false){
 if(j.mode!=='Resin'||p.stick||!Object.hasOwn(strength,grade)||typeof match!=='boolean')throw Error('Choose Light, Medium or Heavy for a resin trunk.')
 const {shaft,bridge,contact,shoulder,bridgeTip}=(j.resinTypes||strength)[grade]
 Object.assign(p,{ResinDiameter:p.bridge?bridge:Math.max(shaft,j.settings.Resin.minStem),grade,fixedShaft:true,manual:true})
 if(!match)return
 if(p.bridge)p.bridgeTip=bridgeTip
 else if(!p.tipLink){p.contact=contact/p.size;p.taperBase=shoulder}
}
// All custom fields are absolute dimensions, including scaled manual posts.
export function resizeResin(j,p,key,value){
 if(j.mode!=='Resin'||!Number.isFinite(value))throw Error('Invalid resin edit.')
 if(key==='shaft'){
  const min=p.bridge?connectorMinimum:j.settings.Resin.minStem
  p.ResinDiameter=Math.min(20,Math.max(min,value))
  if(p.bridge&&p.ResinDiameter<(p.bridgeTip??(p.stick ? .15 : .15*p.size)))p.bridgeTip=p.ResinDiameter
  if(!p.stick){p.fixedShaft=true;delete p.grade}
 }else if(key==='contact'){
  if(value<.04||value>5||!(p.size>0))throw Error('Invalid contact diameter.')
  if(p.bridge){
   p.bridgeTip=value
   if(p.stick&&value>(p.ResinDiameter||.3))p.ResinDiameter=value
  }
  else p.contact=value/p.size
 }else if(key==='depth'&&value>=0&&value<=1)p.contactDepth=value
 else throw Error('Invalid support dimension.')
 p.manual=true
}

// Resolve the preset BEFORE clearance testing, including when a candidate
// changes between a branch and a model-to-model bridge. Auto keeps routing
// and its existing variable widths. Sticks share the two-ended preset values.
export function applyPreset(j,p,grade){
 if(j.mode!=='Resin'||!grades.includes(grade))return p
 if(p.bridge){
  delete p.contact;delete p.taperBase
  if(p.stick){
   const t=(j.resinTypes||strength)[grade]
   return Object.assign(p,{grade,ResinDiameter:t.bridge,bridgeTip:t.bridgeTip})
  }
 }else delete p.bridgeTip
 setStrength(j,p,grade,true)
 return p
}
