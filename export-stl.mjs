import {stl,stlChunks,supports} from './geometry.mjs'
import {configFor} from './models.mjs'

// All files share the print frame. Source-frame export is a separate action.
// Isolate each support graph before generating meshes, including its own raft.
export function stlFiles(j,raw,{separate=false,split=false}={}){
 const files=[],groups=[]
 function add(model,extra,name,number){
  const pair=!!(split&&extra.length)
  if(pair)files.push(stl(model),stl(extra))
  else files.push(stlChunks([model,extra]))
  if(separate)groups.push({name:name.replace(/\.(stl|obj)$/i,'')+'_'+j.mode,pair,number})
 }
 if(separate){
  for(const [id,part] of j.parts.entries()){
   const model=raw.subarray(part.offset,part.offset+part.length)
   const config=configFor(j,id)
   const extra=supports({...config,parts:undefined,posts:j.posts.filter(p=>p.owner===id)})
   add(model,extra,part.name,(part.sourceIndex??id)+1)
  }
 }else add(raw,supports(j),j.name)
 return {files,...separate?{groups}:{}}
}
