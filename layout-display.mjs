import * as T from 'three'

// A small directory of consecutive source triangles is enough for precise
// placement clicks. Keep it across poses without building the analysis BVH.
const stride=9*96
function blocks(a){
 const data=new Float32Array(6*Math.ceil(a.length/stride))
 for(let i=0,k=0;i<a.length;i+=stride,k+=6){
  const end=Math.min(a.length,i+stride)
  let l=Infinity,b=l,d=l,r=-l,t=r,h=r
  for(let j=i;j<end;j+=3){
   l=Math.min(l,a[j]);r=Math.max(r,a[j])
   b=Math.min(b,a[j+1]);t=Math.max(t,a[j+1])
   d=Math.min(d,a[j+2]);h=Math.max(h,a[j+2])
  }
  data[k]=l;data[k+1]=b;data[k+2]=d;data[k+3]=r;data[k+4]=t;data[k+5]=h
 }
 return data
}
export function pickPart(items,worldRay){
 const box=new T.Box3(),tri=new T.Triangle(),p=new T.Vector3()
 let hit
 for(const item of items){
  const {mesh,full}=item
  const ray=worldRay.clone().applyMatrix4(mesh.matrixWorld.clone().invert())
  if(!ray.intersectsBox(full.boundingBox))continue
  const a=full.attributes.position.array
  const data=item.blocks??=blocks(a)
  for(let i=0,k=0;i<a.length;i+=stride,k+=6){
   box.min.fromArray(data,k);box.max.fromArray(data,k+3)
   if(!ray.intersectsBox(box))continue
   for(let j=i,end=Math.min(a.length,i+stride);j<end;j+=9){
    tri.a.fromArray(a,j);tri.b.fromArray(a,j+3);tri.c.fromArray(a,j+6)
    if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,p))continue
    const distance=p.applyMatrix4(mesh.matrixWorld).distanceTo(worldRay.origin)
    if(!hit||distance<hit.distance)hit={distance,object:mesh}
   }
  }
 }
 return hit
}

// Keep every triangle in original order. Sharing exactly equal positions
// lets the GPU reuse the transformed vertex. Flat face shading is computed
// from screen derivatives, so sharp edges do not require duplicate normals.
export function indexedDisplay(full){
 const a=full.attributes.position.array,n=a.length/3
 if(n<12000)return full
 // For a typical closed surface one in six STL corners is a new vertex.
 // Bail out on disconnected triangle soup rather than grow a huge table.
 const size=2**Math.ceil(Math.log2(n/2))
 const table=new Uint32Array(size),key=new Uint32Array(a.buffer,a.byteOffset,a.length)
 const limit=Math.floor(size*.65),positions=new Float32Array(limit*3),indices=new Uint32Array(n)
 const bits=new Uint32Array(positions.buffer)
 let count=0
 for(let i=0,j=0;i<n;i++,j+=3){
  let h=Math.imul(key[j],73856093)^Math.imul(key[j+1],19349663)^Math.imul(key[j+2],83492791)
  h=(h^(h>>>16))&(size-1)
  for(;;h=(h+1)&(size-1)){
   const id=table[h]-1,k=id*3
   if(id<0){
    if(count===limit)return full
    indices[i]=count;table[h]=count+1
    positions[count*3]=a[j];positions[count*3+1]=a[j+1];positions[count*3+2]=a[j+2]
    count++
    break
   }
   if(bits[k]===key[j]&&bits[k+1]===key[j+1]&&bits[k+2]===key[j+2]){
    indices[i]=id;break
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(positions.slice(0,count*3),3))
 g.setIndex(new T.BufferAttribute(count<65535?new Uint16Array(indices):indices,1))
 g.boundingBox=full.boundingBox;g.boundingSphere=full.boundingSphere
 return g
}

// Test the projected mesh, including objects behind other objects. Checking
// only the world AABB selects empty corners on rotated, slender parts.
export function inBox(mesh,camera,x0,y0,x1,y1){
 const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
 const m=projection.elements
 const g=mesh.geometry,a=g.attributes.position.array,idx=g.index?.array
 const rect=new T.Box3(new T.Vector3(x0,y0,-1),new T.Vector3(x1,y1,1))
 if(!rect.intersectsBox(g.boundingBox.clone().applyMatrix4(projection)))return false
 const sides=new Uint8Array(a.length/3)
 for(let i=0;i<a.length;i+=3){
  const x=m[0]*a[i]+m[4]*a[i+1]+m[8]*a[i+2]+m[12]
  const y=m[1]*a[i]+m[5]*a[i+1]+m[9]*a[i+2]+m[13]
  const code=(x<x0?1:x>x1?2:0)|(y<y0?4:y>y1?8:0)
  if(!code)return true
  sides[i/3]=code
 }
 // A small marquee can sit entirely inside a single large triangle.
 const box=rect,tri=new T.Triangle()
 for(let k=0;k<(idx?.length??sides.length);k+=3){
  const i=idx?idx[k]:k,j=idx?idx[k+1]:k+1,l=idx?idx[k+2]:k+2
  if(sides[i]&sides[j]&sides[l])continue
  tri.a.fromArray(a,3*i).applyMatrix4(projection)
  tri.b.fromArray(a,3*j).applyMatrix4(projection)
  tri.c.fromArray(a,3*l).applyMatrix4(projection)
  if(box.intersectsTriangle(tri))return true
 }
 return false
}
