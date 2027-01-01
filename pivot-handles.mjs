import * as T from 'three'
import {TransformControls} from 'three/addons/controls/TransformControls.js'

// The preview stays in plate coordinates. Only this empty frame is transformed.
export function pivotHandles($,canvas,{cam,scene,orbit,draw},pick,commit){
 const target=new T.Group(),gizmo=new TransformControls(cam,canvas),helper=gizmo.getHelper()
 // Share the left button with mesh picking. A click can pick even when the
 // center handle is in front of the face. Only a drag transforms the frame.
 gizmo.disconnect()
 canvas.style.touchAction='none'
 scene.add(target,helper)
 // Keep the positive directions visible inside the rotation rings, even
 // when the pivot lies inside the mesh. Match their size to the viewport.
 const directions=new T.AxesHelper(1)
 Object.assign(directions.material,{transparent:true,depthTest:false,depthWrite:false})
 directions.renderOrder=30
 target.add(directions)
 gizmo.setSpace('local');gizmo.setSize(1.34)
 const readout=$('pivotReadout')
 let drag=null
 function tool(mode){
  directions.visible=mode==='rotate'&&!!gizmo.object
  gizmo.setMode(mode)
  gizmo.axis=null
  for(const id of ['translate','rotate']){
   const b=$('pivot_'+id)
   b.classList.toggle('on',id===mode);b.setAttribute('aria-pressed',String(id===mode))
  }
  readout.textContent=''
  draw()
 }
 for(const id of ['translate','rotate'])$('pivot_'+id).onclick=()=>tool(id)
 tool('translate')
 function sync(frame,visible){
  frame.decompose(target.position,target.quaternion,target.scale)
  target.scale.setScalar(1)
  directions.visible=visible&&gizmo.mode==='rotate'
  directions.scale.setScalar((cam.top-cam.bottom)*.095/cam.zoom)
  if(visible&&!gizmo.object)gizmo.attach(target)
  if(!visible&&gizmo.object)gizmo.detach()
  readout.textContent=''
 }
 function pointer(x,y,button){
  const b=canvas.getBoundingClientRect()
  return {x:(x-b.left)/b.width*2-1,y:1-(y-b.top)/b.height*2,button}
 }
 function hover(e){
  if(!gizmo.object)return
  helper.updateMatrixWorld(true)
  const old=gizmo.axis
  gizmo.pointerHover(pointer(e.clientX,e.clientY,0))
  if(old!==gizmo.axis)draw()
  canvas.style.cursor=gizmo.axis?'grab':'crosshair'
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return
  e.stopImmediatePropagation()
  hover(e)
  const x=e.clientX,y=e.clientY
  target.updateMatrix()
  drag={id:e.pointerId,x,y,px:x,py:y,vx:x,vy:y,start:target.matrix.clone(),moved:false,handle:gizmo.object&&gizmo.axis}
  canvas.setPointerCapture(e.pointerId)
  orbit.enabled=false
  if(drag.handle){
   helper.updateMatrixWorld(true)
   gizmo.pointerDown(pointer(x,y,0))
   canvas.style.cursor='grabbing'
  }
 },true)
 canvas.addEventListener('pointermove',e=>{
  if(!drag){if(!e.buttons)hover(e);return}
  if(e.pointerId!==drag.id)return
  const d=drag
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<3)return
  d.moved=true
  if(!d.handle)return
  // Accumulate relative motion so pressing Shift mid-drag never jumps.
  const speed=e.shiftKey ? .1 : 1
  d.vx+=(e.clientX-d.px)*speed;d.vy+=(e.clientY-d.py)*speed
  d.px=e.clientX;d.py=e.clientY
  gizmo.pointerMove(pointer(d.vx,d.vy,-1))
  const axis=d.handle==='E'||d.handle==='XYZE'?'':d.handle+'  '
  if(gizmo.mode==='rotate'){
   readout.textContent=axis+T.MathUtils.radToDeg(gizmo.rotationAngle).toFixed(2)+'?'
  }else{
   const delta=target.position.clone().applyMatrix4(d.start.clone().invert())
   const values=delta.toArray().filter((_,i)=>d.handle.includes('XYZ'[i]))
   readout.textContent=axis+values.map(n=>n.toFixed(3)).join(' / ')+' mm'
  }
  draw()
 })
 function end(e,cancel=false){
  if(!drag||drag.id!==e.pointerId)return
  const d=drag;drag=null
  if(d.handle)gizmo.pointerUp(null)
  orbit.enabled=true
  canvas.style.cursor='crosshair'
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)
  if(cancel)sync(d.start,!!gizmo.object)
  else if(!d.moved)pick(d.x,d.y)
  else if(d.handle){
   target.updateMatrix()
   const measurement=readout.textContent
   commit(target.matrix.clone())
   readout.textContent=measurement
  }
  draw()
 }
 canvas.addEventListener('pointerup',e=>{if(e.button===0)end(e)},true)
 for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>end(e,true))
 canvas.addEventListener('pointerleave',()=>{if(!drag){gizmo.axis=null;draw()}})
 return {sync,dispose(){gizmo.detach();gizmo.dispose();directions.dispose();scene.remove(target,helper)}}
}
