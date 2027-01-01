import * as T from 'three'
import {selectionParts} from './fdm-mesh.mjs'

export const areaTool=t=>t==='box'||t==='lasso'

// Test each support independently. A depth buffer would discard all
// but the nearest surface, even when both supports cross the selection.
const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
function crosses(a,b,c,d){
 return Math.max(a.x,b.x)>=Math.min(c.x,d.x)&&Math.min(a.x,b.x)<=Math.max(c.x,d.x)&&
  Math.max(a.y,b.y)>=Math.min(c.y,d.y)&&Math.min(a.y,b.y)<=Math.max(c.y,d.y)&&
  turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0
}
function overlaps(a,b,c,polygon){
 // The entire selection may be inside a large triangle.
 const p=polygon[0],u=turn(a,b,p),v=turn(b,c,p),w=turn(c,a,p)
 if(turn(a,b,c)!==0&&((u>=0&&v>=0&&w>=0)||(u<=0&&v<=0&&w<=0)))return true
 let inside=false
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const l=polygon[j],r=polygon[i]
  if(crosses(l,r,a,b)||crosses(l,r,b,c)||crosses(l,r,c,a))return true
  if((l.y>a.y)!==(r.y>a.y)&&a.x<l.x+(r.x-l.x)*(a.y-l.y)/(r.y-l.y))inside=!inside
 }
 return inside
}
export function pickRegion(camera,points,rect,{group,clip,woods,job}){
 if(!group.visible||points.length<3)return []
 const polygon=points.map(([x,y])=>new T.Vector2(x*2/rect.width-1,1-y*2/rect.height))
 const {min,max}=new T.Box2().setFromPoints(polygon)
 if(min.x===max.x||min.y===max.y)return []
 camera.updateMatrixWorld()
 const view=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 const hits=new Set(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const clipped=Array.from({length:4},()=>new T.Vector3())
 function touches(vertices,world){
  for(let i=0;i<vertices.length;i+=9){
   a.fromArray(vertices,i).applyMatrix4(world)
   b.fromArray(vertices,i+3).applyMatrix4(world)
   c.fromArray(vertices,i+6).applyMatrix4(world)
   const da=clip.distanceToPoint(a),db=clip.distanceToPoint(b),dc=clip.distanceToPoint(c)
   if(Math.max(da,db,dc)<0)continue
   if(Math.min(da,db,dc)<0){
    let count=0
    const tri=[a,b,c],dist=[da,db,dc]
    for(let k=0;k<3;k++){
     const n=(k+1)%3
     if(dist[k]>=0)clipped[count++].copy(tri[k])
     if((dist[k]<0)!==(dist[n]<0))clipped[count++].lerpVectors(tri[k],tri[n],dist[k]/(dist[k]-dist[n]))
    }
    for(let k=0;k<count;k++)clipped[k].applyMatrix4(view)
    for(let k=2;k<count;k++)if(overlaps(clipped[0],clipped[k-1],clipped[k],polygon))return true
    continue
   }
   a.applyMatrix4(view);b.applyMatrix4(view);c.applyMatrix4(view)
   if(Math.min(a.x,b.x,c.x)>max.x||Math.max(a.x,b.x,c.x)<min.x||
      Math.min(a.y,b.y,c.y)>max.y||Math.max(a.y,b.y,c.y)<min.y)continue
   if(overlaps(a,b,c,polygon))return true
  }
  return false
 }
 const tree=woods.get(job.active)
 if(tree?.visible){
  tree.updateWorldMatrix(true,false)
  for(const {vertices,ids} of selectionParts(job.forest)){
   if(ids.every(id=>hits.has(id)))continue
   if(touches(vertices,tree.matrixWorld))for(const id of ids)hits.add(id)
  }
 }
 for(const m of group.children)if(m.visible){
  m.updateWorldMatrix(true,false)
  if(touches(m.geometry.attributes.position.array,m.matrixWorld))hits.add(m.userData.id)
 }
 return [...hits]
}

export function areaSelect(renderer,camera,orbit,state,commit,pickClick){
 const canvas=renderer.domElement,host=canvas.parentElement
 const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const path=document.createElementNS(overlay.namespaceURI,'polygon')
 overlay.classList.add('supportMarquee');overlay.setAttribute('aria-hidden','true')
 overlay.append(path);host.append(overlay)
 let drag=null
 const stop=e=>{e.stopImmediatePropagation();e.preventDefault()}
 function cancel(){
  if(!drag)return
  const {id,enabled}=drag
  drag=null;orbit.enabled=enabled
  path.removeAttribute('points')
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
 }
 function sample(e){
  const {points,rect,kind}=drag
  const x=e.clientX-rect.left,y=e.clientY-rect.top,[u,v]=points[0]
  if(!drag.moved&&Math.hypot(x-u,y-v)<4)return
  drag.moved=true
  if(kind==='box')drag.points=[[u,v],[x,v],[x,y],[u,y]]
  else{
   const end=points.at(-1)
   if(Math.hypot(end[0]-x,end[1]-y)<1.3)return
   if(points.length>=2048)drag.points=points.filter((_,i)=>!(i%2))
   drag.points.push([x,y])
  }
 }
 function start(e,kind){
  stop(e)
  const rect=canvas.getBoundingClientRect()
  const op=e.ctrlKey?'subtract':e.shiftKey?'add':'replace'
  drag={rect,kind,id:e.pointerId,op,enabled:orbit.enabled,points:[[e.clientX-rect.left,e.clientY-rect.top]]}
  overlay.dataset.op=op
  orbit.enabled=false
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag?.id)return
  stop(e)
  for(const p of e.getCoalescedEvents?.()||[])sample(p)
  sample(e)
  if(drag.moved)path.setAttribute('points',drag.points.join(' '))
 },true)
 canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==drag?.id)return
  stop(e);sample(e)
  const {points,rect,moved,op}=drag
  cancel()
  if(!moved){
   // Only an actual drag projects through the part and other supports.
   const id=pickClick(e)
   return commit(id?[id]:[],op)
  }
  if(points.length>=3)commit(pickRegion(camera,points,rect,state()),op)
 },true)
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(e.pointerId===drag?.id)cancel()
 },true)
 canvas.addEventListener('wheel',e=>{if(drag)stop(e)},{capture:true,passive:false})
 window.addEventListener('blur',cancel)
 window.addEventListener('resize',cancel)
 window.addEventListener('keydown',e=>{
  if(drag&&e.key==='Escape'){stop(e);cancel()}
 },true)
 return {start,cancel,active:()=>!!drag}
}

