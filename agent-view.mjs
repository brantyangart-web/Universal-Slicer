// Isolated 3D preview. Render only the chosen part to an app-owned canvas.
// No desktop capture, UI chrome, paths, other parts or user camera changes.
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {meshGeometry,postMesh,relation,rafts,join,vec} from './geometry.mjs'
const angles={iso:[.62,-1,.47],front:[0,-1,0],back:[0,1,0],left:[-1,0,0],right:[1,0,0],top:[0,0,1],bottom:[0,0,-1],below:[.5,-1,-.8]}
export function agentView(raw){
 const renderer=new T.WebGLRenderer({antialias:true}),canvas=renderer.domElement
 renderer.setSize(960,800,false)
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,50000)
 scene.background=new T.Color(0x171320)
 const light=new T.DirectionalLight(0xffffff,2.1)
 light.position.set(4,-6,8)
 const fill=new T.DirectionalLight(0xe4ddff,1.6)
 fill.position.set(-3,2,-5)
 scene.add(light,fill,new T.HemisphereLight(0xf6eeff,0xaeb4d8,1.3))
 const materials=[0xaeaab5,0x9eda57,0xffba35,0x7362ac].map(color=>new T.MeshStandardMaterial({color,roughness:.42,side:T.DoubleSide}))
 function mesh(a,i){
  const g=meshGeometry(a);g.computeVertexNormals()
  return new T.Mesh(g,materials[i])
 }
 const model=mesh(raw,0),supports=new T.Group()
 scene.add(model,supports)
 const bounds=model.geometry.boundingBox.clone()
 bounds.min.z=Math.min(0,bounds.min.z)
 function aim(c,angle,id,job){
  if(!Object.hasOwn(angles,angle))throw Error('Choose a supported camera angle.')
  const box=bounds.clone()
  if(id!==undefined){
   const post=job.posts.find(p=>p.id===id)
   const pt=id<0&&job.forest?.tips[-id-1]?.p
   if(!post&&!pt)throw Error('Support ID missing from this layout.')
   const tip=vec(post?.tip||pt)
   box.setFromCenterAndSize(tip,new T.Vector3(5,5,5))
   if(post)box.expandByPoint(vec(post.high))
  }
  const target=box.getCenter(new T.Vector3()),r=Math.max(2,box.getSize(new T.Vector3()).length()*.55)
  c.up.set(0,0,1)
  if(angle==='top'||angle==='bottom')c.up.set(0,1,0)
  c.position.copy(target).addScaledVector(vec(angles[angle]).normalize(),Math.max(100,4*r))
  c.left=-r*1.2;c.right=r*1.2;c.top=r;c.bottom=-r
  c.lookAt(target);c.updateProjectionMatrix()
  return target
 }
 const target=aim(cam,'iso')
 const orbit=new OrbitControls(cam,canvas)
 orbit.target.copy(target)
 orbit.mouseButtons.MIDDLE=T.MOUSE.ROTATE
 orbit.update()
 const draw=()=>renderer.render(scene,cam)
 orbit.addEventListener('change',draw)
 function clear(group){
  for(const m of group.children)m.geometry.dispose()
  group.clear()
 }
 function populate(group,job,other,noRaft=false){
  const links=relation(job),normal=[],changed=[]
  const previous=new Map((other?.posts||[]).map(p=>[p.id,p]))
  for(const p of job.posts){
   const differs=other&&JSON.stringify(previous.get(p.id))!==JSON.stringify(p)
   ;(differs?changed:normal).push(postMesh(job,p,links))
  }
  for(const [i,list] of [[1,normal],[2,changed],[3,rafts(noRaft?{...job,raft:null}:job)]])if(list.length)group.add(mesh(join(list),i))
 }
 function fitModel(){
  // Fit the projected vertices to the actual dialog, including tilted bases.
  const {width,height}=canvas.getBoundingClientRect()
  if(width&&height){
   const scale=Math.min(2,Math.max(1,window.devicePixelRatio),2048/Math.max(width,height))
   renderer.setSize(Math.round(width*scale),Math.round(height*scale),false)
   cam.left=-cam.top*width/height;cam.right=-cam.left
  }
  cam.updateMatrixWorld()
  const m=cam.matrixWorldInverse.elements
  let x=Infinity,y=x,X=-x,Y=-x
  for(let i=0;i<raw.length;i+=3){
   const u=raw[i]*m[0]+raw[i+1]*m[4]+raw[i+2]*m[8]+m[12]
   const v=raw[i]*m[1]+raw[i+1]*m[5]+raw[i+2]*m[9]+m[13]
   x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v)
  }
  const shift=new T.Vector3((x+X)*.5,(y+Y)*.5,0).applyQuaternion(cam.quaternion)
  cam.position.add(shift);orbit.target.add(shift);orbit.update()
  cam.zoom=.80*Math.min((cam.right-cam.left)/(X-x),(cam.top-cam.bottom)/(Y-y))
  cam.updateProjectionMatrix()
 }
 let displayed=null
 return {canvas,decimation(indices,wire){
  if(displayed!==indices){
   model.geometry.dispose()
   model.geometry.setIndex(indices?new T.BufferAttribute(indices,1):null)
   displayed=indices
  }
  materials[0].wireframe=wire
  if(!materials[0].flatShading){
   materials[0].flatShading=true;materials[0].needsUpdate=true
   fitModel()
  }
  draw()
 },inspectMesh(){
  fitModel()
  model.geometry.computeBoundingSphere()
  return {scene,model,cam,orbit,draw,renderer}
 },meshReview(removed,focus=false){
  if(!removed?.length)fitModel()
  if(removed?.length){
   materials[2].color.setHex(0xff6538)
   const extra=mesh(removed,2)
   supports.add(extra)
   bounds.union(extra.geometry.boundingBox)
   orbit.target.copy(aim(cam,focus?'below':'iso'));orbit.update()
   if(focus){
    const box=extra.geometry.boundingBox,center=box.getCenter(new T.Vector3())
    cam.position.add(center.clone().sub(orbit.target))
    orbit.target.copy(center)
    cam.zoom=cam.top/Math.max(.6,box.getSize(new T.Vector3()).length())
    cam.updateProjectionMatrix();orbit.update()
   }
  }
  draw()
 },section(percent){
  const z=model.geometry.boundingBox.min.z+percent*(model.geometry.boundingBox.max.z-model.geometry.boundingBox.min.z)/100
  renderer.clippingPlanes=percent>=100?[]:[new T.Plane(new T.Vector3(0,0,-1),z)]
  draw()
 },show(job,other){
  clear(supports);populate(supports,job,other);draw()
 },capture(job,{angle='iso',id}){
  const c=cam.clone(),group=new T.Group()
  aim(c,angle,id,job)
  supports.visible=false;scene.add(group)
  try{
   populate(group,job,null,id!==undefined||angle==='bottom'||angle==='below');renderer.render(scene,c)
   return canvas.toDataURL('image/png').split(',')[1]
  }finally{
   clear(group);scene.remove(group);supports.visible=true;draw()
  }
 },dispose(){
  orbit.dispose();clear(supports);model.geometry.dispose()
  materials.forEach(m=>m.dispose())
  renderer.dispose();renderer.forceContextLoss();canvas.remove()
 }}
}
