import {MeshoptSimplifier as opt} from 'meshoptimizer/simplifier'
import {Box3,BufferGeometry,BufferAttribute,Vector3,Ray,DoubleSide,Matrix4} from 'three'
import {MeshBVH,ExtendedTriangle} from 'three-mesh-bvh'

// Compact exact STL positions so all copies of a modified vertex move together.
export async function analyzeThin(raw,{pose,layer,width,layers},progress=()=>{}){
 if(!(layer>0&&width>0&&layers>=1))throw Error('Invalid thin feature settings.')
 await opt.ready
 const ids=opt.generatePositionRemap(raw,3)
 const [map,n]=opt.compactMesh(ids),xyz=new Float32Array(n*3)
 for(let i=0;i<map.length;i++)if(map[i]<n){
  const a=map[i]*3
  for(let k=0;k<3;k++)xyz[a+k]=raw[i*3+k]
 }
 // Count unpaired oriented edges without requiring a solid. This also
 // catches inconsistent face directions that can spoil a thickness ray.
 const edges=new Map()
 for(let i=0;i<ids.length;i++){
  const a=ids[i],b=ids[i-i%3+(i+1)%3],key=Math.min(a,b)*n+Math.max(a,b)
  const balance=(edges.get(key)||0)+(a<b?1:-1)
  if(balance===0)edges.delete(key)
  else edges.set(key,balance)
 }
 const unmatched=edges.size
 edges.clear()
 const geo=new BufferGeometry()
 geo.setAttribute('position',new BufferAttribute(xyz,3))
 geo.setIndex(new BufferAttribute(ids,1))
 geo.computeVertexNormals()
 const normals=geo.attributes.normal.array
 const bvh=new MeshBVH(geo,{indirect:true,maxLeafTris:10})
 progress(.15)
 const first=new Int32Array(n).fill(-1),next=new Int32Array(ids.length)
 for(let i=0;i<ids.length;i++){next[i]=first[ids[i]];first[ids[i]]=i}
 const depth=new Float32Array(n).fill(Infinity),pair=new Int32Array(n).fill(-1)
 const ray=new Ray(),origin=ray.origin,dir=ray.direction
 const a=new Vector3(),b=new Vector3(),c=new Vector3()
 // Sample from face interiors to avoid grazing a vertex's own triangle fan.
 // Reject same-facing walls and exits through adjacent, nearly parallel faces.
 for(let i=0;i<ids.length;i+=3){
  if(i%30000===0)progress(.15+.75*i/ids.length)
  a.fromArray(xyz,3*ids[i]);b.fromArray(xyz,3*ids[i+1]);c.fromArray(xyz,3*ids[i+2])
  origin.copy(a).add(b).add(c).multiplyScalar(1/3)
  dir.crossVectors(b.sub(a),c.sub(a)).normalize().negate()
  const hit=bvh.raycastFirst(ray,DoubleSide,.0001,width)
  if(!hit||hit.face.normal.dot(dir)<.25)continue
  const d=hit.distance
  for(let k=0;k<3;k++){
   const u=ids[i+k],v=ids[hit.faceIndex*3+k]
   if(d<depth[u]){depth[u]=d;pair[u]=hit.faceIndex*3}
   if(d<depth[v]){depth[v]=d;pair[v]=i}
  }
 }
 progress(.92)
 const region=new Int32Array(n).fill(-1),queue=new Uint32Array(n),regions=[]
 const m=new Matrix4().fromArray(pose)
 for(let i=0;i<n;i++){
  if(!Number.isFinite(depth[i])||region[i]!==-1)continue
  let count=1,low=Infinity,high=-Infinity,min=Infinity
  queue[0]=i;region[i]=-2
  const add=v=>{
   if(region[v]===-1&&Number.isFinite(depth[v])){region[v]=-2;queue[count++]=v}
  }
  for(let k=0;k<count;k++){
   const v=queue[k]
   const z=a.fromArray(xyz,v*3).applyMatrix4(m).z
   low=Math.min(low,z);high=Math.max(high,z);min=Math.min(min,depth[v])
   for(let p=first[v];p>=0;p=next[p]){
    const start=p-p%3
    add(ids[start+(p+1)%3]);add(ids[start+(p+2)%3])
   }
   const j=pair[v]
   if(j>=0){add(ids[j]);add(ids[j+1]);add(ids[j+2])}
  }
  const span=Math.floor(high/layer)-Math.floor(low/layer)+1
  if(span<layers)continue
  for(let k=0;k<count;k++)region[queue[k]]=regions.length
  regions.push({id:regions.length,count,span,min,low,high})
 }
 regions.sort((a,b)=>b.span-a.span||b.count-a.count)
 progress(1)
 return {ids,xyz,normals,first,next,region,regions,unmatched}
}

// Graph distances keep a brush from jumping across an air gap to a
// neighboring detail. Edges are weighted in millimeters, independent of zoom.
export function spread(data,seeds,radius,center=null,xyz=data.xyz){
 const {ids,first,next}=data
 const dist=new Float64Array(first.length).fill(Infinity),queue=[]
 for(const v of seeds){
  const a=3*v
  const d=center?Math.hypot(xyz[a]-center.x,xyz[a+1]-center.y,xyz[a+2]-center.z):0
  if(d<=radius){dist[v]=d;queue.push(v)}
 }
 for(let i=0;i<queue.length;i++){
  const u=queue[i],a=u*3
  for(let p=first[u];p>=0;p=next[p])for(let k=1;k<3;k++){
   const v=ids[p-p%3+(p+k)%3],b=v*3
   if(dist[v]<=dist[u])continue
   const d=dist[u]+Math.hypot(xyz[a]-xyz[b],xyz[a+1]-xyz[b+1],xyz[a+2]-xyz[b+2])
   if(d<=radius&&d<dist[v]-1e-8){dist[v]=d;queue.push(v)}
  }
 }
 return queue
}

