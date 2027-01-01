import * as T from 'three'
import {TransformControls} from 'three/addons/controls/TransformControls.js'

export function cutPlane($,viewer,view,pose,changed){
 const {cam,scene,model,orbit,draw}=view
 const sheet=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
  color:0x56cdfa,transparent:true,opacity:.26,side:T.DoubleSide,depthWrite:false
 }))
 const border=new T.LineSegments(new T.EdgesGeometry(sheet.geometry),new T.LineBasicMaterial({
  color:0x8feaff,transparent:true,depthTest:false,depthWrite:false
 }))
 border.renderOrder=4;sheet.add(border);scene.add(sheet)
 orbit.mouseButtons.LEFT=null
 const gizmo=new TransformControls(cam,viewer.canvas),helper=gizmo.getHelper()
 scene.add(helper);gizmo.setSize(1.18);gizmo.setSpace('local');gizmo.attach(sheet)
 gizmo.addEventListener('dragging-changed',e=>orbit.enabled=!e.value)
 gizmo.addEventListener('change',draw)
 const transform=new T.Matrix4().fromArray(pose).invert()
 const box=model.geometry.boundingBox,center=box.getCenter(new T.Vector3())
 const half=box.getSize(new T.Vector3()).multiplyScalar(.5)
 const slider=$('splitSlide'),field=$('splitDistance'),width=$('cutWidth'),height=$('cutHeight')
 const inverse={value:new T.Matrix4()}
 model.material.onBeforeCompile=s=>{
  s.uniforms.cutInverse=inverse
  s.vertexShader='uniform mat4 cutInverse; varying vec3 cutPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   cutPos=(cutInverse*vec4(position,1.)).xyz;
  `)
  s.fragmentShader='varying vec3 cutPos;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   if(max(abs(cutPos.x),abs(cutPos.y))<=.50001){
    diffuseColor.rgb=mix(vec3(.38,.30,.78),vec3(.32,.81,.17),step(0.,cutPos.z));
    diffuseColor.rgb=mix(vec3(1.,.62,.08),diffuseColor.rgb,smoothstep(.4,1.8,abs(cutPos.z)/max(fwidth(cutPos.z),.00001)));
   }else diffuseColor.rgb=vec3(.45,.43,.52);
  `)
 }
 const dir=i=>new T.Vector3().setComponent(i,1).applyQuaternion(sheet.quaternion)
 const extent=a=>Math.abs(a.x)*half.x+Math.abs(a.y)*half.y+Math.abs(a.z)*half.z
 const fmt=n=>+n.toFixed(5)
 let axis,minimum,span
 function update(event){
  sheet.scale.z=1
  const z=dir(2)
  span=extent(z)*2;minimum=center.dot(z)-span/2
  const distance=sheet.position.dot(z)-minimum
  if(event?.target!==field)field.value=fmt(distance)
  field.min=0;field.max=span
  if(event?.target!==width)width.value=fmt(sheet.scale.x)
  if(event?.target!==height)height.value=fmt(sheet.scale.y)
  slider.value=distance/span*1000
  slider.style.setProperty('--fill',slider.value/10+'%')
  sheet.updateMatrixWorld(true)
  inverse.value.copy(sheet.matrixWorld).invert()
  const valid=distance>0&&distance<span&&sheet.scale.x>0&&sheet.scale.y>0&&[width,height,field].every(el=>Number.isFinite(el.valueAsNumber))
  $('confirm').disabled=!valid
  const c=sheet.position.clone().applyMatrix4(transform),n=z.clone().transformDirection(transform)
  const seal=$('splitSeal').checked
  changed(valid?{center:c.toArray(),normal:n.toArray(),offset:c.dot(n),u:dir(0).transformDirection(transform).toArray(),
   v:dir(1).transformDirection(transform).toArray(),width:sheet.scale.x,height:sheet.scale.y,seal}:null)
  $('splitHint').textContent=!valid?'Choose a position inside the model.':(axis==null?'Plane':'XYZ'[axis])+' = '+fmt(distance+minimum)+' mm on plate. '+(seal?'Seal new openings where possible.':'Open cut leaves the cross sections uncapped.')
  draw()
 }
 function distanceInput(e){
  const value=e.target===slider?+slider.value*span/1000:field.valueAsNumber
  if(Number.isFinite(value)){
   const z=dir(2)
   sheet.position.addScaledVector(z,value+minimum-sheet.position.dot(z))
  }
  update(e)
 }
 function mark(i){
  axis=i
  for(let j=0;j<3;j++)$('split'+'XYZ'[j]).classList.toggle('on',j===i)
 }
 function fit(){
  const z=dir(2),offset=sheet.position.dot(z)-center.dot(z)
  sheet.position.copy(center).addScaledVector(z,offset)
  sheet.scale.set(extent(dir(0))*2.12,extent(dir(1))*2.12,1)
  update()
 }
 for(let i=0;i<3;i++)$('split'+'XYZ'[i]).onclick=()=>{
  mark(i)
  sheet.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3().setComponent(i,1))
  sheet.position.copy(center);fit()
 }
 const modes=['translate','rotate','scale']
 for(const mode of modes)$('cut_'+mode).onclick=()=>{
  for(const id of modes)$('cut_'+id).classList.toggle('on',mode===id)
  gizmo.setMode(mode);gizmo.showZ=mode!=='scale';draw()
 }
 gizmo.addEventListener('objectChange',()=>{
  if(gizmo.mode==='rotate')mark(null)
  sheet.scale.x=Math.max(.001,Math.abs(sheet.scale.x));sheet.scale.y=Math.max(.001,Math.abs(sheet.scale.y))
  update()
 })
 slider.oninput=field.oninput=distanceInput
 for(const [el,axis] of [[width,'x'],[height,'y']])el.oninput=e=>{
  sheet.scale[axis]=el.valueAsNumber>0?el.valueAsNumber:0
  update(e)
 }
 $('cutFit').onclick=fit
 $('splitSeal').onchange=update
 $('cut_translate').click();$('splitZ').click()
 return ()=>{
  gizmo.detach();gizmo.dispose()
  for(const o of [border,sheet]){o.geometry.dispose();o.material.dispose()}
 }
}
