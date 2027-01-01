import * as T from 'three'
import {pivotHandles} from './pivot-handles.mjs'
import {agentView} from './agent-view.mjs'
import {source} from './plate.mjs'
import {world} from './geometry.mjs'
import {profiles,pivotFrame,localFrame,planeFrame,threePoints,alignedPose} from './pivot.mjs'

export function bindPivots({$,j,ask,change,place,members}){
 const part=j.parts[j.active],list=profiles(part),index=list.findIndex(p=>p.name===part.pivotName)
 $('pivotControls').innerHTML=`
  <label class="setting">Pivot<select id="pivotProfile" aria-label="Move and rotate pivot"></select></label>
  <div class="pair"><button id="newPivot">New pivot</button><button id="editPivot">Edit pivot</button></div>
  ${index<0?'':'<div class="pair"><button id="alignPivot" title="Rotate the selection so the blue axis points down. Keep current clearance.">Align Z down</button><button id="removePivot">Delete pivot</button></div>'}
  <p class="hint">Move and Rotate use the active model's axes${members.length>1?' for all selected parts':''}.</p>`
 const menu=$('pivotProfile')
 menu.add(new Option('World axes','-2'));menu.add(new Option('Model axes','-1'))
 list.forEach((p,i)=>{
  const option=new Option(p.name,String(i))
  option.translate=false
  menu.add(option)
 })
 menu.value=String(index>=0?index:part.pivotLocal?-1:-2)
 menu.onchange=()=>change(()=>{
  part.pivotLocal=menu.value==='-1'
  part.pivotName=list[Number(menu.value)]?.name
 })
 const edit=async old=>{
  const result=await editor($,ask,world(source(j,part),part.pose),part,list,old)
  if(result)change(()=>{
   part.pivotProfiles=old?list.map(p=>p===old?result:p):[...list,result]
   part.pivotName=result.name;part.pivotLocal=false
  })
 }
 $('newPivot').onclick=()=>edit()
 $('editPivot').disabled=index<0
 if(index<0)return
 $('editPivot').onclick=()=>edit(list[index])
 $('removePivot').onclick=()=>change(()=>{
  part.pivotProfiles=list.filter((_,i)=>i!==index)
  delete part.pivotName
 })
 $('alignPivot').onclick=()=>place(alignedPose(j,members,pivotFrame(part)))
}

