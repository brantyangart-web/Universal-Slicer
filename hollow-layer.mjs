import {markedPixels} from './chamber-marks.mjs'
import {distances} from './distance-field.mjs'
import {Slicer} from './slice.mjs'
import {keepChamber} from './chamber-policy.mjs'

// ABGR packed words on Windows. A filled cavity is material, highlighted
// separately so a change in the threshold stays visible against the wall.
const WALL=0xff38c0fc,VOID=0xff822e50,EDGE=0xffffbdde,FILLED=0xff8651ff,TRIM=0xffdec0ff,SUPPORT=0xffecd999

// Each face range is one connected 3D void. Share the slicer scratch buffers
// across all of them and reuse the labels while the cutoff is being dragged.
export function chamberSections(plan,layout){
 // Label trimmed pieces after whole chambers. They are always material,
 // even if the parent chamber is restored or the volume cutoff changes.
 const ranges=plan.parts.concat(plan.trims||[])
 const slicer=new Slicer(plan.raw,layout),labels=new Uint32Array(layout.w*layout.h)
 let last=-1
 return i=>{
  if(i===last)return labels
  const faces=slicer.bins[i>>4]||[]
  labels.fill(0)
  let pos=0
  for(let id=0;id<ranges.length&&pos<faces.length;id++){
   const start=pos,end=ranges[id].end
   while(pos<faces.length&&faces[pos]<end)pos++
   if(pos>start)slicer.paint(i,labels,id+1,faces.slice(start,pos))
  }
  last=i
  return labels
 }
}

export function measuredLayer({mask,warnings},grid,labels,parts,settings,selected=-1,layer=null,pose=null){
 const {w,pitch}=grid,buf=new Uint32Array(mask.length)
 const keep=parts.map((c,i)=>keepChamber(c.volume,i,settings))
 const highlighted=markedPixels(settings.cuts,pose,grid,layer)
 let cavity=0,solid=0,filled=0,marked=0
 for(let k=0;k<mask.length;k++){
  if(mask[k]===2){buf[k]=SUPPORT;continue}
  if(mask[k]!==1)continue
  const id=labels[k]
  if(!id){buf[k]=WALL;solid++;continue}
  const edge=labels[k-1]!==id||labels[k+1]!==id||labels[k-w]!==id||labels[k+w]!==id
  const open=id<=parts.length&&keep[id-1]
  if(open&&highlighted?.(id-1,k)){buf[k]=0xff1a09ff;marked++;solid++;continue}
  if(open)cavity++
  else{solid++;filled++}
  buf[k]=edge?(selected===id-1?0xff70f6b9:open?EDGE:TRIM):open?VOID:FILLED
 }
 return {pixels:new Uint8Array(buf.buffer),roles:mask,warnings,measured:true,marked:marked*pitch*pitch,cavity:cavity*pitch*pitch,solid:solid*pitch*pitch,filled:filled*pitch*pitch}
}

// The instant estimate is available while the volume measurement runs.
export function hollowLayer(section,grid,i,{wall,bottom,top}){
 const {w,h,pitch,layer}=grid,{mask,warnings}=section(i)
 const z=(i+.5)*layer,threshold=wall/pitch+.5
 const field=new Float32Array(w*h),buf=new Uint32Array(w*h)
 for(let k=0;k<mask.length;k++)if(mask[k]===1)field[k]=1e10
 const cap=z-bottom<wall||top-z<wall
 if(!cap)distances(field,[w,h,1])
 let cavity=0,solid=0
 const square=threshold*threshold
 for(let k=0;k<mask.length;k++){
  if(mask[k]===2){buf[k]=SUPPORT;continue}
  if(mask[k]!==1)continue
  if(!cap&&field[k]>=square){
   const edge=field[k-1]<square||field[k+1]<square||field[k-w]<square||field[k+w]<square
   buf[k]=edge?EDGE:VOID
   cavity++
  }else{buf[k]=WALL;solid++}
 }
 return {pixels:new Uint8Array(buf.buffer),roles:mask.slice(),warnings,cavity:cavity*pitch*pitch,solid:solid*pitch*pitch,cap}
}

