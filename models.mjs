// The active model uses the original top-level properties for compatibility
// with single-model projects. Each inactive part stores its own configuration.
export const defaultSupportLift=4
// A bed describes a whole process plate, even when only one part is active.
export function printerFor(j,mode){
 const current={printer:j.printer,customVolume:j.customVolume}
 if(j.mode===mode)return current
 return j.beds?.[mode]||{printer:'',customVolume:undefined}
}
export function changeBed(j,mode){
 if(!j.mode||mode===j.mode)return
 const target=printerFor(j,mode)
 j.beds={...j.beds,[j.mode]:printerFor(j,j.mode)}
 Object.assign(j,target)
}
export function configuration(j){
 const {settings,forest,treeOptions,raft,autoRaft=true,raftShapes,trees,plateOnly=false,bracing=true,flat,mode,islandFilter,layerMoves,keepHeight,supportLift=defaultSupportLift}=j
 return {settings,forest,treeOptions,raft,autoRaft,raftShapes,trees,plateOnly,bracing,flat,mode,islandFilter,layerMoves,keepHeight,supportLift}
}
export function configFor(j,id){
 return j.parts?.[id]?.config||j
}
export function localJob(j,id){
 if(!j.parts||id===undefined||j.active===id)return j
 return {...j,...configFor(j,id),active:id,pose:j.parts[id].pose,name:j.parts[id].name}
}
export function enabled(j,id){
 if(!j.parts||j.parts.length===1)return true
 return id===j.active
}
export function targets(j){
 return [j.active]
}
export function setLayer(j,value){
 j.settings[j.mode].layer=value
}
export function activePosts(j){
 return j.parts?.length>1?j.posts.filter(p=>p.owner===j.active):j.posts
}
// The worker sees a single model in its existing world coordinates. Only
// directory indices change. The source pose must not be applied a second time.
export function workingJob(j){
 const part=j.parts[j.active]
 return {...configuration(j),...j.resinTypes?{resinTypes:j.resinTypes}:{},next:j.next,pose:part.pose,active:0,
  parts:[{pose:part.pose,shellInfo:part.shellInfo,solved:part.solved,offset:0,length:part.length}],
  posts:activePosts(j).map(p=>({...p,owner:0,...p.bridge?{anchorOwner:0}:{}}))}
}
export function ownPosts(j,posts){
 return posts.map(p=>({...p,owner:j.active,...p.bridge?{anchorOwner:j.active}:{}}))
}
