import * as T from 'three'

// An instanced pass shows the patch. Separate sprites distinguish proposed
// rim and interior contacts without touching the printable support meshes.
export function paintView(scene,clip,draw){
 const z=new T.Vector3(0,0,1),pose=new T.Object3D()
 const ring=new T.Mesh(new T.RingGeometry(.975,1,80),new T.MeshBasicMaterial({
  side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true}))
 ring.renderOrder=8;ring.visible=false
 const material=new T.MeshBasicMaterial({color:0x33e6d4,opacity:.58,transparent:true,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,clippingPlanes:[clip],depthWrite:false})
 const disc=new T.CircleGeometry(1,8)
 let patch
 function markers(rim){
  const dot=document.createElement('canvas');dot.width=dot.height=32
  const ctx=dot.getContext('2d')
  if(rim){
   ctx.moveTo(16,2);ctx.lineTo(30,16);ctx.lineTo(16,30);ctx.lineTo(2,16);ctx.closePath()
  }else ctx.arc(16,16,14,0,Math.PI*2)
  ctx.fillStyle=rim?'#ffce44':'#e5d5ff';ctx.fill()
  ctx.strokeStyle=rim?'#3b1d0c':'#38205b';ctx.lineWidth=4;ctx.lineJoin='round';ctx.stroke()
  const map=new T.CanvasTexture(dot);map.colorSpace=T.SRGBColorSpace
  const pins=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
   map,transparent:true,depthWrite:false,sizeAttenuation:false,size:rim?13:10,clippingPlanes:[clip]}))
  // Keep the whole point visible on a sloping face.
  pins.material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n gl_Position.z -= 0.00001 * gl_Position.w;')
  }
  pins.visible=false;pins.renderOrder=7
  scene.add(pins)
  return pins
 }
 const edge=markers(true),inside=markers(false)
 scene.add(ring)
 function cursor(hit,brush,allowed,erase){
  ring.visible=!!hit
  if(hit){
   ring.position.copy(hit.point)
   ring.quaternion.setFromUnitVectors(z,hit.face.normal)
   ring.scale.setScalar(brush.diameter/2)
   ring.material.color.setHex(!allowed?0xff485d:erase?0xff9a56:0xbffb64)
  }
  draw()
 }
 function update(cells=[],tips=[],rimCount=0){
  if(!cells.length)ring.visible=false
  if(cells.length&&(!patch||patch.instanceMatrix.count<cells.length)){
   if(patch){scene.remove(patch);patch.dispose()}
   patch=new T.InstancedMesh(disc,material,Math.max(512,2*cells.length))
   patch.frustumCulled=false;patch.renderOrder=6;scene.add(patch)
  }
  if(patch){
   patch.count=cells.length
   for(const [i,c] of cells.entries()){
    pose.position.copy(c.point)
    pose.quaternion.setFromUnitVectors(z,c.normal)
    pose.scale.setScalar(c.step*.56);pose.updateMatrix()
    patch.setMatrixAt(i,pose.matrix)
   }
   patch.instanceMatrix.needsUpdate=true
  }
  for(const [pins,points] of [[edge,tips.slice(0,rimCount)],[inside,tips.slice(rimCount)]]){
   pins.visible=!!points.length
   pins.geometry.dispose()
   pins.geometry=new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p)))
  }
  draw()
 }
 function cut(on){material.depthTest=edge.material.depthTest=inside.material.depthTest=!on}
 return {cursor,update,cut}
}