// Compare non-neighbor intersections against the original surface. A
// pre-existing overlap should not disable an unrelated edit on an STL.
function collisionCheck(data,faces,out,geo,reduce){
 const {ids,xyz}=data
 const tri=new ExtendedTriangle(),orig=new ExtendedTriangle(),other=new ExtendedTriangle(),box=new Box3()
 function load(t,i,a){
  t.a.fromArray(a,ids[i]*3);t.b.fromArray(a,ids[i+1]*3);t.c.fromArray(a,ids[i+2]*3)
  t.needsUpdate=true
 }
 geo.attributes.position.array.set(out)
 geo.boundsTree.refit()
 let f
 const query={
  intersectsBounds:b=>box.intersectsBox(b),
  intersectsTriangle:(t,index)=>{
   const g=index*3
   if(g===f||g<f&&faces.has(g))return false
   for(let i=g;i<g+3;i++)if(ids[i]===ids[f]||ids[i]===ids[f+1]||ids[i]===ids[f+2])return false
   if(!tri.intersectsTriangle(t,null,true))return false
   load(orig,f,xyz);load(other,g,xyz)
   if(orig.intersectsTriangle(other,null,true))return false
   for(let k=0;k<3;k++){reduce.add(ids[f+k]);reduce.add(ids[g+k])}
   return false
  }
 }
 for(f of faces){
  load(tri,f,out)
  box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
  geo.boundsTree.shapecast(query)
 }
}
export function inflate(data,selected,amount,geo){
 const {ids,xyz,first,next,normals}=data
 if(!(amount>0&&amount<=2))throw Error('Expansion must be between 0 and 2 mm.')
 const offset=new Float32Array(xyz.length),temp=offset.slice()
 for(const v of selected)for(let k=0;k<3;k++)offset[3*v+k]=normals[3*v+k]*amount
 // Smooth displacement, never source positions. Unselected vertices are fixed.
 for(let pass=0;pass<4;pass++){
  for(const v of selected){
   let x=0,y=0,z=0,n=0
   for(let p=first[v];p>=0;p=next[p])for(let k=1;k<3;k++){
    const b=3*ids[p-p%3+(p+k)%3]
    x+=offset[b];y+=offset[b+1];z+=offset[b+2];n++
   }
   const i=v*3
   temp[i]=.45*offset[i]+.55*x/n;temp[i+1]=.45*offset[i+1]+.55*y/n;temp[i+2]=.45*offset[i+2]+.55*z/n
  }
  for(const v of selected)for(let k=v*3;k<v*3+3;k++)offset[k]=temp[k]
 }
 // Smoothing across a sharp fold must not pull a vertex inward.
 for(const v of selected){
  const k=3*v
  if(offset[k]*normals[k]+offset[k+1]*normals[k+1]+offset[k+2]*normals[k+2]<0)offset.fill(0,k,k+3)
 }
 const out=xyz.slice(),a=new Vector3(),b=new Vector3(),c=new Vector3(),old=new Vector3(),normal=new Vector3()
 const faces=new Set()
 for(const v of selected)for(let e=first[v];e>=0;e=next[e])faces.add(e-e%3)
 function cross(array,i,target){
  a.fromArray(array,ids[i]*3);b.fromArray(array,ids[i+1]*3);c.fromArray(array,ids[i+2]*3)
  return target.crossVectors(b.sub(a),c.sub(a))
 }
 if(!geo){
  geo=new BufferGeometry()
  geo.setIndex(new BufferAttribute(ids,1))
  geo.setAttribute('position',new BufferAttribute(xyz.slice(),3))
  geo.boundsTree=new MeshBVH(geo,{indirect:true})
 }
 const limited=new Set()
 for(let step=0;step<32;step++){
  for(const v of selected)for(let k=v*3;k<v*3+3;k++)out[k]=xyz[k]+offset[k]
  const reduce=new Set()
  for(const i of faces){
   cross(xyz,i,old);cross(out,i,normal)
   if(normal.dot(old)>.05*old.lengthSq())continue
   for(let k=i;k<i+3;k++)if(selected.has(ids[k]))reduce.add(ids[k])
  }
  if(!reduce.size)collisionCheck(data,faces,out,geo,reduce)
  if(!reduce.size)return {out,limited:limited.size}
  for(const v of reduce){
   if(!selected.has(v))continue
   limited.add(v)
   for(let k=v*3;k<v*3+3;k++)offset[k]=step>=20?0:offset[k]*.5
  }
 }
 throw Error('Could not preserve the face directions. Reduce the expansion.')
}
export function expandedMesh(data,out){
 const raw=new Float32Array(3*data.ids.length)
 for(let i=0;i<data.ids.length;i++)for(let k=0;k<3;k++)raw[3*i+k]=out[3*data.ids[i]+k]
 return raw
}
