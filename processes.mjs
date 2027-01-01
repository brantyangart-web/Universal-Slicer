import {printerFor,changeBed,activePosts,configFor,configuration} from './models.mjs'
import {source,activate} from './plate.mjs'
import {applyDetailDefaults} from './fdm-mesh.mjs'
import {join} from './geometry.mjs'

export function clearActiveSupports(j,mode,owner){
 if(j.mode!==mode||j.active!==owner||!j.parts[owner])return false
 // The alternate layout lives in part.other. Never traverse it during deletion.
 j.posts=j.posts.filter(p=>p.owner!==owner)
 j.forest=undefined
 j.raft=null
 j.review=undefined
 return true
}

// The working layout stays in the standard plate directory. The other
// process owns its pose, supports and annotations, and shares only source
// vertices and the model's two independent numeric setting records.
export function switchProcess(j,mode){
 if(j.mode===mode)return
 const part=j.parts[j.active],saved=part.other
 if(saved&&saved.config.mode!==mode)throw Error('Invalid process profile.')
 const {settings,...config}=configuration(j)
 if(part.alternateRaw){
  const original=source(j,part),next=part.alternateRaw
  j.raw=join([j.raw.subarray(0,part.offset),next,j.raw.subarray(part.offset+part.length)])
  const delta=next.length-part.length
  for(let i=j.active+1;i<j.parts.length;i++)j.parts[i].offset+=delta
  part.length=next.length;part.alternateRaw=original.slice()
  const info=part.shellInfo
  part.shellInfo=part.alternateShell;part.alternateShell=info
 }
 part.other={pose:j.pose,config,posts:activePosts(j),scan:j.review,solved:part.solved}
 const first={mode,autoRaft:true,raft:null,trees:true,flat:true,supportLift:4}
 changeBed(j,mode)
 Object.assign(j,configuration({...(saved?.config||first),settings}))
 part.pose=j.pose=saved?.pose||j.pose.slice()
 part.solved=saved?.solved
 j.review=saved?.scan
 j.posts=j.posts.filter(p=>p.owner!==j.active).concat(saved?.posts||[])
}
// Older projects may have a mix of active processes. Only switch the
// parts that need it and restore the user's active model afterwards.
export function switchPlateProcess(j,mode){
 if(!['Resin','FDM'].includes(mode))throw Error('Invalid project process.')
 const active=j.active
 for(const i of j.parts.keys()){
  if(configFor(j,i).mode===mode)continue
  activate(j,i)
  const fresh=!j.parts[i].other
  switchProcess(j,mode)
  if(fresh&&mode==='FDM')applyDetailDefaults(j)
 }
 if(j.parts.length)activate(j,active)
}
export function layoutFor(j,i,mode){
 const part=j.parts[i],current=configFor(j,i)
 if(current.mode===mode)return {pose:part.pose,config:configuration(current),posts:j.posts.filter(p=>p.owner===i)}
 const other=part.other
 if(other?.config.mode===mode)return {...other,config:{...other.config,settings:current.settings}}
}
export function countLayouts(j,mode,selection){
 return j.parts.filter((p,i)=>(!selection||selection.has(i))&&(configFor(j,i).mode===mode||p.other?.config.mode===mode)).length
}
// Project a homogeneous process plate for export. No activation, auto fit,
// rerouting, history edits or side effects on the working scene.
export function exportPlate(j,mode,selection){
 const parts=[],posts=[],sources=[],ids=[]
 let offset=0,alternate=false
 for(const [i,p] of j.parts.entries()){
  if(selection&&!selection.has(i))continue
  const layout=layoutFor(j,i,mode)
  if(!layout)continue
  const owner=parts.length
  const other=p.alternateRaw&&configFor(j,i).mode!==mode
  if(other)alternate=true
  const raw=other?p.alternateRaw:source(j,p)
  sources.push(raw);ids.push(i)
  parts.push({sourceIndex:i,name:p.name,shellInfo:other?p.alternateShell:p.shellInfo,pose:layout.pose,length:raw.length,offset,config:layout.config})
  offset+=raw.length
  for(const post of layout.posts)posts.push({...post,owner,...post.bridge?{anchorOwner:owner}:{}})
 }
 if(!parts.length)throw Error('No models have this profile.')
 const active=Math.max(0,ids.indexOf(j.active)),part=parts[active]
 const config=part.config;delete part.config
 return {...config,parts,posts,active,pose:part.pose,name:part.name,next:j.next,
  raw:!alternate&&parts.length===j.parts.length?j.raw:join(sources),...printerFor(j,mode)}
}

