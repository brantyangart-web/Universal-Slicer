import * as T from 'three'
import {agentView} from './agent-view.mjs'
import {world} from './geometry.mjs'
import {source} from './plate.mjs'
import {alignedPose} from './pivot.mjs'

// A double-sided pick may have reversed winding. Check the actual extent
// on both sides of the clicked plane before deciding which side faces out.
function bedNormal(raw,pose,hit){
 const normal=hit.face.normal.clone().normalize()
 const check=n=>{
  const local=n.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(new T.Matrix4().fromArray(pose)).transpose())
  const d=n.x*pose[12]+n.y*pose[13]+n.z*pose[14]-n.dot(hit.point)
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<raw.length;i+=3){
   const h=local.x*raw[i]+local.y*raw[i+1]+local.z*raw[i+2]+d
   lo=Math.min(lo,h);hi=Math.max(hi,h)
  }
  return hi<=-lo?{n,below:hi}:{n:n.negate(),below:-lo}
 }
 let best=check(normal)
 // A small decimated triangle can be tilted relative to a large base.
 // Average aligned nearby triangles by area, accepting only a better fit.
 if(best.below>.001){
  const matrix=new T.Matrix4().fromArray(pose),sum=new T.Vector3()
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(let i=0;i<raw.length;i+=9){
   a.fromArray(raw,i).applyMatrix4(matrix).sub(hit.point)
   b.fromArray(raw,i+3).applyMatrix4(matrix).sub(hit.point)
   c.fromArray(raw,i+6).applyMatrix4(matrix).sub(hit.point)
   if(Math.max(Math.abs(normal.dot(a)),Math.abs(normal.dot(b)),Math.abs(normal.dot(c)))>.25)continue
   const face=b.sub(a).cross(c.sub(a)),dot=face.dot(normal)
   if(Math.abs(dot)>.998*face.length())sum.addScaledVector(face,Math.sign(dot))
  }
  if(sum.lengthSq()>1e-14){
   const fit=check(sum.normalize())
   if(fit.below<best.below)best=fit
  }
 }
 if(best.below>.05)throw Error(globalThis.document?.documentElement.lang==='zh-CN'?'模型低于此面 '+best.below.toFixed(2)+' mm。请选择外侧平面。':'Mesh extends '+best.below.toFixed(2)+' mm below this face. Pick an outer flat face.')
 return best.n
}
export function bedPose(j,hit){
 const raw=source(j,j.parts[j.active])
 let pose=j.pose.slice()
 if(hit){
  const z=bedNormal(raw,j.pose,hit)
  const frame=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),z)).setPosition(hit.point)
  pose=alignedPose(j,[j.active],frame)
  const delta=new T.Matrix4().fromArray(pose).multiply(new T.Matrix4().fromArray(j.pose).invert())
  // Keep the model center in the same XY neighborhood when flipping.
  const center=new T.Box3().setFromArray(raw).getCenter(new T.Vector3()).applyMatrix4(new T.Matrix4().fromArray(j.pose))
  const turned=center.clone().applyMatrix4(delta)
  pose[12]+=center.x-turned.x;pose[13]+=center.y-turned.y
  // Drop by the true lowest vertex even for a slightly uneven base.
 }
 let bottom=Infinity
 for(let i=0;i<raw.length;i+=3)bottom=Math.min(bottom,raw[i]*pose[2]+raw[i+1]*pose[6]+raw[i+2]*pose[10]+pose[14])
 pose[14]-=bottom
 return pose
}
export async function chooseBedFace($,ask,j){
 const viewer=agentView(world(source(j,j.parts[j.active]),j.pose))
 const dialog=$('dialog'),ok=$('confirm')
 dialog.classList.add('splitReview')
 const prompt=ask('Lay on face','Click a flat face to put it on the plate. Middle drag to orbit, right drag to pan, wheel to zoom.','Lay flat')
 ok.disabled=true
 let pose
 try{
  $('dialogContent').insertAdjacentHTML('beforeend','<div id="splitCanvas"></div><p class="hint" id="bedHint"></p>')
  $('splitCanvas').append(viewer.canvas)
  const {model,draw,cam}=viewer.inspectMesh()
  const plane={value:new T.Vector4(0,0,0,1)}
  model.material.onBeforeCompile=s=>{
   s.uniforms.bedPlane=plane
   s.vertexShader='uniform vec4 bedPlane; varying float bedDistance;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbedDistance=dot(bedPlane,vec4(position,1.));')
   s.fragmentShader='varying float bedDistance;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nif(abs(bedDistance)<.05)diffuseColor.rgb=vec3(.36,.96,.10);')
  }
  model.material.needsUpdate=true
  viewer.canvas.addEventListener('pointerdown',e=>{
   if(e.button)return
   e.stopImmediatePropagation()
   const b=viewer.canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam)
   const hit=ray.intersectObject(model,false)[0]
   if(!hit)return
   try{
    pose=bedPose(j,hit)
    const delta=new T.Matrix4().fromArray(pose).multiply(new T.Matrix4().fromArray(j.pose).invert())
    const n=new T.Vector3(0,0,-1).transformDirection(delta.invert())
    plane.value.set(n.x,n.y,n.z,-n.dot(hit.point))
    $('bedHint').textContent='Green marks the face that will rest on the plate.'
   }catch(err){pose=null;plane.value.set(0,0,0,1);$('bedHint').textContent=err.message}
   ok.disabled=!pose;draw()
  },true)
  draw()
  if(await prompt)return pose
 }finally{ok.disabled=false;viewer.dispose();dialog.classList.remove('splitReview')}
}
