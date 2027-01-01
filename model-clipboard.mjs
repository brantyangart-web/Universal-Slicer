import {Box3,Matrix4} from 'three'
import {join,newJob} from './geometry.mjs'
import {activate,source,moveModel} from './plate.mjs'
import {configuration,configFor} from './models.mjs'
import {switchProcess} from './processes.mjs'

// Copy only selected sources. Leave transient world-space scans behind.
export function copyModels(j,ids){
 return ids.map(i=>{
  const p=j.parts[i],config=configuration(configFor(j,i))
  const part={...p,offset:0,scan:undefined,config:undefined}
  if(p.other)part.other={...p.other,scan:undefined}
  const item=structuredClone({...config,parts:[part],active:0,pose:p.pose,name:p.name,
   posts:j.posts.filter(q=>q.owner===i)})
  item.raw=source(j,p).slice()
  for(const post of [...item.posts,...(item.parts[0].other?.posts||[])]){
   post.owner=0
   if(post.bridge)post.anchorOwner=0
  }
  return item
 })
}
function extent(raw,pose){
 return new Box3().setFromArray(raw).applyMatrix4(new Matrix4().fromArray(pose))
}
function renumber(posts,owner,j){
 const ids=new Map(posts.map(p=>[p.id,j.next++]))
 for(const p of posts){
  p.owner=owner;p.id=ids.get(p.id)
  if(p.bridge)p.anchorOwner=owner
  if(p.parent)p.parent=ids.get(p.parent)
  for(const ref of [p.rootLink,p.tipLink])if(ref?.id!==undefined)ref.id=ids.get(ref.id)
  for(const tie of p.ties||[])tie[0]=ids.get(tie[0])
 }
}
export function pasteModels(j,clipboard){
 const items=structuredClone(clipboard),ids=[],buffers=[j.raw]
 if(!items.length)return ids
 if(!j.parts.length){
  const {mode,beds,printer,customVolume}=j
  Object.assign(j,newJob(items[0].name,items[0].raw),{mode,beds,printer,customVolume,perModel:true})
 }
 let left=Infinity,right=-Infinity
 for(const item of items){
  switchProcess(item,j.mode)
  left=Math.min(left,extent(item.raw,item.pose).min.x)
 }
 for(const part of j.parts)right=Math.max(right,extent(source(j,part),part.pose).max.x)
 const dx=j.parts.length?right+10-left:0
 let offset=buffers[0].length
 for(const item of items){
  const part=item.parts[0],owner=j.parts.length
  // Reuse normal motion for roots, fitted contacts, rafts and connectors.
  const shift=()=>{const pose=item.pose.slice();pose[12]+=dx;moveModel(item,pose)}
  shift()
  if(part.other){
   switchProcess(item,part.other.config.mode)
   shift()
   switchProcess(item,j.mode)
   renumber(part.other.posts,owner,j)
  }
  renumber(item.posts,owner,j)
  part.config=configuration(item)
  part.offset=offset;offset+=part.length
  buffers.push(item.raw)
  j.posts.push(...item.posts);j.parts.push(part);ids.push(owner)
 }
 j.raw=join(buffers)
 activate(j,ids.at(-1))
 return ids
}
