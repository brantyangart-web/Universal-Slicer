import {drillSurface} from './drill-surface.mjs'
import * as T from 'three'
import {drillPath} from './drill-path.mjs'
import {closedVoids} from './interior.mjs'
import {tr} from './check-panel.mjs'

export function drillLegend(){
 return '<div class="boreKey"><span>'+tr('Shell','外壁')+'</span><span>'+tr('Chamber','内壁')+'</span><span>'+tr('Cutter','钻孔柱')+'</span></div>'
}
export function drillLabel(p,detail=false){
 if(!p)return tr('Hover over an outside face','请将鼠标悬停在外表面')
 const status={
  open:tr('Reaches chamber','通至空腔'),partial:tr('Partial opening · check rim','部分打通 · 检查孔缘'),
  blind:tr('Stops in wall','未打通壁面'),far:tr('Hits far wall','碰到对侧壁'),
  outside:tr('Exits outside · no chamber','通至外侧 · 未找到空腔'),
  through:tr('Through part · no chamber','贯穿部件 · 未找到空腔'),
  unknown:tr('Unverified gap','间隙未确认'),unconfirmed:tr('Opening unconfirmed','未确认打通')
 }
 const wall=detail&&p.thickness?tr('Wall ','壁厚 ')+p.thickness.toFixed(2)+' mm · ':''
 return (p.depth?tr('Depth ','深度 '):tr('Auto ','自动 '))+p.reach.toFixed(2)+' mm · '+wall+status[p.status]
}
// The same 48-sided cylinder and plate-space frame as the subtraction.
// Keep the three rings independent of length and make the inner end visible
// even when the chamber or another face is between it and the camera.
export function cutterKit(){
 const tube=new T.CylinderGeometry(1,1,1,48,1,false).rotateX(Math.PI/2).translate(0,0,.5)
 const rim=new T.RingGeometry(.92,1.04,48)
 const lines=new T.BufferGeometry().setFromPoints(Array.from({length:8},(_,i)=>[0,1].map(z=>new T.Vector3(Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4),z))).flat())
 const mats=[]
 function paint(color,opacity=1,wire=false){
  const opt={color,opacity,transparent:true,depthTest:false,depthWrite:false}
  const m=wire?new T.LineBasicMaterial(opt):new T.MeshBasicMaterial({...opt,side:T.DoubleSide})
  mats.push(m);return m
 }
 const gold=paint(0xffbd2e,.42),edge=paint(0xffdf80,.8,true),lip=paint(0xffca44),entry=paint(0xffffff),ok=paint(0xbdff50),warn=paint(0xff445d)
 function create(){
  const root=new T.Group(),end=new T.Mesh(rim,ok),mouth=new T.Mesh(rim,entry)
  root.add(new T.Mesh(tube,gold),new T.LineSegments(lines,edge),new T.Mesh(rim,lip),mouth,end)
  root.children.forEach((m,i)=>m.renderOrder=20+i)
  end.position.z=1
  root.matrixAutoUpdate=false
  root.setPath=(p,pose)=>{
   root.matrix.fromArray(p.transform)
   if(pose)root.matrix.premultiply(new T.Matrix4().fromArray(pose))
   root.matrix.scale(new T.Vector3(p.diameter*.5,p.diameter*.5,p.length))
   root.matrixWorldNeedsUpdate=true
   end.material=p.status==='open'?ok:warn
   mouth.position.z=p.lead/p.length
  }
  return root
 }
 return {create,dispose(){for(const obj of [tube,rim,lines,...mats])obj.dispose()}}
}

