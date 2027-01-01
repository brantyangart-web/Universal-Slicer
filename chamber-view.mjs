import * as T from 'three'
import {chamberInk} from './chamber-ink.mjs'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {meshGeometry,vec} from './geometry.mjs'
import {Slicer,grid} from './slice.mjs'
import {chamberSections,measuredLayer} from './hollow-layer.mjs'
import {chamberLasso} from './lasso-view.mjs'
import {keepChamber} from './chamber-policy.mjs'

// The exterior, cavity solids and cut plane here are private preview objects.
// Nothing in the preview scene is part of the job or the export.
export function chamberView(host,raw,plan,layer,settings,pick,trim,pose){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true}),canvas=renderer.domElement
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
 renderer.localClippingEnabled=true
 host.append(canvas)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.001,100000)
 camera.up.set(0,0,1)
 const orbit=new OrbitControls(camera,canvas)
 orbit.mouseButtons.MIDDLE=T.MOUSE.ROTATE
 const sun=new T.DirectionalLight(0xffffff,2.25)
 sun.position.set(3,-4,6)
 scene.add(sun,new T.HemisphereLight(0xfffaff,0xd7ceff,1.8))
 const outer=meshGeometry(raw)
 outer.computeVertexNormals()
 const box=outer.boundingBox,center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 const clip=new T.Plane(new T.Vector3(0,0,-1),box.max.z)
 const shell=new T.Mesh(outer,new T.MeshStandardMaterial({color:0xbab4c9,roughness:.4,side:T.DoubleSide,clippingPlanes:[clip]}))
 const ghost=new T.Mesh(outer,new T.MeshBasicMaterial({color:0xdbcbff,transparent:true,opacity:.085,depthWrite:false}))
 scene.add(shell,ghost)
 const materials=[0x9457ea,0xff5186,0xad78ff,0xff76a3].map((color,i)=>{
  const m=new T.MeshStandardMaterial({color,roughness:.38,emissive:color,emissiveIntensity:i<2?.09:.22})
  if(i>=2)m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight=mix(outgoingLight,vec3(.57,1.,.2),smoothstep(.55,.85,1.-abs(normal.z)));\n#include <opaque_fragment>')
  }
  return m
 })
 const coral=new T.MeshStandardMaterial({color:0xff5186,emissive:0xb30943,emissiveIntensity:.35,roughness:.45,transparent:true,opacity:.78,depthWrite:false})
 let shapes=[],trims=[]
 function replace(next){
  for(const m of [...shapes,...trims]){m.removeFromParent();m.geometry.dispose()}
  plan=next
  let offset=0
  function mesh(c,id,material){
   const g=meshGeometry(plan.raw.subarray(offset,c.end))
   offset=c.end;g.computeVertexNormals()
   const m=new T.Mesh(g,material);m.userData.index=id;scene.add(m)
   return m
  }
  shapes=plan.parts.map((c,i)=>mesh(c,i,materials[0]))
  trims=(plan.trims||[]).map(c=>mesh(c,c.id,coral))
  if(projection)projection.labels=chamberSections(plan,projection.layout)
 }
 const frame=new T.Box3Helper(new T.Box3(),0xc5f779)
 frame.material.depthTest=false;frame.renderOrder=5;frame.visible=false
 scene.add(frame)
 let cut=false,showFilled=true,selected=-1,projection,depth=0,cap,index=0,aspect=1,disposed=false
 replace(plan)
 const ink=chamberInk(shapes,pose)
 const lasso=chamberLasso(host,canvas,camera,orbit,box,stroke=>trim({...stroke,id:selected,ceiling:cut?depth:null}))
 function makeProjection(){
  const layout=grid([raw],layer,.055)
  const exterior=new Slicer(raw,layout),labels=chamberSections(plan,layout)
  const {w,h,pitch,x0,y0}=layout,mask=new Uint8Array(w*h)
  const texture=new T.DataTexture(new Uint8Array(w*h*4),w,h)
  texture.colorSpace=T.SRGBColorSpace
  cap=new T.Mesh(new T.PlaneGeometry(w*pitch,h*pitch),
   new T.MeshBasicMaterial({map:texture,alphaTest:.5,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
  cap.position.set(x0+w*pitch*.5,y0+h*pitch*.5,0)
  scene.add(cap)
  return {layout,labels,texture,mask,exterior}
 }
 const dots=plan.parts.map((p,i)=>{
  const b=document.createElement('button')
  b.className='cavityDot';b.title='#'+(i+1)+' · '+Number(p.volume.toPrecision(3))+' mm³'
  b.onclick=()=>pick(i);host.append(b)
  return b
 })
 const pt=new T.Vector3()
 let paintFrame=0,scrubFrame=0,initialized=false
 function draw(){
  if(!disposed&&!paintFrame)paintFrame=requestAnimationFrame(render)
 }
 function render(){
  paintFrame=0
  if(disposed)return
  renderer.render(scene,camera)
  const w=host.clientWidth,h=host.clientHeight
  for(const [i,b] of dots.entries()){
   const c=plan.parts[i]
   b.title='#'+(i+1)+' · '+Number(c.volume.toPrecision(3))+' mm³'
   b.hidden=!shapes[i].visible||Math.max(...c.size)*camera.zoom*h*.5>13
   if(!b.hidden){
    pt.fromArray(c.center).project(camera)
    b.style.left=(pt.x+1)*w*.5+'px';b.style.top=(1-pt.y)*h*.5+'px'
    b.classList.toggle('filled',!keepChamber(c.volume,i,settings))
    b.classList.toggle('selected',i===selected)
   }
  }
 }
 orbit.addEventListener('change',draw)
 function resize(){
  const w=host.clientWidth,h=host.clientHeight
  if(!w||!h||disposed)return
  aspect=w/h;lasso.resize(w,h)
  renderer.setSize(w,h,false)
  camera.left=-aspect;camera.right=aspect;camera.updateProjectionMatrix();draw()
 }
 resize()
 const observer=new ResizeObserver(resize);observer.observe(host)
 function aim(point,d,fit=false){
  const dir=vec(cut?[.18,-.46,1]:[.36,-1,.29]).normalize()
  const right=camera.up.clone().cross(dir).normalize(),up=dir.clone().cross(right)
  const span=v=>Math.abs(v.x)*d.x+Math.abs(v.y)*d.y+Math.abs(v.z)*d.z
  camera.zoom=1.65/Math.max(.45,span(right)/aspect,span(up))
  if(fit){
   const a=cut?raw:plan.raw
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
   for(let k=0;k<a.length;k+=3){
    if(cut&&a[k+2]>depth)continue
    const x=a[k]*right.x+a[k+1]*right.y+a[k+2]*right.z
    const y=a[k]*up.x+a[k+1]*up.y+a[k+2]*up.z
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   }
   if(x0<=x1){
    point=point.clone().addScaledVector(right,(x0+x1)/2-point.dot(right)).addScaledVector(up,(y0+y1)/2-point.dot(up))
    camera.zoom=1.78/Math.max(.5,(x1-x0)/aspect,y1-y0)
   }
  }
  orbit.target.copy(point)
  camera.position.copy(point).addScaledVector(dir,Math.max(100,4*size.length()))
  camera.updateProjectionMatrix();orbit.update();draw()
 }
 function fit(){aim(center,size,true)}
 function focus(i){
  const p=plan.parts[i]
  if(p){const target=vec(p.center);if(cut)target.z=depth;aim(target,vec(p.size).multiplyScalar(1.35))}
 }
 function update(next,filled){
  selected=next;showFilled=filled
  shell.visible=cut;ghost.visible=!cut
  for(const [i,m] of shapes.entries()){
   const keep=keepChamber(plan.parts[i].volume,i,settings)
   m.material=materials[(i===selected?2:0)+(keep?0:1)]
   m.visible=!cut&&(keep||showFilled)
  }
  for(const m of trims)m.visible=!cut&&showFilled
  frame.visible=!cut&&selected>=0&&shapes[selected].visible
  if(frame.visible)frame.box.copy(shapes[selected].geometry.boundingBox).expandByScalar(.07)
  ink.update((settings.cuts||[]).filter(c=>keepChamber(plan.parts[c.id].volume,c.id,settings)))
  if(cap)cap.visible=cut
  if(cut){
   projection??=makeProjection()
   const {layout,labels,texture,mask,exterior}=projection
   index=Math.min(layout.n-1,Math.max(0,index))
   depth=(index+.5)*layer;clip.constant=depth;cap.position.z=depth
   if(projection.index!==index){
    mask.fill(0)
    projection.warnings=exterior.paint(index,mask,1)
    projection.index=index
   }
   const pixels=measuredLayer(projection,layout,labels(index),plan.parts,settings,selected,index,pose).pixels
   texture.image.data=pixels;texture.needsUpdate=true
  }
  draw()
 }
 function mode(section,i){
  cancelAnimationFrame(scrubFrame);scrubFrame=0
  cut=section;index=i
  // The caller updates the selection and cross-section immediately after mode.
  if(!initialized){initialized=true;depth=(index+.5)*layer;fit()}
 }
 function slice(i){
  cancelAnimationFrame(scrubFrame);scrubFrame=0
  index=i;update(selected,showFilled)
 }
 function scrub(i){
  index=i
  if(!scrubFrame)scrubFrame=requestAnimationFrame(()=>slice(index))
 }
 const ray=new T.Raycaster()
 let down
 canvas.addEventListener('pointerdown',e=>{down=e.button===0?[e.clientX,e.clientY]:null})
 canvas.addEventListener('pointerup',e=>{
  if(!down||e.button||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
  down=null
  const b=canvas.getBoundingClientRect()
  // Picking can precede the first scheduled render, e.g. right after opening
  // the dialog, changing focus or scrubbing to a new cross-section.
  if(scrubFrame)slice(index)
  camera.updateMatrixWorld()
  if(cut)cap.updateMatrixWorld()
  ray.setFromCamera({x:2*(e.clientX-b.x)/b.width-1,y:1-2*(e.clientY-b.y)/b.height},camera)
  if(cut){
   const hit=ray.intersectObject(cap)[0]
   if(hit){
    const {layout:{w,h},labels}=projection
    const id=labels(index)[Math.floor(hit.uv.x*w)+w*Math.floor(hit.uv.y*h)]
    pick(id>shapes.length?plan.trims[id-1-shapes.length].id:id-1)
   }
  }else{
   const hit=ray.intersectObjects([...shapes,...trims].filter(m=>m.visible),false)[0]
   pick(hit?.object.userData.index??-1)
  }
 })
 return {mode,fit,focus,update,slice,scrub,box,lasso:lasso.enable,dispose(){
  cancelAnimationFrame(paintFrame);cancelAnimationFrame(scrubFrame)
  ink.dispose();lasso.dispose();coral.dispose()
  disposed=true;observer.disconnect();orbit.dispose()
  for(const dot of dots)dot.remove()
  for(const m of [...shapes,...trims])m.geometry.dispose()
  for(const m of materials)m.dispose()
  outer.dispose();shell.material.dispose();ghost.material.dispose();frame.dispose()
  if(cap){cap.geometry.dispose();cap.material.map.dispose();cap.material.dispose()}
  renderer.dispose();renderer.forceContextLoss();canvas.remove()
 }}
}