async function editor($,ask,raw,part,list,old){
 const viewer=agentView(raw),canvas=viewer.canvas,dialog=$('dialog')
 dialog.classList.add('splitReview','pivotEditor')
 const prompt=ask(old?'Edit pivot':'New pivot','Click to pick. Drag arrows or rings to adjust the pivot. Hold Shift for fine control. Middle drag orbits the view.','Save pivot')
 const helpers=[]
 let handles
 try{
  $('dialogContent').insertAdjacentHTML('beforeend',`
   <div class="pivotRow"><input id="pivotName" aria-label="Pivot name" placeholder="Pivot name" maxlength="60">
   <button id="facePivot">Face normal</button><button id="planePivot">3 points</button><button id="pointPivot">Origin only</button></div>
   <div id="pivotCanvas"><div class="pivotTools segment"><button id="pivot_translate">Move</button><button id="pivot_rotate">Rotate</button></div><output id="pivotReadout"></output></div>
   <div class="pivotRow"><strong style="color:#ff7575">X</strong><strong style="color:#79e693">Y</strong><strong style="color:#66bcff">Z</strong>
   <span id="pivotHint"></span></div>
   <div class="pivotRow"><button id="centerPivot">Center origin</button><button id="flipPivot">Flip Z</button>
   <label>Rotate about local axis <select id="pivotAxis" aria-label="Turn axis"><option>X</option><option>Y</option><option selected>Z</option></select> <input type="number" id="pivotAngle" aria-label="Rotation in degrees" value="90" step="0.1"> &deg;</label><button id="turnPivot" title="Add this angle to the current pivot orientation. Use a negative value to reverse direction.">Apply angle</button></div>`)
  $('pivotCanvas').append(canvas)
  const view=viewer.inspectMesh(),{scene,model,cam,orbit,draw}=view
  handles=pivotHandles($,canvas,view,pick,update)
  const center=model.geometry.boundingBox.getCenter(new T.Vector3())
  let frame=pivotFrame(part,center),points=[],mode,hint
  const name=$('pivotName')
  let n=1
  const prefix=document.documentElement.lang==='zh-CN'?'枢轴 ':'Pivot '
  while(list.some(p=>p.name===prefix+n))n++
  name.value=old?.name||prefix+n
  const dots=[0xffffff,0xff5050].map(color=>{
   const dot=new T.Mesh(new T.SphereGeometry(.045,14,10),new T.MeshBasicMaterial({color}))
   scene.add(dot);helpers.push(dot);return dot
  })
  for(const h of helpers)h.traverse(o=>{
   if(o.material){Object.assign(o.material,{transparent:true,depthTest:false,depthWrite:false});o.renderOrder=20}
  })
  function show(){
   const size=(cam.top-cam.bottom)*.22/cam.zoom
   handles.sync(frame,!points.length)
   dots.forEach((dot,i)=>{
    dot.visible=!!points[i]
    if(dot.visible){dot.position.copy(points[i]);dot.scale.setScalar(size)}
   })
   draw()
  }
  orbit.addEventListener('change',show)
  function validate(){
   const issue=!name.value.trim()?'Name this pivot.':list.some(p=>p!==old&&p.name===name.value.trim())?'This name is already used.':''
   $('pivotHint').textContent=issue||hint
   $('confirm').disabled=!!issue||!!points.length
  }
  name.oninput=validate
  const modes={facePivot:'Pick a face to set the origin and point Z along its normal.',planePivot:'Pick the origin, then a point along X, then the positive Y side.',pointPivot:'Pick a new origin while keeping these axes.'}
  function select(id){
   mode=id;points=[];hint=modes[id]
   for(const key in modes)$(key).classList.toggle('on',key===id)
   show();validate()
  }
  for(const key in modes)$(key).onclick=()=>select(key)
  select('facePivot')
  function update(next){
   frame=next;points=[];hint='Check the axes, adjust them or pick again.'
   show();validate()
  }
  $('centerPivot').onclick=()=>update(frame.setPosition(center))
  $('flipPivot').onclick=()=>update(frame.multiply(new T.Matrix4().makeRotationX(Math.PI)))
  $('turnPivot').onclick=()=>{
   const angle=$('pivotAngle').valueAsNumber
   if(Number.isFinite(angle))update(frame.multiply(new T.Matrix4()['makeRotation'+$('pivotAxis').value](T.MathUtils.degToRad(angle%360))))
  }
  function pick(x,y){
   const b=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera({x:2*(x-b.left)/b.width-1,y:1-2*(y-b.top)/b.height},cam)
   const hit=ray.intersectObject(model,false)[0]
   if(!hit){hint='Click on the surface of the mesh.';validate();return}
   const p=hit.point
   try{
    if(mode==='facePivot'){
     const z=hit.face.normal,x=new T.Vector3().setFromMatrixColumn(frame,0)
     if(Math.abs(x.dot(z))>.9999)x.setFromMatrixColumn(frame,1)
     update(planeFrame(p,z,x))
    }else if(mode==='pointPivot')update(frame.setPosition(p))
    else if(points.length===2)update(threePoints(...points,p))
    else{
     if(points.length&&points[0].distanceToSquared(p)<1e-12)throw Error('Pick a different point along X.')
     points.push(p)
     hint=points.length===1?'Pick a point toward positive X.':'Pick a point on the positive Y side of your plane.'
     show();validate()
    }
   }catch(e){hint=e.message;validate()}
  }
  if(await prompt)return {name:name.value.trim(),frame:localFrame(part.pose,frame)}
 }finally{
  handles?.dispose()
  $('confirm').disabled=false
  for(const h of helpers)h.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  viewer.dispose();dialog.classList.remove('splitReview','pivotEditor')
 }
}
