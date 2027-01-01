import {stickSections} from './solids.mjs'
import * as T from 'three'
import {connectorMesh,postShapes,braceShapes,relation} from './geometry.mjs'
import {movedPosts} from './plate.mjs'
import {shiftForest} from './fdm-mesh.mjs'

// Most drags are planar. Move the existing meshes without touching their
// position buffers. A lift or tilt changes lengths, so draw the same analytic
// joints in reusable batches and leave the printable meshes alone until drop.
const sides=12,ring=Array.from({length:sides},(_,i)=>[Math.cos(2*Math.PI*i/sides),Math.sin(2*Math.PI*i/sides)])
const ball=new T.SphereGeometry(1,12,8)
function batch(parent,material){
 const mat=material.clone()
 mat.flatShading=true
 const mesh=new T.Mesh(new T.BufferGeometry(),mat)
 mesh.frustumCulled=false
 parent.add(mesh)
 let vertices,indices,v=0,k=0
 function draw(shapes){
  v=k=0
  let count=0,size=0
  for(const s of shapes){
   if(s.rows){
    s.tris=connectorMesh(s.connector);count+=s.tris.length/3;size+=s.tris.length/3
   }else if(s.radius){
    count+=ball.attributes.position.count;size+=ball.index.count
   }else{count+=sides*2;size+=(4*sides-4)*3}
  }
  if(!vertices||count>vertices.count||size>indices.count){
   mesh.geometry.dispose()
   mesh.geometry=new T.BufferGeometry()
   vertices=new T.BufferAttribute(new Float32Array(Math.ceil(count*1.25)*3),3).setUsage(T.DynamicDrawUsage)
   indices=new T.BufferAttribute(new Uint32Array(Math.ceil(size*1.25)),1).setUsage(T.DynamicDrawUsage)
   mesh.geometry.setAttribute('position',vertices);mesh.geometry.setIndex(indices)
  }
  for(const s of shapes){
   const start=v,{a,b,u,v:axis,r0,r1,radius}=s
   if(s.rows){
    vertices.array.set(s.tris,v*3)
    for(let i=0;i<s.tris.length;i+=3)indices.array[k++]=v++
   }else if(radius){
    const pos=ball.attributes.position
    for(let i=0;i<pos.count;i++)vertices.setXYZ(v++,a.x+pos.getX(i)*radius,a.y+pos.getY(i)*radius,a.z+pos.getZ(i)*radius)
    for(const i of ball.index.array)indices.array[k++]=start+i
   }else{
    for(let i=0;i<sides;i++){
     const [x,y]=ring[i],dx=u.x*x+axis.x*y,dy=u.y*x+axis.y*y,dz=u.z*x+axis.z*y
     vertices.setXYZ(v++,a.x+r0*dx,a.y+r0*dy,a.z+r0*dz)
     vertices.setXYZ(v++,b.x+r1*dx,b.y+r1*dy,b.z+r1*dz)
     const lo=start+2*i,next=start+2*((i+1)%sides)
     tri(lo,next,next+1);tri(lo,next+1,lo+1)
     if(i&&next!==start){tri(start,next,lo);tri(start+1,lo+1,next+1)}
    }
   }
  }
  mesh.geometry.setDrawRange(0,k)
  vertices.needsUpdate=indices.needsUpdate=true
  mesh.visible=!!k
 }
 function tri(a,b,c){indices.array[k++]=a;indices.array[k++]=b;indices.array[k++]=c}
 return {mesh,draw,dispose(){mesh.removeFromParent();mesh.geometry.dispose();mat.dispose()}}
}
function transform(mesh,delta){
 mesh.matrixAutoUpdate=false
 mesh.matrix.copy(delta);mesh.matrixWorldNeedsUpdate=true
}
export function placementPreview(j,group,meshes,pad,tree,spots){
 const posts=j.posts.filter(p=>p.owner===j.active)
 const originals=posts.map(p=>meshes.get(p.id)).filter(m=>m?.visible)
 const batches=new Map()
 const markers=spots.children.filter(m=>m.userData.owner===j.active)
 let pins,lastLift=0
 function liftTree(dz){
  if(lastLift===dz)return
  // forestMesh is cached for slicing and export. Never write into its array.
  const g=tree.geometry
  if(!pins){
   const src=g.attributes.position
   pins=[]
   for(let i=0;i<src.count;i++)if(src.getZ(i)<=.64001)pins.push([i,src.getZ(i)])
   g.dispose()
   g.setAttribute('position',src.clone().setUsage(T.DynamicDrawUsage))
  }
  const pos=g.attributes.position
  for(const [i,z] of pins)pos.setZ(i,z-dz)
  pos.needsUpdate=true;tree.frustumCulled=false;lastLift=dz
 }
 function draw(delta,mode){
  if(mode==='scale'){
   for(const m of [...originals,...markers,pad,tree])if(m)m.visible=false
   return
  }
  const e=delta.elements,planar=Math.abs(e[10]-1)<1e-9,rigid=planar&&Math.abs(e[14])<1e-8
  for(const m of markers)m.position.copy(m.userData.point).applyMatrix4(delta)
  if(pad){
   if(planar){transform(pad,delta);pad.matrix.elements[14]=0}
   else transform(pad,new T.Matrix4())
  }
  if(tree){
   transform(tree,delta)
   liftTree(mode==='translate'?e[14]:0)
  }
  if(!group.visible||!originals.length)return
  for(const m of originals){
   m.visible=rigid
   if(rigid)transform(m,delta)
  }
  if(rigid){for(const b of batches.values())b.mesh.visible=false;return}
  const local={...j,posts}
  if(tree&&planar&&posts.some(p=>p.tipLink?.kind==='Tree'||p.rootLink?.kind==='Tree')){
   try{local.forest=shiftForest(j.forest,e[12],e[13],e[14],Math.atan2(e[1],e[0]))}
   catch{} // Invalid low placements are rejected on release.
  }
  const links=relation({posts:movedPosts(local,delta)})
  const groups=new Map()
  for(const m of originals){
   const p=links.byId.get(m.userData.id)
   if(!groups.has(m.material))groups.set(m.material,[])
   const shapes=postShapes(local,p,links)
   if(shapes[0]?.rows)groups.get(m.material).push({rows:shapes[0].rows,connector:shapes})
   else groups.get(m.material).push(...shapes.flatMap(stickSections),...braceShapes(local,p,links))
  }
  for(const [material,shapes] of groups){
   if(!batches.has(material))batches.set(material,batch(group,material))
   batches.get(material).draw(shapes)
  }
 }
 return {draw,dispose(){for(const b of batches.values())b.dispose()}}
}
