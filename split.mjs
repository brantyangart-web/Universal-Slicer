import {components,pickFaces,processMesh} from './mesh-process.mjs'
import {boundedCut} from './bounded-cut.mjs'
import {openCut} from './plane-cut.mjs'

function loose(raw,o,progress){
 const {ordered}=components(raw,progress,false)
 const groups=[],alternate=o.alternateRaw
 // A thickened surface retains face correspondence. Later operations
 // may change topology, in which case pairing by triangle number is unsafe.
 if(alternate){
  const fail=()=>{throw Error('The two surfaces have different connected pieces. Use a plane cut instead.')}
  if(raw.length!==alternate.length)fail()
  const {root,parts}=components(alternate,()=>{},false)
  if(parts.size!==ordered.length)fail()
  for(const c of ordered){
   const id=root(c.ids[0])
   if(!c.ids.every(k=>root(k)===id)||parts.get(id).ids.length!==c.ids.length)fail()
  }
 }
 const inner=o.shellInfo?.innerFaces||0
 for(const c of ordered){
  const isInside=inner&&c.ids.every(k=>k>=raw.length/9-inner)
  const host=isInside&&groups.find(g=>g.min.every((x,i)=>x<=c.min[i]&&g.max[i]>=c.max[i]))
  if(isInside&&!host)throw Error('Cannot pair the cavity with its exterior. Use a plane cut.')
  if(host||groups.length&&c.span<o.minimum){
   const g=host||groups[0]
   for(const k of c.ids)g.ids.push(k)
  }else groups.push(c)
 }
 if(groups.length<2)throw Error('No separate pieces found. Reduce the minimum size or use a plane cut.')
 const piece=(a,ids,shell)=>{
  const start=a.length/9-(shell?.innerFaces||0)
  let innerFaces=0
  for(const i of ids)if(i>=start)innerFaces++
  return {raw:pickFaces(a,ids),shellInfo:shell?{...shell,innerFaces}:undefined}
 }
 return groups.map(({ids})=>{
  ids.sort((a,b)=>a-b)
  const item=piece(raw,ids,o.shellInfo)
  if(alternate){
   const alt=piece(alternate,ids,o.alternateShell)
   item.alternateRaw=alt.raw;item.alternateShell=alt.shellInfo
  }
  return item
 })
}
export async function splitMesh(raw,o,progress=()=>{},wasm){
 if(o.loose)return loose(raw,o,progress)
 if(!Number.isFinite(o.offset)||!Array.isArray(o.normal)||o.normal.length!==3||!o.normal.every(Number.isFinite)||Math.abs(Math.hypot(...o.normal)-1)>1e-5)throw Error('Invalid cutting plane.')
 const cut=(a,shell)=>o.seal?processMesh(a,'splitPlane',{...shell,normal:o.normal,offset:o.offset,...o.center?{center:o.center,u:o.u,v:o.v,width:o.width,height:o.height}:{}},progress,wasm)
  :(o.center&&boundedCut(a,{...shell,...o}))||openCut(a,o)
 const pieces=await cut(raw,o.shellInfo)
 if(o.alternateRaw){
  progress(.55)
  const alt=await cut(o.alternateRaw,o.alternateShell)
  pieces.forEach((p,i)=>{p.alternateRaw=alt[i].raw;p.alternateShell=alt[i].shellInfo;p.localSeal||=alt[i].localSeal})
 }
 return pieces
}
