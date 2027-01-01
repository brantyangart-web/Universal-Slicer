import {Matrix4} from 'three'

// Rasterize only the loop, independent of the triangle count. The 3D shader
// and the layer view project into the same small mask. Only Apply uses the
// original full-precision points for the solid cutter.
export const markSize=384
const cache=new WeakMap()
function rasterize(polygon){
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
 for(const [x,y] of polygon){
  left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y)
 }
 const w=right-left,h=top-bottom
 if(!(w>0&&h>0))return null
 const n=markSize,data=new Uint8Array(n*n)
 const loop=polygon.map(([x,y])=>[(x-left)*n/w,(y-bottom)*n/h])
 const hits=[]
 for(let row=0;row<n;row++){
  const y=row+.5
  hits.length=0
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const a=loop[i],b=loop[j]
   if((a[1]>y)!==(b[1]>y))hits.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))
  }
  hits.sort((a,b)=>a-b)
  for(let k=1;k<hits.length;k+=2)data.fill(255,row*n+Math.ceil(hits[k-1]-.5),row*n+Math.ceil(hits[k]-.5))
 }
 if(!data.includes(255))return null
 return {data,uv:new Matrix4().makeScale(1/w,1/h,1).multiply(new Matrix4().makeTranslation(-left,-bottom,0))}
}
export function markProjection(stroke,pose){
 if(!cache.has(stroke))cache.set(stroke,rasterize(stroke.polygon))
 const mask=cache.get(stroke)
 if(!mask)return null
 const placement=pose&&stroke.pose?new Matrix4().fromArray(stroke.pose).multiply(new Matrix4().fromArray(pose).invert()):new Matrix4()
 const matrix=mask.uv.clone().multiply(new Matrix4().fromArray(stroke.frame).invert()).multiply(placement)
 // Row 3 is signed distance above the section visible at draw time.
 const e=matrix.elements,z=placement.elements
 const bounded=Number.isFinite(stroke.ceiling)
 for(const k of [2,6,10,14])e[k]=bounded?z[k]:0
 e[14]-=bounded?stroke.ceiling:1
 return {matrix,data:mask.data}
}
export function markedPixels(cuts,pose,grid,layer){
 if(!cuts?.length||layer==null)return
 const groups=new Map(),z=(layer+.5)*grid.layer
 for(const cut of cuts){
  const mask=markProjection(cut,pose)
  if(!mask)continue
  const e=mask.matrix.elements
  const row=k=>[e[k]*grid.pitch,e[k+4]*grid.pitch,e[k]*(grid.x0+grid.pitch*.5)+e[k+4]*(grid.y0+grid.pitch*.5)+z*e[k+8]+e[k+12]]
  if(!groups.has(cut.id))groups.set(cut.id,[])
  groups.get(cut.id).push({x:row(0),y:row(1),clip:row(2),data:mask.data})
 }
 return (id,k)=>{
  const masks=groups.get(id)
  if(!masks)return false
  const col=k%grid.w,row=(k/grid.w)|0
  for(const m of masks){
   if(m.clip[0]*col+m.clip[1]*row+m.clip[2]>1e-5)continue
   const x=m.x[0]*col+m.x[1]*row+m.x[2]
   if(x<0||x>=1)continue
   const y=m.y[0]*col+m.y[1]*row+m.y[2]
   if(y>=0&&y<1&&m.data[Math.floor(y*markSize)*markSize+Math.floor(x*markSize)])return true
  }
  return false
 }
}
