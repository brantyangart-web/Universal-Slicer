import * as T from 'three'
import {modelColors} from './model-colors.mjs'
import {TransformControls} from 'three/addons/controls/TransformControls.js'
import {pivotFrame} from './pivot.mjs'
import {source} from './plate.mjs'
import {indexedDisplay,inBox,pickPart} from './layout-display.mjs'

// Wrap a little light around the shadow side. Broad studio reflections
// and a cool rim mimic translucent resin without an extra render pass.
export function resin(color){
 const material=new T.MeshStandardMaterial({color,roughness:.30,metalness:0,side:T.DoubleSide})
 const threshold=material.userData.overhang={value:2}
 material.onBeforeCompile=shader=>{
  shader.uniforms.overhangThreshold=threshold
  shader.fragmentShader='uniform float overhangThreshold;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eyeDir = normalize(vViewPosition);
    float rim = pow(1.0-clamp(dot(normal,eyeDir),0.0,1.0),2.5);
    float wrap = smoothstep(-.8,.5,dot(normal,normalize(vec3(-.6,.7,.45))));
    vec3 refl = reflect(-eyeDir,normal);
    float panel = smoothstep(.56,.98,dot(refl,normalize(vec3(-.6,.8,.32))));
    float strip = smoothstep(.9,1.,dot(refl,normalize(vec3(.95,.22,-.15))));
    outgoingLight += diffuseColor.rgb * (vec3(.065,.058,.08) + rim * vec3(.28,.22,.34) * (.25 + wrap));
    outgoingLight += vec3(.23,.24,.27) * (panel*panel + .7*strip);
    // DoubleSide flips backface normals for lighting. Undo that flip so
    // orbiting, X-ray and layer cuts cannot change a face's slope.
    float down = dot(normal, -viewMatrix[2].xyz) * (gl_FrontFacing ? 1.0 : -1.0);
    if (down > 0.00001 && down + 0.000001 >= overhangThreshold) {
      vec3 tint = mix(vec3(1., .48, .035), vec3(1., .155, .012), smoothstep(.55, 1., down));
      float light = clamp(dot(outgoingLight, vec3(.25, .6, .15)), 0., 1.);
      outgoingLight = mix(outgoingLight, tint * (.65 + .45 * light), .90);
    }
    #include <opaque_fragment>
  `)
 }
 return material
}

// Uniform scale follows screen travel, independent of zoom and grab radius.
export function scaleDrag(x,y,dx,dy){
 const length=Math.hypot(dx,dy)
 const travel=length>6?(x*dx+y*dy)/length:(x-y)/Math.SQRT2
 return T.MathUtils.clamp(2**(travel/360),.001,100)
}

// Part buffers stay in file space. Selection and drags only change transforms.
export function placementControl(scene,camera,draw,actions){
 const gizmo=new TransformControls(camera),helper=gizmo.getHelper(),pivot=new T.Group(),others=new T.Group()
 scene.add(helper,pivot,others)
 let scaleStart
 gizmo.setSize(.86)
 // The glossy resin shader adds bright white reflections even to dark
 // colors. Keep those highlights only on the current selection.
 const selected=resin(0xe3c4ff)
 const idle=new T.MeshStandardMaterial({color:0x484454,emissive:0x13101c,roughness:.9,side:T.DoubleSide})
 selected.emissive.setHex(0x351654)
 selected.flatShading=idle.flatShading=true
 const palette=new Map()
 for(const [id,hex] of modelColors){
  const tint=new T.Color(hex)
  const bright=resin(tint.clone().lerp(new T.Color(0xffffff),.12))
  bright.emissive.copy(tint).multiplyScalar(.15)
  const dim=new T.MeshStandardMaterial({color:tint.clone().multiplyScalar(.16),emissive:tint.clone().multiplyScalar(.018),roughness:.87,side:T.DoubleSide})
  bright.flatShading=dim.flatShading=true
  palette.set(id,{bright,dim})
 }
 const materials=[{bright:selected,dim:idle},...palette.values()]
 function shade(mesh,i,active){
  const pair=palette.get(job.parts[i].colorTag)||materials[0]
  mesh.material=active?pair.bright:pair.dim
 }
 function recolor(i){
  if(mode&&items[i]){shade(items[i].mesh,i,picked.includes(i));draw()}
 }
 const inverse=new T.Matrix4(),origin=new T.Vector3(),box=new T.Box3()
 let job,model,mode,boxes=[],changed,configured=false,items=[],picked=[],marquee
 function load(j,m){
  if(m!==model){
   for(const {mesh} of items)mesh.geometry.dispose()
   items=[]
  }
  model=m;job=j;boxes=m.geometry.userData.boxes
  changed=false;configured=false
 }
 function create(){
  items=job.parts.map((p,i)=>{
   const full=new T.BufferGeometry()
   full.setAttribute('position',new T.BufferAttribute(source(job,p),3))
   full.computeBoundingBox()
   full.boundingSphere=full.boundingBox.getBoundingSphere(new T.Sphere())
   const mesh=new T.Mesh(indexedDisplay(full),idle)
   mesh.userData.owner=i;mesh.matrixAutoUpdate=false
   return {mesh,full}
  })
 }
 gizmo.addEventListener('change',draw)
 function set(next,visible){
  model.visible=visible&&!next
  const xray=document.getElementById('xray').classList.contains('on')
  for(const {bright,dim} of materials)for(const material of [bright,dim]){
   if(material.transparent!==xray){
    material.transparent=xray;material.opacity=xray?(material===bright?.42:.24):1
    material.depthWrite=!xray;material.needsUpdate=true
   }
  }
  if(configured&&next===mode&&!!(pivot.children.length)===!!(next&&visible))return
  gizmo.detach();pivot.clear();others.clear()
  mode=next;configured=true
  if(!next||!visible){draw();return}
  if(!items.length)create()
  picked=actions.layoutSelection()
  box.makeEmpty()
  for(const i of picked)box.union(boxes[i])
  box.getCenter(origin)
  const frame=next==='scale'?new T.Matrix4().setPosition(origin):pivotFrame(job.parts[job.active],origin)
  frame.decompose(pivot.position,pivot.quaternion,pivot.scale)
  origin.copy(pivot.position)
  inverse.copy(frame).invert()
  const part=job.parts[job.active]
  gizmo.setSpace(next!=='scale'&&(part.pivotLocal||part.pivotName)?'local':'world')
  for(const [i,{mesh}] of items.entries()){
   const active=picked.includes(i)
   shade(mesh,i,active)
   mesh.matrix.fromArray(job.parts[i].pose)
   if(active)mesh.matrix.premultiply(inverse)
   mesh.matrixWorldNeedsUpdate=true
   ;(active?pivot:others).add(mesh)
  }
  pivot.updateMatrixWorld(true);others.updateMatrixWorld(true)
  if(next!=='box'){gizmo.setMode(next);gizmo.attach(pivot)}
  draw()
 }
 function pointer(e){
  const b=e.target.getBoundingClientRect()
  return {x:(e.clientX-b.left)/b.width*2-1,y:1-2*(e.clientY-b.top)/b.height,button:e.button}
 }
 function down(e,ray,pickPost){
  if(!mode||!pivot.children.length)return
  const pt=pointer(e)
  if(gizmo.object){
   // After a cancelled scale or a selection change, input can arrive before
   // the next draw. Refresh the pickers as well as the drag plane.
   helper.updateMatrixWorld(true)
   gizmo.pointerHover(pt)
  }
  if(gizmo.object&&gizmo.axis&&!e.shiftKey&&!e.ctrlKey){
   helper.updateMatrixWorld(true);gizmo.pointerDown(pt)
   e.target.setPointerCapture(e.pointerId)
   if(mode==='scale'){
    const c=origin.clone().project(camera),b=e.target.getBoundingClientRect()
    scaleStart={x:e.clientX,y:e.clientY,dx:(pt.x-c.x)*b.width/2,dy:(c.y-pt.y)*b.height/2}
   }
   changed=false
   return
  }
  // Click on release so a box may start on top of a part.
  const el=document.createElement('div')
  el.className='modelMarquee'
  document.body.append(el)
  marquee={el,start:pt,end:pt,x:e.clientX,y:e.clientY,shift:e.shiftKey,ctrl:e.ctrlKey,ray:ray.ray.clone(),pickPost}
  e.target.setPointerCapture(e.pointerId)
 }
 function endBox(cancel){
  const {el,start:a,end:b,shift,ctrl,ray,pickPost,drag}=marquee
  el.remove();marquee=null
  draw()
  if(cancel)return
  const ids=[]
  if(drag){
   for(const {mesh} of items){
    if(inBox(mesh,camera,Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y)))ids.push(mesh.userData.owner)
   }
  }else{
   const h=pickPart(items,ray),post=pickPost()
   const owner=post&&(!h||post.distance<=h.distance+.01)?job.posts.find(p=>p.id===post.object.userData.id)?.owner:h?.object.userData.owner
   if(owner!=null)ids.push(owner)
  }
  actions.selectParts(ids,shift,ctrl,!!drag)
 }
 function delta(){
  pivot.updateMatrix()
  return pivot.matrix.clone().multiply(inverse)
 }
 function pose(){
  if(mode==='translate'){
   const result=job.pose.slice()
   for(let i=0;i<3;i++)result[12+i]+=pivot.position.getComponent(i)-origin.getComponent(i)
   return result
  }
  return delta().multiply(new T.Matrix4().fromArray(job.pose)).toArray()
 }
 function move(e){
  if(marquee){
   const {el,x,y}=marquee,w=Math.abs(e.clientX-x),h=Math.abs(e.clientY-y)
   if(!marquee.drag&&w+h<5)return
   marquee.drag=true;marquee.end=pointer(e)
   Object.assign(el.style,{left:Math.min(e.clientX,x)+'px',top:Math.min(e.clientY,y)+'px',width:w+'px',height:h+'px'})
   return
  }
  if(!gizmo.object)return
  if(!gizmo.dragging){if(!e.buttons)gizmo.pointerHover(pointer(e));return}
  if(mode!=='scale')gizmo.pointerMove({...pointer(e),button:-1})
  if(mode==='translate')pivot.position.z=origin.z+actions.layoutLift(pivot.position.z-origin.z)
  changed=true
  if(mode==='scale'){
   const {x,y,dx,dy}=scaleStart
   pivot.scale.setScalar(scaleDrag(e.clientX-x,e.clientY-y,dx,dy))
   draw()
   pivot.position.z=origin.z+(origin.z-box.min.z)*(pivot.scale.x-1)
   return (pivot.scale.x*100).toFixed(1)+'%'
  }
  return mode==='translate'?pivot.position.toArray().map(n=>n.toFixed(2)).join('   ')+' mm':
    'Rotation   '+pivot.rotation.toArray().slice(0,3).map(n=>(n*180/Math.PI).toFixed(1)+'°').join('   ')
 }
 function finish(cancel=false){
  if(marquee)return endBox(cancel)
  if(!gizmo.dragging)return
  gizmo.pointerUp(null)
  if(!changed)return
  if(cancel){actions.cancelLayout();return}
  if(mode==='scale')actions.scaleSelection(pivot.scale.x)
  else actions.place(pose())
 }
 return {surfaces:()=>items.map(item=>item.mesh),pose,load,set,down,move,finish,recolor,modelAt:ray=>pickPart(items,ray)?.object.userData.owner,dragging:()=>gizmo.dragging||!!marquee,box:(i=job.active)=>boxes[i]}
}

export function jointHandle(clip,lower=false){
 const root=new T.Group()
 const blue=new T.MeshBasicMaterial({color:lower?0x38ceff:0x358dff,clippingPlanes:[clip],depthTest:false,depthWrite:false,transparent:true})
 const gold=new T.MeshPhongMaterial({color:0xffbf24,emissive:0x563300,shininess:32,transparent:true,opacity:.8,clippingPlanes:[clip],depthTest:false,depthWrite:false})
 function add(key,geom,material,x,y){
  const m=new T.Mesh(geom,material)
  m.position.set(x,y,0);m.renderOrder=8;m.userData.key=key;root.add(m)
 }
 add(lower?'low':'xy',new T.SphereGeometry(17,32,20),gold,0,0)
 const key=lower?'lowerZ':'z',sign=lower?-1:1
 add(key,new T.CylinderGeometry(3.5,3.5,36,16),blue,sign*28,sign*12)
 add(key,new T.ConeGeometry(9,18,20).rotateZ(lower?Math.PI:0),blue,sign*28,sign*39)
 return root
}
