import * as T from 'three'
import {cutterKit,drillLegend,drillLabel} from './drill-view.mjs'
import {tr} from './check-panel.mjs'

// Show the actual boolean result, keeping the live cutter optional. Clip
// relative to the selected hole so side and inside also work after tilting.
export function drillReview($,viewer,result,pose,selected=-1){
 const {paths,innerFaces}=result,box=$('dialogContent')
 const buttons=[['outside',tr('Outside','外侧')],['inside',tr('Inside','内侧')],['section',tr('Cross section','纵剖面')],['xray',tr('X-ray','透视')]]
 box.insertAdjacentHTML('beforeend','<div class="boreTools"><select id="boreSelect" aria-label="'+tr('Hole','孔位')+'"></select>'+
  buttons.map(([key,text])=>'<button id="bore_'+key+'">'+text+'</button>').join('')+
  '<label><input id="boreGuide" type="checkbox"> '+tr('Cutter','钻孔柱')+'</label></div>')
 const menu=$('boreSelect')
 for(const [i,p] of paths.entries())menu.add(new Option('#'+(i+1)+' · Ø '+p.diameter+' mm'+(p.status==='open'?'':' ⚠'),i))
 menu.value=String(paths[selected]?selected:Math.max(0,paths.findIndex(p=>p.status!=='open')))
 box.append(viewer.canvas)
 box.insertAdjacentHTML('beforeend','<div class="boreFoot">'+drillLegend()+'<span id="borePath"></span></div>')
 const {scene,model,cam,orbit,draw,renderer}=viewer.inspectMesh()
 const n=model.geometry.attributes.position.count
 const outer=model.material,inner=outer.clone()
 outer.color.setHex(0xd3c6eb)
 inner.color.setHex(0x27d8e1);inner.emissive.setHex(0x03545a)
 if(innerFaces){
  model.geometry.addGroup(0,n-innerFaces*3,0)
  model.geometry.addGroup(n-innerFaces*3,innerFaces*3,1)
  model.material=[outer,inner]
 }
 const kit=cutterKit(),guide=kit.create(),matrix=new T.Matrix4().fromArray(pose)
 scene.add(guide)
 let mode='outside'
 const guideButton=$('boreGuide'),key=box.querySelector('.boreKey')
 function display(){
  const xray=mode==='xray',exterior=mode==='outside'&&!guideButton.checked
  guide.visible=guideButton.checked
  key.hidden=exterior
  key.children[1].hidden=!innerFaces
  key.children[2].hidden=!guide.visible
  outer.transparent=xray;outer.opacity=xray?.58:1;outer.depthWrite=!xray
  outer.side=xray?T.FrontSide:T.DoubleSide;outer.needsUpdate=true
  inner.color.setHex(exterior?0x564e68:0x24c8d1)
  inner.emissive.setHex(exterior?0x090713:0x03545a)
  inner.side=xray?T.BackSide:T.DoubleSide;inner.needsUpdate=true
 }
 function focus(){
  display()
  const p=paths[+menu.value]
  $('borePath').textContent=drillLabel(p,true)
  $('borePath').dataset.status=p.status
  for(const [view] of buttons){
   const button=$('bore_'+view)
   button.classList.toggle('on',mode===view)
   button.setAttribute('aria-pressed',String(mode===view))
  }
  guide.setPath(p,pose)
  const frame=matrix.clone().multiply(new T.Matrix4().fromArray(p.transform))
  const side=new T.Vector3(),up=new T.Vector3(),axis=new T.Vector3()
  frame.extractBasis(side,up,axis)
  const start=new T.Vector3().setFromMatrixPosition(frame).addScaledVector(axis,p.lead)
  const height=Math.max(p.reach,p.thickness||0),section=mode==='section',inside=mode==='inside'
  const target=start.clone().addScaledVector(axis,section||mode==='xray'?(height-p.lead)*.5:inside?(p.thickness??p.reach):0)
  const dir=mode==='xray'?side.clone().addScaledVector(axis,-.48):section?side.clone().addScaledVector(axis,-.16):axis.clone().multiplyScalar(inside?1:-1).addScaledVector(side,.18)
  renderer.clippingPlanes=[]
  if(section)renderer.clippingPlanes=[new T.Plane().setFromNormalAndCoplanarPoint(side.clone().negate(),start)]
  if(inside){
   const z=p.thickness??p.reach
   const end=p.centerFar?z+(p.centerFar-z)*.5:z+Math.max(.1,p.diameter*.6)
   renderer.clippingPlanes=[new T.Plane().setFromNormalAndCoplanarPoint(axis.clone().negate(),start.clone().addScaledVector(axis,end))]
  }
  orbit.target.copy(target)
  cam.position.copy(target).addScaledVector(dir.normalize(),Math.max(100,model.geometry.boundingSphere.radius*4))
  cam.zoom=cam.top*2/Math.max(p.diameter*3,section||mode==='xray'?(height+p.lead)*1.4:0)
  cam.updateProjectionMatrix();orbit.update();draw()
 }
 for(const [key] of buttons)$('bore_'+key).onclick=()=>{mode=key;guideButton.checked=key==='xray'||key==='section';focus()}
 guideButton.onchange=()=>{display();draw()}
 menu.onchange=focus
 focus()
 return ()=>{kit.dispose();inner.dispose()}
}