// Keep the active mesh and BVH as the only source of surface hits in
// both modes. Build the translucent inner/outer ranges only on request.
export function drillView(scene,model,part,clip,$,draw){
 const g=model.geometry,original=model.material,n=g.attributes.position.count/3
 const saved=part?.shellInfo?.innerFaces
 let inside,innerCount=0
 if(saved&&saved<n){inside=i=>i>=n-saved;innerCount=saved}
 else{
  const test=closedVoids(g,0,n)
  for(let i=0;i<n;i++)if(test(i))innerCount++
  if(innerCount)inside=test
 }
 const surface=drillSurface(clip),group=new T.Group(),kit=cutterKit(),cursor=kit.create()
 const helper=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:false})
 scene.add(group);group.add(cursor);cursor.visible=false
 const shells=[],placed=[]
 function makeXray(){
  const boundary=3*(n-innerCount)
  let indices
  if(inside&&!saved){
   indices=new T.BufferAttribute(new Uint32Array(n*3),1)
   let front=0,back=boundary
   for(let i=0;i<n;i++){
    const internal=inside(i),k=internal?back:front
    for(let j=0;j<3;j++)indices.array[k+j]=3*i+j
    if(internal)back+=3
    else front+=3
   }
  }
  for(const interior of inside?[false,true]:[false]){
   const geo=new T.BufferGeometry()
   for(const name of ['position','normal'])geo.setAttribute(name,new T.BufferAttribute(g.attributes[name].array,3))
   if(indices)geo.setIndex(indices)
   geo.setDrawRange(interior?boundary:0,interior?3*innerCount:boundary)
   const mat=new T.MeshStandardMaterial({
    color:interior?0x23c7d4:0xdbcaff,roughness:.42,side:interior?T.BackSide:T.FrontSide,
    transparent:true,opacity:interior?.76:.58,depthWrite:interior,clippingPlanes:[clip]
   })
   const m=new T.Mesh(geo,mat)
   m.renderOrder=interior?5:6
   shells.push(m);group.add(m)
  }
 }
 const top=$('xray'),previous=top.classList.contains('on')
 let xray=false,list=[],selected=-1,last,scheduled=0,pending
 function visibility(){group.visible=xray&&model.visible}
 function mode(on){
  xray=on
  if(on&&!shells.length)makeXray()
  model.material=on?helper:surface.material
  visibility()
  top.classList.toggle('on',on)
  top.title=tr('X-ray drill path','透视查看钻孔路径')
  $('boreXray').checked=on
  $('boreXrayKey').hidden=!on
  $('boreXrayKey').querySelector('.boreKey').children[1].hidden=!inside
  leave()
 }
 function report(p,reason){
  const el=$('boreReadout')
  if(!el)return
  const status=reason?'invalid':p?.status||'idle'
  if(el.dataset.status!==status)el.dataset.status=status
  const label=reason||drillLabel(p,true)
  if(el.textContent!==label)el.textContent=label
 }
 function path(h){return drillPath(g,h,inside)}
 function leave(){
  cancelAnimationFrame(scheduled);scheduled=0
  cursor.visible=false;surface.hover();report(last);draw()
 }
 function hover(h,i){
  pending={h,i}
  if(scheduled)return
  scheduled=requestAnimationFrame(()=>{
   scheduled=0
   cursor.visible=false
   try{
    if(pending.i>=0){
     surface.hover(null,pending.i)
     report(list[pending.i].path)
    }else{
     const p=path(pending.h)
     surface.hover(p)
     if(xray){cursor.setPath(p);cursor.visible=true}
     report(p)
    }
   }catch(e){surface.hover();report(null,tr(e.message,'未找到出口，请更换孔位或指定深度。'))}
   draw()
  })
 }
 function markerAt(hit,cast,pixel){
  if(!model.visible)return -1
  const i=surface.markerAt(hit,pixel)
  if(i>=0||!xray)return i
  const pick=cast.intersectObjects(placed.map(m=>m.children[0]),false)[0]
  return pick?pick.object.userData.index:-1
 }
 function update(holes,editing){
  list=holes;selected=editing
  while(placed.length>list.length)placed.pop().removeFromParent()
  for(const [i,h] of list.entries()){
   if(!placed[i]){
    const guide=kit.create()
    guide.children[0].userData.index=i
    placed[i]=guide;group.add(guide)
   }
   placed[i].setPath(h.path)
   placed[i].children[3].scale.setScalar(i===selected?1.18:1)
   placed[i].updateMatrixWorld(true)
  }
  surface.update(list,selected)
  last=(list[selected]||list.at(-1))?.path
  $('boreXray').onchange=e=>mode(e.target.checked)
  mode(xray)
 }
 function move(hit){
  const old=list[selected]
  if(!old)return
  let h
  if(hit){
   const next={...old,point:hit.point.toArray(),normal:hit.face.normal.toArray()}
   try{next.path=path(next);h=next}catch{}
  }
  const p=(h||old).path
  surface.set(selected,p);placed[selected].setPath(p)
  report(p,h?null:tr('Release to restore the previous position','松开鼠标恢复原位置'))
  draw()
  return h
 }
 return {hover,leave,update,move,markerAt,path,visibility,toggle:()=>mode(!xray),dispose(){
  cancelAnimationFrame(scheduled);group.removeFromParent()
  top.classList.toggle('on',previous)
  top.title=tr('See supports through the model','透视查看模型内部的支撑')
  model.material=original;surface.material.dispose();helper.dispose();kit.dispose()
  for(const m of shells){m.geometry.dispose();m.material.dispose()}
 }}
}
