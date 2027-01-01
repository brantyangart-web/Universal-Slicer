// Precise voxel rebuild. Store line crossings and exterior air runs instead
// of a 3D bitmap. Grid spacing stays in source millimeters, including on
// parts whose bounding box contains billions of empty or interior samples.
import {triTable,edgeTable} from 'three/addons/objects/MarchingCubes.js'
import {MeshoptSimplifier} from 'meshoptimizer/simplifier'
import {meshGeometry,join} from './geometry.mjs'
const tooLarge=()=>{throw Error('This rebuild is too large. Increase Grid step and preview again.')}
function events(size){
 const head=new Uint32Array(size)
 let n=0,cap=Math.min(size+1,2000000),next=new Uint32Array(cap),hit=new Float32Array(cap)
 function add(column,z){
  if(++n===cap){
   if(cap>=24000000)tooLarge()
   cap=Math.min(24000000,cap*2)
   const a=new Uint32Array(cap),b=new Float32Array(cap)
   a.set(next);b.set(hit);next=a;hit=b
  }
  next[n]=head[column];head[column]=n;hit[n]=z
 }
 return {add,read:()=>({head,next,hit,n})}
}
// Rasterize all three projections. The Z winding determines inside/outside.
// Exact X, Y and Z crossings interpolate the final skin between grid nodes.
function crossings(raw,step,origin,n,axis){
 const u=(axis+1)%3,v=(axis+2)%3,[nx,ny]=n
 const out=events(nx*ny)
 for(let t=0;t<raw.length;t+=9){
  const x=(raw[t+u]-origin[u])/step,y=(raw[t+v]-origin[v])/step
  const ax=(raw[t+3+u]-raw[t+u])/step,ay=(raw[t+3+v]-raw[t+v])/step
  const bx=(raw[t+6+u]-raw[t+u])/step,by=(raw[t+6+v]-raw[t+v])/step
  const det=ax*by-bx*ay
  if(Math.abs(det)<1e-12)continue
  const x0=Math.ceil(x+Math.min(0,ax,bx)),x1=Math.floor(x+Math.max(0,ax,bx))
  const y0=Math.ceil(y+Math.min(0,ay,by)),y1=Math.floor(y+Math.max(0,ay,by))
  const z=(raw[t+axis]-origin[axis])/step
  const az=(raw[t+3+axis]-raw[t+axis])/step,bz=(raw[t+6+axis]-raw[t+axis])/step
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const a=((i-x)*by-(j-y)*bx)/det,b=((j-y)*ax-(i-x)*ay)/det
   if(a< -1e-9||b< -1e-9||a+b>1+1e-9)continue
   const h=z+a*az+b*bz
   if(axis===2)out.add(i+nx*j,det<0?h:-h)
   else{
    const k=Math.floor(h)
    out.add(axis===0?k+nx*i:j+nx*k,(axis===0?j:i)+Math.min(.99,Math.max(.01,h-k)))
   }
  }
 }
 return out.read()
}
// An air interval belongs to the exterior if it overlaps a reachable
// interval in a neighboring column. Only exterior transitions survive.
function exterior({head,next,hit,n},nx,nz){
 const limit=head.length+Math.ceil(n/2)+1
 const lo=new Int32Array(limit),hi=new Int32Array(limit),parent=new Int32Array(limit)
 const first=new Uint32Array(head.length+1),line=[]
 let count=1,ambiguous=0
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 function connect(c,d){
  let i=first[c],j=first[d]
  while(i<first[c+1]&&j<first[d+1]){
   if(hi[i]>lo[j]&&hi[j]>lo[i]){
    const a=root(i),b=root(j)
    if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)
   }
   if(hi[i]<hi[j])i++;else j++
  }
 }
 function air(a,b){
  lo[count]=a;hi[count]=b
  if(a&&b<nz)parent[count]=count
  count++
 }
 for(let c=0;c<head.length;c++){
  first[c]=count
  line.length=0
  for(let i=head[c];i;i=next[i]){
   const z=hit[i]
   let k=line.length
   while(k&&Math.abs(line[k-1])>Math.abs(z)){line[k]=line[k-1];k--}
   line[k]=z
  }
  let stop=0,start=0,w=0,last=0
  for(const z of line){
   if(z===last)continue
   last=z
   if(!w)start=Math.ceil(Math.abs(z))
   w+=z>0?1:-1
   if(w)continue
   const end=Math.ceil(Math.abs(z))
   if(end>start){
    if(start>stop)air(stop,start)
    stop=end
   }
  }
  if(w)ambiguous++
  air(stop,nz)
  first[c+1]=count
  if(c%nx)connect(c,c-1)
  if(c>=nx)connect(c,c-nx)
 }
 const runs=new Uint32Array(head.length+n+1)
 let at=0
 for(let c=0;c<head.length;c++){
  const start=first[c];first[c]=at
  for(let k=start;k<first[c+1];k++)if(!root(k)){
   if(lo[k])runs[at++]=lo[k]
   runs[at++]=hi[k]
  }
 }
 return {first,runs,ambiguous}
}


