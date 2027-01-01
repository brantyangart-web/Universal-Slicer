import * as T from 'three'
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh'
import {agentView} from './agent-view.mjs'
import {world} from './geometry.mjs'
import {inflate,spread,expandedMesh} from './thin.mjs'
import {tr} from './check-panel.mjs'

export async function thinReview($,ask,raw,pose,data,width){
 const {ids,xyz,region,regions}=data
 const viewer=agentView(world(raw,pose)),dialog=$('dialog'),confirm=$('confirm')
 dialog.classList.add('thinReview')
 const prompt=ask(tr('Thicken thin features','FDM 局部加厚'),regions.length+' candidate areas below '+width+' mm. Orange marks possible thin spots. Green marks your selection.','Apply to FDM')
 confirm.disabled=true
 let resize
 try{
  $('dialogContent').insertAdjacentHTML('beforeend',`
   <div class="thinLayout"><div id="thinPreview"><div id="thinRing" hidden></div><output id="thinSize" hidden></output></div><div class="thinControls">
    <h3>Thin areas <span>Longest span first</span></h3>
    <select id="thinAreas" aria-label="Thin areas"><option value="">Choose an area…</option></select>
    <div class="pair"><button id="thinFocus">Focus</button><button id="thinFit">Fit model</button></div>
    <div class="pair"><button id="thinInclude">Add area</button><button id="thinExclude">Remove</button></div>
    <div class="segment pair"><button id="thinPick">Pick</button><button id="thinPaint">Brush +</button><button id="thinErase">Erase</button></div>
    <label class="setting">Brush radius <span class="field"><input id="thinRadius" type="number" value="1" min=".1" max="20" step=".1">mm</span></label>
    <button class="wide" id="thinGrow">Grow by brush radius</button>
    <div class="pair"><button id="thinUndo">Undo brush</button><button id="thinClear">Clear all</button></div>
    <label class="setting">Outward per side <span class="field"><input id="thinAmount" type="number" value="0.15" min=".01" max="2" step=".01">mm</span></label>
    <label class="setting">Show marks<input type="checkbox" id="thinMarks" checked></label>
    <label class="setting">Compare original<input type="checkbox" id="thinOriginal"></label>
    <div class="hint" id="thinSummary" role="status"></div>
    <p class="hint">Click orange to toggle an area. Brush across the surface to extend it. Middle drag to orbit, right drag to pan, wheel to zoom.</p>
    <p class="hint">Only FDM changes. Check gaps, clearance and support contacts before printing.</p>
   </div></div>`)
  if(data.unmatched){
   const warning=document.createElement('div')
   warning.className='warn thinWarning'
   warning.textContent=data.unmatched.toLocaleString()+' unpaired edges. Thin spots may be missed. Thickening does not close the mesh.'
   $('dialogContent').querySelector('.thinLayout').before(warning)
  }
  $('thinPreview').append(viewer.canvas)
  const {model,cam,orbit,draw}=viewer.inspectMesh()
  const canvas=viewer.canvas,mat=new T.Matrix4().fromArray(pose)
  const base={center:orbit.target.clone(),zoom:cam.zoom,eye:cam.position.clone()}
  const geo=new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(ids,1))
  geo.setAttribute('position',new T.BufferAttribute(xyz.slice(),3))
  geo.boundsTree=new MeshBVH(geo,{indirect:true})
  geo.computeVertexNormals()
  model.geometry.dispose();model.geometry=geo;model.raycast=acceleratedRaycast
  model.matrixAutoUpdate=false;model.matrix.copy(mat);model.matrixWorldNeedsUpdate=true
  const colors=new T.BufferAttribute(new Float32Array(xyz.length),3)
  geo.setAttribute('color',colors)
  model.material.color.setHex(0xffffff);model.material.vertexColors=true;model.material.needsUpdate=true
  const gray=new T.Color(0x9c95ad),orange=new T.Color(0xff681c),green=new T.Color(0x86ef63)
  const list=$('thinAreas'),selected=new Set(),history=[],members=new Map()
  for(let i=0;i<region.length;i++)if(region[i]>=0){
   if(!members.has(region[i]))members.set(region[i],[])
   members.get(region[i]).push(i)
  }
  for(const [k,r] of regions.entries()){
   const option=new Option('#'+(k+1)+'  ·  '+r.span+' layers  ·  Z '+r.low.toFixed(1)+'–'+r.high.toFixed(1),String(r.id))
   list.add(option)
  }
  let preview,mode='Pick',stroke=null
  const current=()=>list.value===''?[]:members.get(+list.value)
  const radius=()=>Math.min(20,Math.max(.1,+$('thinRadius').value))
  function paint(){
   for(let i=0;i<region.length;i++){
    const c=selected.has(i)?green:region[i]>=0?orange:gray
    colors.setXYZ(i,c.r,c.g,c.b)
   }
   colors.needsUpdate=true
   $('thinGrow').disabled=$('thinClear').disabled=!selected.size
   $('thinUndo').disabled=!history.length
   $('thinFocus').disabled=$('thinInclude').disabled=$('thinExclude').disabled=!current().length
   draw()
  }
  function display(){
   const original=$('thinOriginal').checked
   geo.attributes.position.array.set(original||!preview?xyz:preview.out)
   geo.attributes.position.needsUpdate=true
   geo.boundsTree.refit();geo.computeBoundingSphere();geo.computeVertexNormals()
   confirm.disabled=!preview||original
   draw()
  }
  function update(){
   preview=null
   try{
    if(selected.size){
    const result=inflate(data,selected,+$('thinAmount').value,geo)
    if(!result.out.some((x,i)=>x!==xyz[i]))throw Error('No safe expansion here. Grow your selection or reduce the amount.')
    preview=result
   }
    $('thinSummary').textContent=selected.size?selected.size.toLocaleString()+' selected vertices'+(preview.limited?' · '+preview.limited+' limited for clearance or face direction':''):'Pick an area or brush a detail.'
   }catch(e){$('thinSummary').textContent=e.message}
   paint();display()
  }
  function save(){
   history.push([...selected])
   if(history.length>12)history.shift()
   $('thinOriginal').checked=false
  }
  function setArea(add){
   save()
   for(const v of current())add?selected.add(v):selected.delete(v)
   update()
  }
  function focus(){
   if(!current().length)return
   const box=new T.Box3(),point=new T.Vector3()
   for(const v of current())box.expandByPoint(point.fromArray(xyz,v*3).applyMatrix4(mat))
   const target=box.getCenter(new T.Vector3())
   cam.position.add(target.clone().sub(orbit.target));orbit.target.copy(target)
   cam.zoom=2*Math.min(cam.right,cam.top)/Math.max(3,box.getSize(point).length()*1.5)
   cam.updateProjectionMatrix();orbit.update();draw()
  }
  list.onchange=()=>{paint();focus()}
  $('thinFocus').onclick=focus
  $('thinFit').onclick=()=>{
   orbit.target.copy(base.center);cam.position.copy(base.eye);cam.zoom=base.zoom
   cam.updateProjectionMatrix();orbit.update();draw()
  }
  $('thinInclude').onclick=()=>setArea(true)
  $('thinExclude').onclick=()=>setArea(false)
  $('thinGrow').onclick=()=>{
   save()
   for(const v of spread(data,selected,radius()))selected.add(v)
   update()
  }
  $('thinClear').onclick=()=>{save();selected.clear();update()}
  $('thinUndo').onclick=()=>{
   selected.clear()
   for(const v of history.pop())selected.add(v)
   update()
  }
  $('thinOriginal').onchange=display
  $('thinMarks').onchange=()=>{
   model.material.vertexColors=$('thinMarks').checked;model.material.needsUpdate=true
   model.material.color.setHex(model.material.vertexColors?0xffffff:0xafaabd);draw()
  }
  $('thinAmount').onchange=update
  const ring=$('thinRing'),size=$('thinSize')
  let pointer
  function showSize(){
   const active=mode!=='Pick'
   size.hidden=!active
   ring.hidden=!active||!pointer
   if(!active)return
   const r=radius(),b=canvas.getBoundingClientRect()
   size.textContent=(mode==='Paint'?'Brush +':'Erase')+'  |  Radius '+Number(r.toFixed(3))+' mm'
   ring.classList.toggle('erase',mode==='Erase')
   ring.style.width=2*r*cam.zoom*b.width/(cam.right-cam.left)+'px'
   ring.style.height=2*r*cam.zoom*b.height/(cam.top-cam.bottom)+'px'
   if(pointer){
    ring.style.left=pointer[0]-b.left+'px'
    ring.style.top=pointer[1]-b.top+'px'
   }
  }
  $('thinRadius').oninput=showSize
  $('thinRadius').onchange=()=>{$('thinRadius').value=radius();showSize()}
  orbit.addEventListener('change',showSize)
  resize=new ResizeObserver(showSize);resize.observe(canvas)
  canvas.addEventListener('pointerleave',()=>{pointer=null;showSize()})
  for(const name of ['Pick','Paint','Erase'])$('thin'+name).onclick=()=>{
   mode=name;showSize()
   for(const k of ['Pick','Paint','Erase'])$('thin'+k).classList.toggle('on',k===mode)
  }
  $('thinPick').click()
  const ray=new T.Raycaster()
  function sample(e){
   const b=canvas.getBoundingClientRect()
   ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam)
   ray.firstHitOnly=true
   const hit=ray.intersectObject(model,false)[0]
   if(!hit)return
   const face=[hit.face.a,hit.face.b,hit.face.c]
   if(mode==='Pick'){
    const v=face.find(i=>region[i]>=0)
    if(v!==undefined){list.value=String(region[v]);setArea(!selected.has(v))}
    return
   }
   // Start distances at the cursor, not at the corners of the hit triangle.
   const center=model.worldToLocal(hit.point.clone())
   for(const v of spread(data,face,radius(),center,geo.attributes.position.array))mode==='Erase'?selected.delete(v):selected.add(v)
   paint()
  }
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   e.stopImmediatePropagation()
   if(mode!=='Pick'){save();stroke=e.pointerId;canvas.setPointerCapture(stroke);confirm.disabled=true}
   sample(e)
  },true)
  canvas.addEventListener('pointermove',e=>{
   if(mode==='Pick')return
   pointer=[e.clientX,e.clientY];showSize()
   if(e.pointerId===stroke)sample(e)
  })
  canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===stroke){stroke=null;update()}})
  update()
  if(!await prompt||!preview)return
  return expandedMesh(data,preview.out)
 }finally{
  resize?.disconnect()
  confirm.disabled=false;dialog.classList.remove('thinReview');viewer.dispose()
 }
}
