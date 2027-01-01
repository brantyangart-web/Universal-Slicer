import {treeElbow,moveTreeElbow} from './tree-elbow.mjs'
import {drillView} from './drill-view.mjs'
import {forestMesh,tipSlices,selectionParts} from './fdm-mesh.mjs'
import {areaSelect,areaTool} from './area-select.mjs'
import {buildVolume,outsideVolume} from './printers.mjs'
import {supportPick,syncLinks,treePick} from './anchors.mjs'
import {midpoint,moveBridgeEnd,dragElbow} from './stick.mjs'
import {paintView} from './paintview.mjs'
import {resin,placementControl,jointHandle} from './placement.mjs'
import {placementDelta} from './plate.mjs'
import {placementPreview} from './placement-preview.mjs'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {audit,ray,vec,arr,join,startPoint,meshGeometry,postMesh,raftMesh,surfaceMesh,relation} from './geometry.mjs'
import {gradeOf} from './strength.mjs'
import {dims} from './geometry.mjs'
import {configFor,localJob} from './models.mjs'

export function viewport($,actions){
 const root=$('view'),r=new T.WebGLRenderer({alpha:true,antialias:true}),canvas=r.domElement
 root.appendChild(canvas)
 r.setPixelRatio(Math.min(devicePixelRatio,2));r.localClippingEnabled=true
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-30,30,30,-30,.01,50000)
 cam.up.set(0,0,1);cam.position.set(64,-140,50)
 const orbit=new OrbitControls(cam,canvas)
 orbit.mouseButtons.LEFT=null;orbit.mouseButtons.MIDDLE=T.MOUSE.ROTATE;orbit.mouseButtons.RIGHT=T.MOUSE.PAN
 orbit.zoomToCursor=false
 const clip=new T.Plane(vec([0,0,-1]),1e6)
 const paint=paintView(scene,clip,draw)
 let painting=null
 const mat=(color,roughness=.69)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide,clippingPlanes:[clip]})
 const body=resin(0xbdbec4),base=mat(0x615baa,.43),mint=mat(0xa5d957,.42),active=mat(0xf8bb2d),bad=mat(0xff8545)
 body.clippingPlanes=[clip]
 mint.emissive.setHex(0x30460d)
 const strength=new Map([['Light',mat(0x60e2ee,.42)],['Medium',mint],['Heavy',mat(0xc495ff,.42)]])
 const typedTree=mat(0xffffff,.42)
 typedTree.vertexColors=true
 function treeMaterial(geo,forest,settings){
  if(forest.stale)return bad
  const baseType=settings.contactType||'Medium'
  if(baseType==='Medium'&&!forest.tips.some(t=>t.override))return mint
  // Color only contact branches. Shared stems have no individual grade.
  const rgb=new Uint8Array(geo.attributes.position.array.length)
  const colors=new T.BufferAttribute(rgb,3,true)
  const paint=(from,end,color)=>{
   for(let n=from;n<end;n++)colors.setXYZ(n,color.r,color.g,color.b)
  }
  paint(0,colors.count,mint.color)
  tipSlices(forest).forEach((slice,i)=>{
   const type=forest.tips[i].override?.name||baseType
   const start=slice.byteOffset/12
   paint(start,start+slice.length/3,(strength.get(type)||mint).color)
  })
  geo.setAttribute('color',colors)
  return typedTree
 }
 const standard=mat(0x88aa79,.42)
 function postColor(k){
  const p=links.byId.get(k),c=configFor(j,p?.owner)
  if(c.mode!=='Resin'||c.settings.Resin.tones===0)return mint
  return p&&strength.get(gradeOf(p,dims(j,p,links),j.resinTypes))||standard
 }
 const inactiveSupport=mat(0x484454,.9),inactiveBase=mat(0x393348,.9)
 const group=new T.Group(),handles=new T.Group(),spots=new T.Group()
 const ball=new T.SphereGeometry(1,14,10),dot=c=>new T.MeshBasicMaterial({color:c,depthTest:false})
 const red=new T.MeshBasicMaterial({color:0xff163c,clippingPlanes:[clip]}),tipColor=new T.MeshBasicMaterial({color:0x41ffe2,clippingPlanes:[clip]})
 scene.add(group,handles,spots,new T.HemisphereLight(0xeceaff,0x8b81a1,1.15))
 for(const [x,y,z,c,n] of [[-3,-4,5,0xfff9f4,2.05],[1,3,2,0xdbcbff,2.35],[3,-1,0,0xffffff,.45]]){
  const l=new T.DirectionalLight(c,n);l.position.set(x,y,z);scene.add(l)
 }
 let grid,border,model,plate,j,links,selected=0,errors,layer,drag,queued,below=false
 const bases=new Map(),woods=new Map(),treeGroup=new T.Group()
 scene.add(treeGroup)
 const meshes=new Map(),control=placementControl(scene,cam,draw,actions),joint=jointHandle(clip)
 const lowerJoint=jointHandle(clip,true)
 scene.add(joint,lowerJoint);joint.visible=lowerJoint.visible=false
 const marquee=areaSelect(r,cam,orbit,()=>({group,clip,woods,job:j}),actions.batch.region,e=>{aim(e);return supportUnderPointer()})
 const tipHighlight=new T.MeshBasicMaterial({color:0xffbd32,side:T.DoubleSide,depthTest:true,depthWrite:false,transparent:true,opacity:.82,clippingPlanes:[clip]})
 tipHighlight.polygonOffset=true;tipHighlight.polygonOffsetFactor=-1;tipHighlight.polygonOffsetUnits=-2
 let treeHighlight
 let mode=null,target=null,targetLayer=0,cutHeight=0,cutZ=0,bottom=false,isolate=false
 const draft=new T.Group(),guides=[dot(0x63ffe5),dot(0xffcc59)]
 for(const mat of guides)mat.transparent=true
 const ghost=new T.MeshStandardMaterial({color:0xb6ee72,roughness:.55,transparent:true,opacity:.87,depthTest:false,depthWrite:false})
 let draftPoints=[]
 scene.add(draft)
 function stickPreview(points=[],post=null,problem=null){
  for(const child of draft.children)if(child.geometry!==ball)child.geometry.dispose()
  draft.clear();draftPoints=points
  if(post){
   const mesh=postMesh(j,post,links)
   if(mesh.length){
    ghost.color.setHex(problem?0xff673d:0xb6ee72)
    const geo=meshGeometry(mesh);geo.computeVertexNormals()
    const body=new T.Mesh(geo,ghost)
    body.renderOrder=9;draft.add(body)
   }
  }
  for(const [i,pt] of points.entries())if(pt){
   const m=new T.Mesh(ball,guides[i])
   m.renderOrder=10;m.position.copy(vec(pt));m.userData.end=true
   draft.add(m)
  }
  draw()
 }
 // Screen-space grips stay selectable even when embedded in another post.
 const stickGrips=[]
 function stickLabels(){
  stickGrips.length=0
  const p=handles.visible&&!actions.batch.multi()&&actions.tool()==='select'&&links?.byId.get(selected)
  const editing=p?.stick&&!draftPoints.some(Boolean)
  const points=editing?[p.root,p.tip]:draftPoints
  const width=root.clientWidth,height=root.clientHeight
  const ends=points.map(pt=>{
   if(!pt||editing&&clip.distanceToPoint(vec(pt))<-.001)return null
   const v=vec(pt).project(cam)
   return [(v.x+1)*width/2,(1-v.y)*height/2]
  })
  // Fan out short or end-on sticks. Keep the true snap point under the
  // grip before separation, and subtract the initial grip offset for the entire drag.
  let dx=0,dy=0
  if(editing&&ends[0]&&ends[1]){
   const x=ends[1][0]-ends[0][0],y=ends[1][1]-ends[0][1],d=Math.hypot(x,y)
   if(d<44){
    dx=d<1?22:x*(22/d-.5)
    dy=d<1?0:y*(22/d-.5)
   }
  }
  for(const [i,id] of ['stickA','stickB'].entries()){
   const label=$(id),end=ends[i]
   label.hidden=!end
   if(!end)continue
   const x=end[0]+(i?dx:-dx),y=end[1]+(i?dy:-dy)
   label.classList.toggle('stickGrip',!!editing)
   label.style.left=x+'px';label.style.top=y+'px'
   if(editing)stickGrips.push({id:p.id,key:i?'tip':'root',x,y,end})
  }
 }
 function stickGripAt(e){
  if(!stickGrips.length||!handles.visible||actions.batch.multi())return
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top
  return stickGrips.find(h=>h.id===selected&&Math.hypot(h.x-x,h.y-y)<=19)
 }
 function mark(pt,layerZ=pt?.[2]){
  target=pt?vec(pt):null
  targetLayer=layerZ
  positionTarget();draw()
 }
 function focusIsland(pt,span){
  below=bottom
  $('showModel').classList.add('on');$('showPosts').classList.add('on')
  orbit.target.copy(vec(pt))
  const distance=Math.max(250,model.geometry.boundingBox.getSize(new T.Vector3()).length()*2)
  cam.position.copy(orbit.target).addScaledVector(vec(bottom?[.38,-.94,-.96]:[.38,-.94,.96]).normalize(),distance)
  cam.zoom=60/Math.min(26,Math.max(8,span*1.65+4))
  cam.updateProjectionMatrix()
  orbit.update();visibility();mark(pt)
 }
 function cutAt(z,height){
  cutZ=z;cutHeight=height
  paint.cut(true)
  // Peel up to the previous sample, preserving the true underside between samples.
  clip.normal.set(0,0,bottom?1:-1)
  clip.constant=bottom?(actions.hollow()?0:height)-z:z
  if(layer)layer.visible=Math.abs(layer.position.z-z)<.00001
  positionTarget();draw()
 }
 function overhang(enabled,angle){
  body.userData.overhang.value=enabled?Math.sin(angle*Math.PI/180):2
  draw()
 }
 function placement(next){
  marquee.cancel();mode=next
  visibility()
 }
 function positionTarget(){
  const indicator=$('islandTarget')
  indicator.hidden=!target||!cutHeight||Math.abs(targetLayer-cutZ)>cutHeight*.55
  if(indicator.hidden)return
  cam.updateMatrixWorld()
  const ndc=target.clone().project(cam)
  indicator.style.left=(ndc.x+1)*50+'%'
  indicator.style.top=(1-ndc.y)*50+'%'
 }
 let moving=null,pendingMove=null
 function flushMove(){
  if(!pendingMove)return
  coords(pendingMove);pendingMove=null
  const delta=placementDelta(j,control.pose())
  moving??=actions.layoutSelection().map(id=>placementPreview(localJob(j,id),group,meshes,bases.get(id),woods.get(id),spots))
  for(const preview of moving)preview.draw(delta,mode)
 }
 function draw(){
  if(queued)return
  queued=requestAnimationFrame(()=>{
   queued=null
   flushMove()
   for(const h of handles.children)h.scale.setScalar(5*(cam.top-cam.bottom)/cam.zoom/root.clientHeight)
   joint.scale.setScalar((cam.top-cam.bottom)/cam.zoom/root.clientHeight)
   lowerJoint.scale.copy(joint.scale)
   joint.quaternion.copy(cam.quaternion);lowerJoint.quaternion.copy(cam.quaternion)
   for(const m of draft.children)if(m.userData.end)m.scale.setScalar(6*joint.scale.x)
   r.render(scene,cam)
   stickLabels()
   positionTarget()
   const ctx=$('axes').getContext('2d')
   ctx.clearRect(0,0,170,170);ctx.textAlign='center';ctx.font='bold 20px Segoe UI'
   for(const [i,color] of ['#ff8582','#95e28a','#7bb7ff'].entries()){
    const v=new T.Vector3().setComponent(i,1).applyQuaternion(cam.quaternion.clone().invert())
    ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=4
    ctx.beginPath();ctx.moveTo(85,85);ctx.lineTo(85+46*v.x,85-46*v.y);ctx.stroke()
    ctx.fillText('XYZ'[i],85+63*v.x,92-63*v.y)
   }
  })
 }
 orbit.addEventListener('change',draw)
 function resize(){
  const w=root.clientWidth,h=root.clientHeight,a=w/h
  cam.left=-30*a;cam.right=30*a;cam.updateProjectionMatrix()
  r.setSize(w,h);draw()
 }
 new ResizeObserver(resize).observe(root);resize()
 function frame(under=false){
  below=under
  const b=(mode?plate:model).geometry.boundingBox.clone()
  b.min.z=Math.min(b.min.z,0)
  for(const m of group.children)if(mode||links.byId.get(m.userData.id).owner===j.active)b.union(m.geometry.boundingBox)
  for(const [id,pad] of [...bases,...woods])if(mode||id===j.active)b.union(pad.geometry.boundingBox)
  const d=b.getSize(new T.Vector3())
  model.geometry.boundingBox.getCenter(orbit.target)
  if(mode&&j.parts.length>1)b.getCenter(orbit.target)
  else d.z+=2*Math.abs(orbit.target.z-b.getCenter(new T.Vector3()).z)
  cam.position.copy(orbit.target).addScaledVector(vec(under?[.15,-.44,-1]:[.53,-1,.32]).normalize(),Math.max(250,d.length()*2))
  cam.zoom=Math.min(44/(d.z+.27*Math.max(d.x,d.y)),cam.right*1.58/(d.x+.5*d.y))
  // With supports hidden, fit the actual underside in camera space. A tall
  // model's bounding height should not create empty space around its base.
  if(under&&!mode&&(!group.visible||isolate&&!selected)){
   const dir=cam.position.clone().sub(orbit.target).normalize()
   const right=cam.up.clone().cross(dir).normalize(),up=dir.clone().cross(right)
   const extent=model.geometry.boundingBox.getSize(new T.Vector3())
   const length=a=>Math.abs(a.x)*extent.x+Math.abs(a.y)*extent.y+Math.abs(a.z)*extent.z
   cam.zoom=.78*Math.min(cam.right*2/length(right),60/length(up))
  }
  cam.updateProjectionMatrix();orbit.update();draw()
 }
 $('frame').onclick=()=>frame(bottom&&!!cutHeight)
 function angle(under){
  below=under
  const distance=cam.position.distanceTo(orbit.target)
  cam.position.copy(orbit.target).addScaledVector(vec(below?[.15,-.44,-1]:[.38,-.94,.96]).normalize(),distance)
  orbit.update();draw()
 }
 $('under').onclick=()=>cutHeight?angle(!below):frame(!below)
 function peel(enabled,reorient=true){
  bottom=enabled
  if(cutHeight)cutAt(cutZ,cutHeight)
  if(reorient)angle(bottom)
  visibility()
 }
 let showingTrace=false
 function tracePreview(points=[],rim=0){
  showingTrace=points.length>0
  paint.update([],points,rim);displaySupports();draw()
 }
 function displaySupports(){
  const picked=mode&&!layer?new Set(actions.layoutSelection()):null
  for(const [id,m] of meshes){
   const owner=links.byId.get(id).owner
   m.visible=(!!picked||owner===j.active)&&(!isolate||id===selected||actions.batch.has(id))
   m.material=picked&&!picked.has(owner)?inactiveSupport:
    id===selected||actions.batch.has(id)?active:errors.has(id)?bad:postColor(id)
   m.renderOrder=m.material===active?4:0
  }
  for(const [id,pad] of [...bases,...woods]){
   const raft=bases.get(id)===pad
   pad.visible=group.visible&&!isolate&&(!showingTrace||!raft)&&(!!picked||id===j.active)
   pad.material=picked&&!picked.has(id)?(raft?inactiveBase:inactiveSupport):(raft?base:pad.userData.normalMaterial)
  }
  // Leave just one post accessible below the peel for joint adjustments.
  selectionMode()
 }
 function colorCut(){
  if(!layer)return
  const {pixels,roles}=layer.userData,texture=layer.material.map
  const hideSupports=isolate||!$('showPosts').classList.contains('on')
  const hideModel=!$('showModel').classList.contains('on')
  if(hideSupports||hideModel){
   const display=pixels.slice()
   for(let k=0;k<roles.length;k++)if(roles[k]===2?hideSupports:hideModel)display[k*4+3]=0
   texture.image.data=display
  }else texture.image.data=pixels
  texture.needsUpdate=true
 }
 $('isolate').onclick=()=>{
  isolate=!isolate
  $('isolate').classList.toggle('on',isolate)
  $('isolate').setAttribute('aria-pressed',String(isolate))
  if(isolate){$('showPosts').classList.add('on');$('showModel').classList.add('on')}
  colorCut();visibility()
 }
 // Share the actual triangle buffers and transforms with each model.
 // Never include this render pass in the picking or export geometry.
 const wires=new WeakMap()
 const wireMaterial=new T.MeshBasicMaterial({color:0x20132e,wireframe:true,transparent:true,opacity:.78,depthWrite:false,clippingPlanes:[clip]})
 function wireOverlay(){
  const show=$('wireframe').classList.contains('on')
  $('wireframe').setAttribute('aria-pressed',String(show))
  wireMaterial.opacity=$('xray').classList.contains('on')?.36:.78
  for(const surface of [model,...control.surfaces()]){
   if(!surface)continue
   let overlay=wires.get(surface)
   if(show&&!overlay){
    overlay=new T.Mesh(surface.geometry,wireMaterial)
    overlay.raycast=()=>{}
    overlay.renderOrder=3
    surface.add(overlay);wires.set(surface,overlay)
   }
   if(overlay)overlay.visible=show
   surface.material.polygonOffset=show
   surface.material.polygonOffsetFactor=1
   surface.material.polygonOffsetUnits=1
  }
 }
 for(const id of ['showModel','showPosts','xray','wireframe'])$(id).onclick=()=>{
  if(id==='xray'&&bore){bore.toggle();return}
  $(id).classList.toggle('on');colorCut();visibility()
 }
 function visibility(){
  const show=$('showModel').classList.contains('on')
  control.set(layer?null:mode,show)
  wireOverlay()
  if(plate!==model){plate.visible=false;model.visible=show&&(!mode||!!layer)}
  if((!mode||layer)&&model.geometry.userData.normalsDirty){
   model.geometry.computeVertexNormals()
   model.geometry.userData.normalsDirty=false
  }
  bore?.visibility()
  group.visible=$('showPosts').classList.contains('on')
  displaySupports()
  body.transparent=$('xray').classList.contains('on')
  body.opacity=body.transparent?.24:1;body.depthWrite=!body.transparent;body.needsUpdate=true
  selectionMode()
 }
 function selectionMode(){
  const region=areaTool(actions.tool())
  handles.visible=group.visible&&!mode&&!region
  joint.visible=handles.visible&&!actions.batch.multi()&&(selected<0?!!treeElbow(j.forest,-selected-1):selected>0&&!links.byId.get(selected)?.stick)
  lowerJoint.visible=joint.visible&&!!(links.byId.get(selected)?.bridge||links.byId.get(selected)?.bend)
  draw()
 }
 function dispose(m){if(m){m.removeFromParent();m.geometry.dispose()}}
 function update(p,map=links){
  const geo=meshGeometry(postMesh(j,p,map));geo.computeVertexNormals()
  let m=meshes.get(p.id)
  if(m){m.geometry.dispose();m.geometry=geo}
  else{m=new T.Mesh(geo,mint);m.userData.id=p.id;meshes.set(p.id,m);group.add(m)}
 }
 function updateRaft(id){
  const config=configFor(j,id)
  const geo=meshGeometry(raftMesh(config));geo.computeVertexNormals()
  const pad=bases.get(id)
  if(pad){pad.geometry.dispose();pad.geometry=geo}
  else{
   const mesh=new T.Mesh(geo,base)
   bases.set(id,mesh);scene.add(mesh)
  }
 }
 function reveal(id,close=false){
  const p=links.byId.get(id)
  if(!p)return
  $('showPosts').classList.add('on')
  visibility()
  const target=vec(p.high).lerp(vec(p.tip),.5)
  cam.position.add(target.clone().sub(orbit.target))
  orbit.target.copy(target)
  if(close){cam.zoom=60/13;cam.updateProjectionMatrix()}
  orbit.update();draw()
 }
 function select(id){
  selected=id;handles.clear();displaySupports()
  const p=!actions.batch.multi()&&links.byId.get(id)
  if(treeHighlight){dispose(treeHighlight);treeHighlight=null}
  if((id<0||actions.batch.multi())&&j.forest){
   const selectedIds=actions.batch.ids()
   const tips=selectionParts(j.forest).filter(p=>p.ids.every(i=>selectedIds.has(i))).map(p=>p.vertices)
   if(tips.length){
    const geo=meshGeometry(join(tips));geo.computeVertexNormals()
    treeHighlight=new T.Mesh(geo,tipHighlight)
    treeHighlight.renderOrder=4
    treeHighlight.raycast=()=>{}
    woods.get(j.active).add(treeHighlight)
   }
  }
  if(!actions.batch.multi()&&id<0&&j.forest?.tips[-id-1]){
   const grip=new T.Mesh(ball,tipColor)
   grip.userData.key='tree';grip.position.copy(vec(j.forest.tips[-id-1].p));grip.renderOrder=6
   handles.add(grip)
  }
  const elbow=id<0&&!actions.batch.multi()&&treeElbow(j.forest,-id-1)
  joint.visible=handles.visible&&!!(elbow||p&&!p.stick)
  if(elbow)joint.position.copy(vec(elbow))
  lowerJoint.visible=joint.visible&&!!(p?.bridge||p?.bend)
  if(lowerJoint.visible)lowerJoint.position.copy(vec(p.bend||p.low))
  if(p)joint.position.copy(vec(p.high))
  if(p&&!p.stick)for(const key of p.parent?['tip']:['root','tip']){
   const h=new T.Mesh(ball,tipColor)
   h.userData.key=key;h.position.copy(vec(p[key]));h.renderOrder=5;handles.add(h)
  }
  draw()
 }
 function footprints(){
  const boxes=j.parts.map((_,i)=>control.box(i).clone())
  for(const [id,m] of meshes)boxes[links.byId.get(id).owner].union(m.geometry.boundingBox)
  for(const [id,pad] of [...bases,...woods])boxes[id].union(pad.geometry.boundingBox)
  return boxes
 }
 function overflow(){
  const volume=buildVolume(j)
  return volume?outsideVolume(volume,footprints()):[]
 }
 function framePlate(){
  const size=buildVolume(j)
  if(!size)return frame()
  const b=new T.Box3(vec([-size[0]/2,-size[1]/2,0]),vec([size[0]/2,size[1]/2,0]))
  for(const box of footprints())b.union(box)
  const d=b.getSize(new T.Vector3())
  b.getCenter(orbit.target);below=false
  cam.position.copy(orbit.target).addScaledVector(vec([0,-.35,1]).normalize(),Math.max(250,d.length()*2))
  cam.zoom=.87*Math.min(cam.right*2/d.x,60/(d.y+.35*d.z))
  cam.updateProjectionMatrix();orbit.update();draw()
 }
 function buildGrid(g){
  for(const m of [grid,border]){if(m)m.material.dispose();dispose(m)}
  border=null
  const size=buildVolume(j)
  if(!size){
   const b=g.boundingBox,n=Math.max(100,Math.ceil(b.getSize(new T.Vector3()).length()/20)*40)
   grid=new T.GridHelper(n,Math.min(160,n/2),0xa586dc,0x9279ad)
   grid.rotation.x=Math.PI/2;b.getCenter(grid.position)
  }else{
   const [x,y]=size.map(n=>n/2),points=[]
   const step=Math.max(5,Math.ceil(Math.max(x,y)/400)*5)
   for(let i=0;i<x;i+=step)for(const a of i?[i,-i]:[0])points.push(vec([a,-y,0]),vec([a,y,0]))
   for(let i=0;i<y;i+=step)for(const a of i?[i,-i]:[0])points.push(vec([-x,a,0]),vec([x,a,0]))
   grid=new T.LineSegments(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0xb696d5}))
   const corners=[[-x,-y,0],[x,-y,0],[x,y,0],[-x,y,0]].map(vec)
   border=new T.LineLoop(new T.BufferGeometry().setFromPoints(corners),new T.LineBasicMaterial({color:0xbba0ff}))
   border.position.z=-.015;scene.add(border)
  }
  grid.material.transparent=true;grid.material.opacity=.24
  grid.position.z=-.02;scene.add(grid)
 }
 function load(job,g,issues,id,fit,whole,changedParts){
  moving?.forEach(p=>p.dispose());moving=null;pendingMove=null
  marquee.cancel();j=job;links=relation(j);errors=issues
  if(model?.geometry!==g){
   cancelDrillDrag();bore?.dispose();bore=null
   if(plate!==model&&plate?.geometry!==whole)dispose(plate)
   dispose(model);model=surfaceMesh(g,body);scene.add(model)
   if(g===whole)plate=model
   else if(plate?.geometry!==whole){plate=surfaceMesh(whole,body);scene.add(plate)}
  }
  control.load(j,plate)
  // Selection or a rigid edit leaves other parts' support buffers intact.
  const changed=id=>!changedParts||changedParts.has(id)
  for(const [id,m] of meshes)if(!links.byId.has(id)||changed(links.byId.get(id).owner)){
   dispose(m);meshes.delete(id)
  }
  for(const p of j.posts)if(!meshes.has(p.id))update(p)
  for(const [id,tree] of woods)if(changed(id)){dispose(tree);woods.delete(id)}
  for(const i of j.parts.keys()){
   const forest=configFor(j,i).forest
   if(!forest||woods.has(i))continue
   const geo=meshGeometry(forestMesh(forest));geo.computeVertexNormals()
   const tree=surfaceMesh(geo,treeMaterial(geo,forest,configFor(j,i).settings.FDM))
   tree.userData.owner=i;tree.userData.normalMaterial=tree.material
   treeGroup.add(tree);woods.set(i,tree)
  }
  for(const [id,pad] of bases)if(changed(id)){dispose(pad);bases.delete(id)}
  for(const i of j.parts.keys())if(configFor(j,i).raft&&!bases.has(i))updateRaft(i)
  buildGrid(whole)
  select(id);visibility();if(fit)frame()
 }
 function markers(contacts,owners){
  spots.clear()
  for(const [i,pt] of contacts.entries()){
   if(!pt)continue
   const m=new T.Mesh(ball,red)
   m.position.copy(vec(pt))
   m.userData={index:i,owner:owners[i],point:m.position.clone()}
   m.scale.setScalar(.2);spots.add(m)
  }
  draw()
 }
 $('faceLayer').onclick=()=>{
  const distance=cam.position.distanceTo(orbit.target)
  cam.position.copy(orbit.target).addScaledVector(vec([0,-.00001,bottom?-1:1]),distance)
  below=bottom;orbit.update();draw()
 }
 function preview(g,i,pixels,roles,loops){
  paint.cut(!!g)
  if(layer){layer.userData.field?.dispose();layer.material.map.dispose();layer.material.dispose();dispose(layer);layer=null}
  clip.normal.set(0,0,-1);clip.constant=1e6;cutHeight=0
  if(g){
   const w=g.w*g.pitch,h=g.h*g.pitch
   const texture=new T.DataTexture(pixels,g.w,g.h);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true
   layer=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,alphaTest:.5,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
   cutAt((i+.5)*g.layer,g.layer)
   layer.userData={roles,pixels}
   if(loops){
    // Interpolate the distance field, keeping the identity texture nearest
    // filtered for precise island colors, visibility and picking.
    const field=new T.DataTexture(loops,g.w,g.h,T.RedFormat,T.HalfFloatType)
    field.minFilter=field.magFilter=T.LinearFilter
    field.unpackAlignment=1;field.needsUpdate=true
    layer.userData.field=field
    layer.material.onBeforeCompile=shader=>{
     shader.uniforms.lineDistances={value:field}
     shader.fragmentShader='uniform sampler2D lineDistances;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float inset = texture2D(lineDistances, vMapUv).r;
      float aa = max(0.012, 0.5 * fwidth(inset));
      float seam = abs(fract(inset + 0.5) - 0.5);
      float groove = 1.0 - smoothstep(0.06-aa, 0.095+aa, seam);
      float visibility = 1.0 - smoothstep(0.11, 0.32, aa);
      float shade = 0.18 * cos(6.2831853 * inset) + 0.18;
      diffuseColor.rgb *= 1.0 - visibility * (0.48 * shade + 0.74 * groove);
     `)
    }
   }
   layer.position.set(g.x0+w/2,g.y0+h/2,cutZ);layer.visible=true;scene.add(layer)
   colorCut()
  }
  positionTarget();visibility()
 }
 const cast=new T.Raycaster()
 cast.firstHitOnly=true
 function aim(e){
  const b=canvas.getBoundingClientRect()
  // A quick pick after Fit/Below can arrive before the next draw.
  cam.updateMatrixWorld()
  cast.firstHitOnly=!cutHeight
  cast.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},cam)
 }
 // Exact contact on a cap. On shared trunks use the closest contact,
 // matching the existing left-click behavior.
 function treeIndex(hit){
  const offset=hit.faceIndex*36
  const route=selectionParts(j.forest).find(({vertices:v})=>v.byteOffset<=offset&&offset<v.byteOffset+v.byteLength)
  let nearest=-1,best=Infinity
  for(const id of route?.ids||[]){
   const i=-id-1,d=hit.point.distanceToSquared(vec(j.forest.tips[i].p))
   if(d<best){nearest=i;best=d}
  }
  return nearest
 }
 function visibleHandle(){
  const grip=hit(handles)
  if(!grip)return [hit(joint),hit(lowerJoint)].filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]
  const surface=!body.transparent&&surfaceAtCursor()
  if(surface&&surface.distance+.001<grip.distance)return
  const post=hit(group)
  if(post&&post.object.userData.id!==selected&&post.distance+.001<grip.distance)return
  const tree=woods.get(j.active)
  const branch=tree&&hit(tree)
  if(branch&&branch.distance+.001<grip.distance&&-treeIndex(branch)-1!==selected)return
  return grip
 }
 function supportUnderPointer(){
  const post=hit(group)
  const mesh=j.forest&&woods.get(j.active),tree=mesh&&hit(mesh)
  if(!tree&&!post)return
  const surface=!body.transparent&&surfaceAtCursor()
  if(surface&&surface.distance+.01<Math.min(tree?.distance??Infinity,post?.distance??Infinity))return
  if(tree&&(!post||tree.distance<post.distance)){
   const i=treeIndex(tree)
   return i>=0?-i-1:undefined
  }
  return post?.object.userData.id
 }
 function hit(obj){
  if(!obj.visible)return
  return cast.intersectObject(obj,true).find(h=>{
   if(!h.object.visible)return false
   return clip.distanceToPoint(h.point)>=-.001
  })
 }
 // The colored cut is a raster overlay. Project a click on that plane
 // down to real mesh geometry. Never create a tip on the texture itself.
 function surfaceAtCursor(stick=false){
  const visible=hit(model)
  if(!layer?.visible||!model.visible||(bottom?cast.ray.direction.z<=.001:cast.ray.direction.z>=-.001))return visible
  const cut=cast.ray.intersectPlane(new T.Plane(vec([0,0,-1]),cutZ),new T.Vector3())
  if(!cut||visible&&visible.distance<=cut.distanceTo(cast.ray.origin))return visible
  const {map}=layer.material
  const size=layer.geometry.parameters
  const x=Math.floor(((cut.x-layer.position.x)/size.width+.5)*map.image.width)
  const y=Math.floor(((cut.y-layer.position.y)/size.height+.5)*map.image.height)
  if(x<0||y<0||x>=map.image.width||y>=map.image.height||layer.userData.roles[x+y*map.image.width]!==1)return visible
  if(stick&&!bottom){
   // When the cut just shaved the lower anchor, recover its real upper face.
   const above=ray(model.geometry,[cut.x,cut.y,cut.z-.00001],[0,0,1],cutHeight+.001)
   if(above?.face.normal.z>0)return {point:above.point,distance:cut.distanceTo(cast.ray.origin)}
  }
  const h=ray(model.geometry,[cut.x,cut.y,cut.z+.00001],[0,0,-1],bottom?cutHeight+.001:Infinity)
  if(!h||h.face.normal.z>0)return visible
  return {...h,distance:cut.distanceTo(cast.ray.origin)}
 }
 // Respect visibility, occlusion and the same layer cap used by the model.
 // A cap has no raycast triangles, so test the actual support at the cut.
 function endpointAtCursor(exclude,exact=true){
  const surface=surfaceAtCursor(exact)
  if(!group.visible)return surface
  const limit=body.transparent?Infinity:surface?.distance??Infinity
  if(layer?.visible&&(bottom?cast.ray.direction.z>.001:cast.ray.direction.z<-.001)){
   const cut=cast.ray.intersectPlane(new T.Plane(vec([0,0,-1]),cutZ),new T.Vector3())
   if(cut&&cut.distanceTo(cast.ray.origin)<=limit+.001){
    if(woods.get(j.active)?.visible){
     const anchor=treePick(j.forest,cut)
     if(anchor)return anchor
    }
    for(const [id,m] of meshes){
     if(!m.visible||id===exclude||!m.geometry.boundingBox?.containsPoint(cut))continue
     const anchor=supportPick(j,links,id,cut,exclude)
     if(anchor)return anchor
    }
   }
  }
  const tree=woods.get(j.active)?.visible&&hit(woods.get(j.active))
  const branch=tree&&tree.distance<=limit+.001&&treePick(j.forest,tree.point)
  for(const h of cast.intersectObject(group,true)){
   if(h.distance>limit+.001||branch&&h.distance>tree.distance)break
   const id=h.object.userData.id
   if(!h.object.visible||id===exclude||clip.distanceToPoint(h.point)<-.001)continue
   const anchor=supportPick(j,links,id,h.point,exclude)
   if(anchor)return anchor
  }
  return branch||surface
 }
 // A visible grip may represent an attachment on the far side. Prefer
 // its host until the pointer leaves it, or the original model surface
 // nearest the grab depth, facing the other end of the stick.
 function stickEndAtCursor(p,key,orig){
  const ref=orig[key+'Link']
  if(ref?.id!=null){
   const host=meshes.get(ref.id),h=host&&hit(host)
   const anchor=h&&supportPick(j,links,ref.id,h.point,p.id)
   if(anchor)return anchor
  }
  const picked=endpointAtCursor(p.id)
  if(ref||picked?.ref||!picked||layer?.visible)return picked
  const start=vec(orig[key]),other=vec(orig[key==='root'?'tip':'root'])
  const depth=start.sub(cast.ray.origin).dot(cast.ray.direction)
  let best=null,score=Infinity
  for(const h of model.geometry.boundsTree.raycast(cast.ray,T.DoubleSide)){
   if(clip.distanceToPoint(h.point)<-.001||h.face.normal.dot(other.clone().sub(h.point))<0)continue
   const delta=Math.abs(h.distance-depth)
   if(delta<score){score=delta;best=h}
  }
  return best||picked
 }
 function brushMove(e){
  const brush=actions.brush()
  if(!brush||actions.locked()||e.buttons>1)return
  const x=e.clientX,y=e.clientY
  // Interpolate in the viewport, picking a real face at each step. A fast
  // drag across empty space must not create a patch in mid-air.
  const pixel=(cam.top-cam.bottom)/cam.zoom/root.clientHeight
  const steps=painting?Math.max(1,Math.ceil(Math.hypot(x-painting.x,y-painting.y)/Math.max(1,.22*brush.diameter/pixel))):1
  let h,changed=false
  for(let i=1;i<=steps;i++){
   const t=i/steps
   aim(painting?{clientX:painting.x*(1-t)+x*t,clientY:painting.y*(1-t)+y*t}:e)
   h=surfaceAtCursor()
   if(painting&&brush.sample(painting.stroke,h))changed=true
  }
  if(painting){painting.x=x;painting.y=y}
  paint.cursor(h,brush,brush.accepts(h,painting?.stroke),painting?.stroke.erase??(e.shiftKey||brush.erase))
  if(changed)actions.painted()
 }
 canvas.addEventListener('pointerleave',()=>{if(actions.brush())paint.cursor(null)})
 // Make a tiny marker easy to click at any zoom. Reject occluded and
 // clipped marks rather than snapping a click to the far side of the part.
 function pickedMarker(){
  if(!spots.children.length||!model.visible)return
  const pixel=(cam.top-cam.bottom)/cam.zoom/root.clientHeight
  const front=body.transparent?null:hit(model)
  let best=Infinity,which
  for(const m of spots.children){
   const point=m.position
   if(clip.distanceToPoint(point)<-.001)continue
   const d=cast.ray.distanceToPoint(point)
   if(d>Math.max(.2,pixel*8))continue
   const depth=point.distanceTo(cast.ray.origin)
   if(front&&depth>front.distance+.21)continue
   const score=d+.001*depth
   if(score<best){best=score;which=m.userData.index}
  }
  return which
 }
 function stop(e){e.stopImmediatePropagation();e.preventDefault()}
 function planarDelta(e){
   const {x,y,point}=drag
   const next=cast.ray.intersectPlane(new T.Plane(vec([0,0,1]),-point.z),new T.Vector3())
   // At a side view the ray is parallel to XY. Use horizontal camera
   // right and its in-plane perpendicular instead of dividing by near-zero Z.
   let delta
   if(next&&Math.abs(cast.ray.direction.z)>=.15)delta=next.sub(point)
   else{
    const right=new T.Vector3(1,0,0).applyQuaternion(cam.quaternion).setZ(0).normalize()
    const up=new T.Vector3(-right.y,right.x,0)
    delta=right.multiplyScalar(e.clientX-x).addScaledVector(up,y-e.clientY).multiplyScalar(drag.pixel)
   }
   delta.z=0
   return delta
 }
 function coords(text){
  $('coords').hidden=!text;$('coords').textContent=text||''
 }
 let bore,grab
 function drills(list,selected=-1){
  if(!actions.drilling()){
   cancelDrillDrag()
   bore?.dispose();bore=null;canvas.style.cursor='';draw()
   return
  }
  bore??=drillView(scene,model,j.parts[j.active],clip,$,draw)
  bore.update(list,selected)
 }
 const boreAt=h=>bore.markerAt(h,cast,(cam.top-cam.bottom)/cam.zoom/root.clientHeight)
 function releaseGrab(){
  const {id,frame}=grab
  grab=null
  cancelAnimationFrame(frame)
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  canvas.style.cursor=''
 }
 function cancelDrillDrag(){
  if(!grab)return false
  releaseGrab()
  actions.drilling()?.move(null)
  return true
 }
 function boreDown(e,editor){
  if(grab||!bore)return
  if(document.activeElement?.type==='number')document.activeElement.blur()
  const h=hit(model),i=boreAt(h)
  if(i<0){editor.add(h);return}
  editor.select(i)
  grab={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,frame:0}
  canvas.setPointerCapture(e.pointerId)
  canvas.style.cursor='grabbing'
 }
 function dragBore(e){
  if(e.pointerId!==grab.id)return
  if(!grab.moved&&Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<3)return
  grab.moved=true
  grab.event=e
  if(!grab.frame)grab.frame=requestAnimationFrame(()=>{
   grab.frame=0;aim(grab.event)
   bore.move(hit(model))
  })
 }
 canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==grab?.id||e.button!==0)return
  stop(e)
  const moved=grab.moved||Math.hypot(e.clientX-grab.x,e.clientY-grab.y)>=3
  releaseGrab()
  if(moved){
   aim(e)
   const onCanvas=canvas.getBoundingClientRect()
   const h=e.clientX>=onCanvas.left&&e.clientX<onCanvas.right&&e.clientY>=onCanvas.top&&e.clientY<onCanvas.bottom?hit(model):null
   actions.drilling().move(bore.move(h))
  }
 },true)
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(e.pointerId===grab?.id)cancelDrillDrag()
 },true)
 canvas.addEventListener('pointerleave',()=>{if(!grab){bore?.leave();canvas.style.cursor=''}})
 canvas.addEventListener('pointerdown',e=>{
  if(e.button||actions.locked()||e.altKey||drag)return
  aim(e)
  const editor=actions.drilling()
  if(editor){stop(e);boreDown(e,editor);return}
  if(actions.hollow()){stop(e);return}
  if(mode){stop(e);control.down(e,cast,()=>hit(group));return}
  const tool=actions.tool()
  if(areaTool(tool))return marquee.start(e,tool)
  if(tool==='select'&&(e.shiftKey||e.ctrlKey)){
   stop(e)
   const id=supportUnderPointer()
   if(id)return actions.batch.toggle(id)
   if(actions.supportMode())marquee.start(e,'box')
   return
  }
  if(tool==='surface'){
   stop(e)
   const h=surfaceAtCursor(),brush=actions.brush()
   if(!h||!brush)return
   if(!brush.accepts(h))return actions.wrongModel()
   const stroke=brush.start(h,e.shiftKey||brush.erase,clip)
   if(!stroke)return
   painting={stroke,x:e.clientX,y:e.clientY}
   canvas.setPointerCapture(e.pointerId);brushMove(e)
   return
  }
  const grip=tool==='select'&&stickGripAt(e)
  if(grip){
   stop(e)
   const p=links.byId.get(selected),b=canvas.getBoundingClientRect()
   drag={p,key:grip.key,orig:structuredClone(p),x:e.clientX,y:e.clientY,
    offsetX:b.left+grip.end[0]-e.clientX,offsetY:b.top+grip.end[1]-e.clientY}
   canvas.setPointerCapture(e.pointerId)
   return
  }
  const handle=tool==='select'&&selected?visibleHandle():null
  if(tool!=='remove'&&!handle){
   if(cutHeight&&target&&!$('islandTarget').hidden){
    const b=$('islandTarget').getBoundingClientRect()
    if(Math.hypot(e.clientX-b.x-b.width/2,e.clientY-b.y-b.height/2)<21){
     stop(e);actions.addFocused(tool==='autoBridge');return
    }
   }
   const marker=pickedMarker()
   if(marker!==undefined){stop(e);actions.addMarker(marker,tool==='autoBridge');return}
  }
  const pair=tool==='stick'||tool==='autoBridge'
  const surface=pair?endpointAtCursor(null,tool==='stick'||e.shiftKey):surfaceAtCursor()
  if(tool==='stick'||tool==='autoBridge'&&(surface?.ref||e.shiftKey)){
   stop(e)
   if(tool==='autoBridge')actions.startBridge()
   actions.stickPick(surface?arr(surface.point):null,surface?.ref)
   return
  }
  if(tool==='add'&&target){
   const post=hit(group)
   if(post&&(!surface||body.transparent||post.distance<=surface.distance+.01)){
    stop(e);actions.edit(post.object.userData.id);return
   }
  }
  if(tool==='tree'){
   stop(e);if(surface)actions.treeAdd(arr(surface.point));return
  }
  if(tool==='plate'||tool==='add'||tool==='autoBridge'){
   if(surface){stop(e);actions.add(arr(surface.point),tool==='autoBridge')}
   return
  }
  const post=hit(group)
  const activeTree=j.forest&&woods.get(j.active),tree=activeTree&&hit(activeTree)
  if(handle&&selected<0&&handle.object.userData.key!=='tree'){
   stop(e)
   drag={fork:treeElbow(j.forest,-selected-1),point:handle.point,key:handle.object.userData.key,
    x:e.clientX,y:e.clientY,pixel:joint.scale.x}
   canvas.setPointerCapture(e.pointerId)
   return
  }
  if(handle?.object.userData.key==='tree'||!handle&&tree&&(!post||tree.distance<post.distance)&&(!surface||body.transparent||tree.distance<=surface.distance+.01)){
   stop(e)
   let i=-selected-1
   if(!handle)i=treeIndex(tree)
   if(i<0)return
   if(tool==='remove')return actions.remove(-i-1)
   actions.select(-i-1)
   if(handle||tree.point.distanceTo(vec(j.forest.tips[i].p))<1.4){
    drag={tree:i,x:e.clientX,y:e.clientY}
    canvas.setPointerCapture(e.pointerId)
   }
   return
  }
  if(!handle&&(!post||surface&&!body.transparent&&surface.distance+.01<post.distance)){
   if(tool==='select'&&actions.supportMode()&&!surface)return marquee.start(e,'box')
   actions.select(0);return
  }
  stop(e)
  const id=handle?selected:post.object.userData.id
  if(tool==='remove')return actions.remove(id)
  actions.select(id)
  const p=links.byId.get(id),point=(handle||post).point
  const top=point.distanceTo(vec(p.tip)),bottom=p.bridge?point.distanceTo(vec(p.root)):Infinity
  let key=handle?handle.object.userData.key:p.stick||Math.min(top,bottom)<.7?(top<bottom?'tip':'root'):'shaft'
  if(p.bend&&key==='low')key='bend'
  drag={p,key,orig:structuredClone(p),point,pixel:joint.scale.x,x:e.clientX,y:e.clientY}
  canvas.setPointerCapture(e.pointerId)
 },true)
 canvas.addEventListener('pointermove',e=>{
  const boring=actions.drilling()
  if(boring){
   if(!bore||actions.locked())return
   if(grab){stop(e);dragBore(e);return}
   if(e.buttons){bore.leave();canvas.style.cursor='';return}
   aim(e)
   const h=hit(model),i=boreAt(h)
   canvas.style.cursor=i>=0?'grab':h?'crosshair':''
   if(i>=0)bore.hover(null,i)
   else if(h)bore.hover({point:h.point.toArray(),normal:h.face.normal.toArray(),diameter:boring.diameter,depth:boring.depth},-1)
   else bore.leave()
   return
  }
  if(actions.brush()){brushMove(e);return}
  if(mode&&!layer&&!actions.locked()){
   const text=control.move(e)
   if(text){pendingMove=text;draw()}
   return
  }
  if(!drag)return
  const {point,p,key,orig,x,y}=drag
  if(Math.hypot(e.clientX-x,e.clientY-y)<2&&!drag.changed)return
  aim(drag.offsetX==null?e:{clientX:e.clientX+drag.offsetX,clientY:e.clientY+drag.offsetY})
  if(drag.fork){
   const delta=key==='z'?new T.Vector3(0,0,(y-e.clientY)*drag.pixel):planarDelta(e)
   const to=arr(vec(drag.fork).add(delta))
   const result=moveTreeElbow(j.forest,drag.fork,to,model.geometry)
   if(result.error){coords(result.error);return}
   drag.forest=result.forest
   joint.position.copy(vec(to))
   if(treeHighlight){
    treeHighlight.geometry.dispose()
    treeHighlight.geometry=meshGeometry(forestMesh(result.preview))
   }
   coords(to.map(v=>v.toFixed(2)).join('   ')+' mm')
   draw();return
  }
  if(drag.tree!==undefined){
   const h=surfaceAtCursor(true)
   if(!h)return
   drag.to=arr(h.point);drag.changed=true
   handles.children[0]?.position.copy(h.point)
   coords('FDM Â· '+drag.to.map(n=>n.toFixed(2)).join('   ')+' mm')
   draw();return
  }
  if(key==='z'||key==='lowerZ'){
   const dz=(y-e.clientY)*drag.pixel
   if(p.bridge){
    if(!dragElbow(p,orig,key==='lowerZ',dz,j.settings[j.mode]))return
   }else if(key==='lowerZ'&&p.bend){
    const min=p.low[2]+.03,max=p.high[2]-.03
    if(max<=min)return
    p.bend[2]=T.MathUtils.clamp(orig.bend[2]+dz,min,max)
   }else{
    const min=(p.parent?startPoint(p,links):p.bend||p.low)[2]+.03
    const s=j.settings[j.mode],max=p.tip[2]-Math.max(0,s.gap)*s.layer-.04
    if(max<=min)return
    p.high[2]=T.MathUtils.clamp(orig.high[2]+dz,min,max)
   }
  }else if(key==='tip'||key==='root'&&p.bridge){
   const h=p.stick?stickEndAtCursor(p,key,orig):p.bridge?endpointAtCursor(p.id):surfaceAtCursor()
   if(!h||!p.bridge&&h.point.z<=p.high[2]+.02)return
   if(h.ref?.id!=null&&h.ref.id===p[key==='tip'?'rootLink':'tipLink']?.id)return
   if(p.bridge&&!p.stick){
    if(!moveBridgeEnd(p,orig,key,arr(h.point),h.ref,j.settings[j.mode]))return
   }else{
    if(h.ref)p[key+'Link']=h.ref
    else delete p[key+'Link']
    p[key]=arr(h.point)
    if(p.stick)midpoint(p)
   }
  }else{
   const delta=planarDelta(e)
   let keys
   if(key==='low'||key==='bend')keys=[key]
   else if(p.parent)keys=['high']
   else if(p.bridge)keys=key==='shaft'?['low','high']:['high']
   else if(p.bend)keys=key==='xy'?['high']:['root','low','bend','high']
   else keys=['root','low','high']
   for(const k of keys)p[k]=arr(vec(orig[k]).add(delta))
  }
  const v=key==='lowerZ'?(p.bend||p.low):p[key]||p.high
  drag.changed=true;p.manual=true
  const affected=[p,...j.posts.filter(q=>q.parent===p.id||q.ties?.some(t=>t[0]===p.id)),...syncLinks(j,links)]
  for(const q of affected)update(q)
  select(p.id)
  const issues=audit(j,model.geometry,affected,links)
  for(const q of affected)if(issues.has(q.id))meshes.get(q.id).material=bad
  const warning=issues.values().next().value
  coords(v.map((n,i)=>'XYZ'[i]+' '+n.toFixed(2)).join('   ')+' mm'+(warning?'  Â·  '+warning:''))
 },true)
 function finish(e){
  if(painting){painting=null;actions.painted();return}
  // The gizmo has the latest pose even if pointerup beats the next frame.
  pendingMove=null;coords(null);control.finish(e?.type==='pointercancel')
  const old=drag;drag=null
  if(old?.fork){
   if(old.forest&&e?.type!=='pointercancel')actions.treeJoint(old.forest)
   else select(selected)
   return
  }
  if(old?.changed&&old.tree!==undefined){select(selected);actions.treeMove(old.tree,old.to)}
  else if(old?.changed)actions.finish(old.orig)
 }
 canvas.addEventListener('lostpointercapture',finish)
 canvas.addEventListener('pointercancel',finish)
 canvas.addEventListener('pointerup',finish)
 let downRight
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 canvas.addEventListener('pointerdown',e=>{
  downRight=e.button===2&&!actions.drilling()&&!actions.hollow()&&(mode&&!layer||actions.canPaste()||actions.tool()==='select'||areaTool(actions.tool()))&&!actions.locked()?[e.clientX,e.clientY]:null
 },true)
 canvas.addEventListener('pointerup',e=>{
  const a=downRight;downRight=null
  if(!a||e.button!==2||actions.locked()||Math.hypot(a[0]-e.clientX,a[1]-e.clientY)>4)return
  aim(e)
  if(mode){
   if(layer||!$('showModel').classList.contains('on'))return
   const i=control.modelAt(cast.ray)
   if(i!=null)actions.pasteTarget(i,...a)
   return
  }
  const id=supportUnderPointer()
  if(id)actions.batch.popup(id,...a)
  else if(actions.canPaste()&&hit(model))actions.pasteTarget(j.active,...a)
  else if(actions.batch.multi())actions.batch.popup(selected,...a)
 },true)
 canvas.addEventListener('wheel',e=>{
  if(grab){stop(e);return}
  if(actions.drilling()){bore?.leave();return}
  if(e.ctrlKey&&actions.batch.multi()){stop(e);return}
  if(e.ctrlKey&&(selected>0||actions.tool()==='stick')&&!actions.locked()&&!drag){stop(e);actions.resize(-Math.sign(e.deltaY))}
 },{capture:true,passive:false})
 return {load,recolor:i=>{control.recolor(i);wireOverlay()},selectionMode,drills,drillPath:h=>bore.path(h),cancelDrillDrag,tracePreview,overhang,framePlate,footprints,overflow,stickPreview,paintPreview:paint.update,mark,peel,focusIsland,cutAt,reveal,placement,activeBox:control.box,markers,select,preview,update,updateRaft,frame,dragging:()=>!!grab||!!painting||!!drag||control.dragging()||marquee.active()}
}