// Roll two XZ planes through the runs. A negative edge slot points to a
// vertex already emitted in this strip. Neighboring strips reload identical
// crossing coordinates and lock their boundary while reducing coplanar faces.
function surface(lines,axes,n,origin,step,progress){
 const {first,runs}=lines,[nx,ny,nz]=n
 const stride=3*nz,plane=nx*stride
 const cache=new Int32Array(plane*2),points=new Uint32Array(12)
 const ex=[0,1,0,0,0,1,0,0,0,1,1,0],ey=[0,0,1,0,0,0,1,0,0,0,1,1],ez=[0,0,0,0,1,1,1,1,0,0,0,0]
 const axis=[0,1,0,1,0,1,0,1,2,2,2,2]
 const deltas=[-plane,plane].map(d=>axis.map((a,i)=>ex[i]*stride+ey[i]*d+ez[i]*3+a))
 const hits=axes.map(a=>a.hit),chunks=[]
 let vertices=new Float32Array(300000),indices=new Uint32Array(600000),nv=0,ni=0,total=0,faces=0
 function load(y){
  const base=(y%2)*plane
  cache.fill(0,base,base+plane)
  for(let a=0;a<3;a++){
   const {head,next,hit}=axes[a]
   for(let x=0;x<nx;x++){
    for(let i=head[y*nx+x];i;i=next[i]){
     const z=Math.abs(hit[i])
     cache[base+x*stride+Math.floor(z)*3+a]=i
    }
   }
  }
 }
 function cube(x,y,z,mask){
  const row=y%2,delta=deltas[1-row],base=row*plane+x*stride+z*3
  if(nv+36>vertices.length){const v=new Float32Array(vertices.length*2);v.set(vertices);vertices=v}
  if(ni+15>indices.length){const v=new Uint32Array(indices.length*2);v.set(indices);indices=v}
  for(let edges=edgeTable[mask];edges;edges&=edges-1){
   const e=31-Math.clz32(edges&-edges),a=axis[e],slot=base+delta[e]
   const code=cache[slot]
   if(code<0){points[e]=~code;continue}
   const w=code?Math.abs(hits[a][code]):.5,t=Math.min(.99,Math.max(.01,w-Math.floor(w)))
   points[e]=nv/3;cache[slot]=~points[e]
   vertices[nv++]=origin[0]+step*(x+ex[e]+(a===0?t:0))
   vertices[nv++]=origin[1]+step*(y+ey[e]+(a===1?t:0))
   vertices[nv++]=origin[2]+step*(z+ez[e]+(a===2?t:0))
  }
  for(let k=mask*16;triTable[k]>=0;k++)indices[ni++]=points[triTable[k]]
 }
 function flush(){
  if(!ni)return
  const [out]=MeshoptSimplifier.simplify(indices.subarray(0,ni),vertices.subarray(0,nv),3,0,step*.12,['LockBorder','ErrorAbsolute','PreserveFolds'])
  total+=out.length/3;faces+=ni/3
  if(total>4000000||faces>50000000)tooLarge()
  const chunk=new Float32Array(out.length*3)
  for(let i=0;i<out.length;i++){
   const a=out[i]*3,b=i*3
   chunk[b]=vertices[a];chunk[b+1]=vertices[a+1];chunk[b+2]=vertices[a+2]
  }
  chunks.push(chunk)
  nv=ni=0
 }
 load(0)
 for(let y=0;y<ny-1;y++){
  load(y+1)
  for(let x=0;x<nx-1;x++){
   const i=y*nx+x
   let a=first[i],b=first[i+1],c=first[i+nx+1],d=first[i+nx],z=0,mask=15
   for(;;){
    const stop=Math.min(runs[a],runs[b],runs[c],runs[d])
    if(stop===nz)break
    if(mask!==15&&mask!==0)for(let k=z;k<stop-1;k++)cube(x,y,k,mask*17)
    let next=mask
    if(runs[a]===stop){a++;next^=1}
    if(runs[b]===stop){b++;next^=2}
    if(runs[c]===stop){c++;next^=4}
    if(runs[d]===stop){d++;next^=8}
    cube(x,y,stop-1,mask+16*next)
    z=stop;mask=next
   }
  }
  if(ni>=900000){
   flush()
   if(y+2<ny)load(y+1)
  }
  if(!(y%8))progress(.27+.72*y/ny)
 }
 flush()
 if(!total)throw Error('No solid interior found. Check the surface and grid step.')
 return join(chunks)
}
export async function rebuild(raw,step,progress=()=>{}){
 await MeshoptSimplifier.ready
 const box=meshGeometry(raw).boundingBox,low=box.min.toArray()
 const n=box.max.toArray().map((b,i)=>Math.ceil((b-low[i])/step)+5)
 if(n[0]*n[1]>10000000||n[0]*n[2]>10000000||Math.max(...n)>20000)tooLarge()
 const origin=low.map((x,i)=>x-step*[1.4813,1.5321,1.4577][i])
 const axes=[]
 for(let a=0;a<3;a++){axes.push(crossings(raw,step,origin,n,a));progress(.06*(a+1))}
 const lines=exterior(axes[2],n[0],n[2])
 progress(.27)
 return {raw:surface(lines,axes,n,origin,step,progress),step,ambiguous:lines.ambiguous,changed:true}
}
