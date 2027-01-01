import {vec,arr,ray,relation,postShapes} from './geometry.mjs'
import {possibleRib} from './fdm-connectors.mjs'
import {clearRows} from './fdm-clearance.mjs'
import {proposedStick} from './stick.mjs'

const fan=[0,14,25,34,42,51,56].flatMap((angle,i)=>{
 const n=i?i*4+4:1,r=angle*Math.PI/180
 return Array.from({length:n},(_,k)=>{
  const a=(k+.5*(i%2))*2*Math.PI/n
  return [Math.cos(a)*Math.sin(r),Math.sin(a)*Math.sin(r),-Math.cos(r)]
 })
})

// Build this once per pass. Each anchor follows its host segment during edits.
function anchors(forest,layer){
 const out=[]
 for(const [part,seg] of (forest?.parts||[]).entries()){
  if(['raft','tie','web'].includes(seg.kind))continue
  const {rows}=seg
  for(let row=0;row<rows.length-1;row++){
   const a=rows[row],b=rows[row+1],n=Math.ceil((b[2]-a[2])/Math.max(.24,2*layer))
   for(let k=0;k<n;k++){
    const t=k/n
    out.push({root:a.slice(0,3).map((v,i)=>v+t*(b[i]-v)),ref:{kind:'Tree',part,row,t}})
   }
  }
 }
 return out
}
export function rescue(j,g,markers,progress=()=>{}){
 if(j.mode!=='FDM'||j.treeOptions?.plateOnly)return {placed:0,exceptions:0,tabs:0,risks:0}
 const links=relation(j)
 const allowTrim=j.treeOptions?.relief!==false
 const axes=allowTrim?(j.treeOptions?.detail!==false?[1,2,3,4,5,6,7,8]:[1,2,3,4,5,6]):[1,2,3,4]
 const s=j.settings.FDM,initial=j.posts.length
 const maxSlope=Math.tan((j.treeOptions?.tilt??35)*Math.PI/180)
 const gap=Math.max(0,s.gap)*s.layer,min=Math.max(s.layer,.079)
 const hosts=anchors(j.forest?.stale?null:j.forest,s.layer)
 let exceptions=0,tabs=0,risks=0
 function attempt(tip){
  const d2=Math.min(s.layer,.08)**2
  if(!tip||j.posts.some(p=>(tip[2]-p.tip[2])**2+(tip[1]-p.tip[1])**2+(tip[0]-p.tip[0])**2<d2))return false
  const paths=[]
  for(const {root,ref} of hosts){
   const h=tip[2]-gap-root[2]
   if(h<min||h>Math.min(8,s.joinDistance))continue
   const d=Math.hypot(tip[0]-root[0],tip[1]-root[1])
   if(d>h*maxSlope)continue
   paths.push({root,ref,score:h+.6*d})
  }
  for(const dir of fan){
   const slope=Math.hypot(dir[0],dir[1])/-dir[2]
   if(slope>maxSlope+.00001)continue
   const start=arr(vec(tip).addScaledVector(vec(dir),.002))
   const hit=ray(g,start,dir,9)
   if(!hit||hit.point.z<.01||tip[2]-hit.point.z<min+gap)continue
   const incidence=-hit.face.normal.dot(vec(dir))
   if(incidence<.03)continue
   paths.push({root:arr(hit.point),score:2+hit.distance*(1+slope*.35)+.6*(1-incidence)})
  }
  paths.sort((a,b)=>a.score-b.score)
  for(const axis of axes){
   for(const path of paths){
    const {root,ref}=path
    path.possible??=possibleRib(g,root,tip,!!ref,s,allowTrim,maxSlope)
    if(!path.possible||axis>6&&tip[2]-root[2]>3)continue
    const width=s.nozzle*(tip[2]-root[2]>3?1.5:1)
    const {post,error,warning}=proposedStick(j,g,[root,tip],width,ref?[ref]:[],false,axis,links)
    if(!post||error||warning||post.owner!==j.active)continue
    post.manual=false
    const rows=postShapes(j,post,links)[0].rows
    post.graze=!clearRows(g,s.gap<0?rows.slice(0,-1):rows)
    if(post.graze&&!allowTrim)continue
    if(post.graze)risks++
    if(ref)tabs++
    j.posts.push(post);j.next++;if(post.relief)exceptions++
    return true
   }
  }
 }
 for(const [i,contact] of markers.contacts.entries()){
  if(i%10===0)progress(i/markers.contacts.length)
  if(attempt(contact))continue
  if(j.treeOptions?.detail!==false&&markers.items?.[i]){
   const [x,y,z]=markers.items[i]
   const reach=.45*Math.min(j.review?.pitch||.085,.085)
   let ok=false
   for(const [u,v] of [[-1,0],[1,0],[0,1],[0,-1],[-1,-1],[1,-1],[1,1],[-1,1]]){
    const hit=ray(g,[x+u*reach,y+v*reach,z-s.layer+.000001],[0,0,1],s.layer)
    if(hit&&attempt(arr(hit.point))){ok=true;break}
   }
   if(ok)continue
  }
  // Other samples are on the same connected region in the same slice.
  for(const [x,y,z] of markers.sites?.[i]||[]){
   const hit=ray(g,[x,y,z-s.layer+1e-6],[0,0,1],s.layer)
   if(hit&&attempt(arr(hit.point)))break
  }
 }
 return {placed:j.posts.length-initial,exceptions,tabs,risks}
}
