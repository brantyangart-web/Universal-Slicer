import {Matrix4} from 'three'

// Orthographic projection turns a screen loop into a prism in plate space.
// Preserve the view at the time of drawing for later undo and replay.
export function chamberLasso(host,canvas,camera,orbit,box,finish){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const path=document.createElementNS(svg.namespaceURI,'polygon')
 svg.classList.add('chamberLasso')
 svg.append(path);host.append(svg)
 let enabled=false,stroke,raf=0,projection
 // Match the orthographic viewport's fixed vertical span on window resize.
 function resize(w,h){
  if(!projection)return
  const width=projection.height*w/h
  svg.setAttribute('viewBox',[(projection.width-width)/2,0,width,projection.height].join(' '))
 }
 // Coalesced pen events never cause layout or geometry work. Flush once per frame.
 function paint(){
  raf=0
  path.setAttribute('points',stroke.points.join(' '))
 }
 function cancel(){
  if(!stroke)return
  const pointer=stroke?.id
  cancelAnimationFrame(raf);raf=0
  stroke=null;projection=null;path.removeAttribute('points');orbit.enabled=true
  if(pointer!=null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer)
 }
 function enable(on){
  cancel();enabled=on
  host.classList.toggle('drawingLasso',on)
 }
 function point(e,force=false){
  const {rect,points}=stroke
  const x=e.clientX-rect.left,y=e.clientY-rect.top,p=points.at(-1)
  if(p&&Math.hypot(p[0]-x,p[1]-y)<(force?.5:1.8))return
  if(points.length>=1024)stroke.points=points.filter((_,i)=>!(i%2))
  stroke.points.push([x,y])
  if(!raf)raf=requestAnimationFrame(paint)
 }
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation()}
 canvas.addEventListener('pointerdown',e=>{
  if(!enabled||e.button!==0||stroke)return
  stop(e);orbit.enabled=false
  projection=canvas.getBoundingClientRect();resize(projection.width,projection.height)
  stroke={id:e.pointerId,rect:projection,points:[]}
  canvas.setPointerCapture(e.pointerId)
  point(e)
 },true)
 canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==stroke?.id)return
  stop(e)
  for(const sample of e.getCoalescedEvents?.()||[])point(sample)
  point(e)
 },true)
 canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==stroke?.id)return
  stop(e);point(e,true)
  const {points,rect}=stroke
  if(points.length<3)return cancel()
  cancel()
  const polygon=points.map(([x,y])=>[
   (2*x/rect.width-1)*camera.right/camera.zoom,
   (1-2*y/rect.height)*camera.top/camera.zoom
  ])
  camera.updateMatrixWorld()
  const center=box.min.clone().lerp(box.max,.5).applyMatrix4(camera.matrixWorldInverse)
  const length=box.min.distanceTo(box.max)+2
  const frame=camera.matrixWorld.clone().multiply(new Matrix4().makeTranslation(0,0,center.z-length*.5))
  finish({polygon,frame:frame.toArray(),length})
 },true)
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(e.pointerId===stroke?.id)cancel()
 },true)
 return {enable,resize,dispose(){enable(false);svg.remove()}}
}
