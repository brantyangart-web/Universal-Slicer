import {Box3,Ray,Vector3,DoubleSide} from 'three'

// The 20 support planes of the horizontal capsule used by loft(). Each
// plane varies linearly between rings. Clipping tests the entire section,
// including the long contact edge, even on thin or open model surfaces.
const sides=20,apothem=Math.cos(Math.PI/sides)/2
const normals=Array.from({length:sides},(_,i)=>[Math.cos(2*Math.PI*i/sides),Math.sin(2*Math.PI*i/sides)])
const aBuf=new Float64Array(90),bBuf=new Float64Array(90)
function cut(a,n,b,x,y,z,d){
 let k=0,j=n-3,v=a[j]*x+a[j+1]*y+a[j+2]*z-d
 for(let i=0;i<n;j=i,i+=3){
  const w=a[i]*x+a[i+1]*y+a[i+2]*z-d
  if((v>0)!==(w>0))for(let h=0;h<3;h++)b[k++]=a[j+h]+(a[i+h]-a[j+h])*v/(v-w)
  if(w<=0){b[k++]=a[i];b[k++]=a[i+1];b[k++]=a[i+2]}
  v=w
 }
 return k
}
// Support function of the tilted stick section in a horizontal direction.
function extent(row,x,y){
 const [nx,ny,gain]=row.stretch,d=gain*(nx*x+ny*y)
 return row[3]*Math.hypot(x+d*nx,y+d*ny)/2
}
function edge(p,x,y,pad,u=x,v=y){
 if(p.stretch)return p[0]*x+p[1]*y+extent(p,x,y)+pad
 return p[0]*x+p[1]*y+p[3]*apothem+(Math.abs(u)*(p[4]||0)+Math.abs(v)*(p[5]||0))/2+pad
}
function clipSection(g,a,b,pad,end=false,yaw=0){
 const dz=b[2]-a[2],box=new Box3()
 if(dz<=1e-7)return true
 const c=Math.cos(yaw),s=Math.sin(yaw)
 const w=(p,i)=>p.stretch?extent(p,1-i,i)+pad:(p[3]+Math.abs(c)*(p[4+i]||0)+Math.abs(s)*(p[5-i]||0))/2+pad
 for(let i=0;i<2;i++){
  box.min.setComponent(i,Math.min(a[i]-w(a,i),b[i]-w(b,i)))
  box.max.setComponent(i,Math.max(a[i]+w(a,i),b[i]+w(b,i)))
 }
 box.min.z=a[2]+.00001;box.max.z=b[2]-.00001
 let planes,lowest=b[2]
 const hit=g.boundsTree.shapecast({
  intersectsBounds:v=>box.intersectsBox(v),
  intersectsTriangle:t=>{
   const {a:u,b:v,c:w}=t
   if(Math.max(u.x,v.x,w.x)<box.min.x||Math.min(u.x,v.x,w.x)>box.max.x||
      Math.max(u.y,v.y,w.y)<box.min.y||Math.min(u.y,v.y,w.y)>box.max.y||
      Math.max(u.z,v.z,w.z)<box.min.z||Math.min(u.z,v.z,w.z)>box.max.z)return false
   t.a.toArray(aBuf,0);t.b.toArray(aBuf,3);t.c.toArray(aBuf,6)
   let n=cut(aBuf,9,bBuf,0,0,-1,-box.min.z)
   if(!n)return false
   n=cut(bBuf,n,aBuf,0,0,1,box.max.z)
   if(!n)return false
   planes??=normals.map(([u,v])=>{
    const x=u*c-v*s,y=u*s+v*c
    const d=edge(a,x,y,pad,u,v),k=(edge(b,x,y,pad,u,v)-d)/dz
    return [x,y,-k,d-k*a[2]]
   })
   let src=aBuf,dst=bBuf
   for(const [x,y,z,d] of planes){
    n=cut(src,n,dst,x,y,z,d)
    if(!n)return false
    const tmp=src;src=dst;dst=tmp
   }
   if(!end)return true
   for(let i=2;i<n;i+=3)lowest=Math.min(lowest,src[i])
   return false
  }
 })
 return end?lowest:hit
}
// A previously separated end may be lower than the first surface of
// the pad. Recover that surface before applying the signed layer offset.
export function seatHeight(g,row,z,yaw){
 if(z<=row[2]+.00001)return row[2]
 const high=row.slice()
 high[2]=z
 return clipSection(g,row,high,0,true,yaw)
}
export function clearRows(g,rows,pad=0,yaw=0){
 // Include the coplanar bottom triangles when checking a flared foot.
 // Testing just above zero can miss a foot entirely inside a solid base.
 if(rows[0]?.[2]===0&&g.boundingBox.min.z<.0001){
  const foot=rows[0],low=foot.slice(),high=foot.slice()
  low[2]=-.001;high[2]=.001
  if(clipSection(g,low,high,Math.max(.15,pad),false,yaw))return false
 }
 for(let i=rows.length-1;i>0;i--){
  const a=rows[i-1],b=rows[i]
  const n=a.stretch||b.stretch?1:Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/1.35))
  let prev=b
  for(let k=n-1;k>=0;k--){
   const q=k?[0,1,2,3,4,5].map(j=>((a[j]||0)*(n-k)+(b[j]||0)*k)/n):a
   if(clipSection(g,q,prev,pad,false,yaw))return false
   prev=q
  }
 }
 return true
}
// Flat faces take a short line pad. Across a ridge, try the other axis
// and a compact nozzle-width end before allowing a deeper setback.
export function fittedPads(g,[x,y,z],s){
 const {nozzle,tip,layer,gap}=s
 const length=s.fin?1.25*nozzle:0
 const options=length?[[length,0],[0,length],[0,0]]:[[0,0]]
 const pads=[]
 const normal=g.boundsTree.raycastFirst(new Ray(new Vector3(x,y,z-.004),new Vector3(0,0,1)),DoubleSide,0,.008)?.face.normal
 const run=normal?Math.hypot(normal.x,normal.y):0
 for(const [w,h] of options){
  const max=Math.max(.35,tip),row=[x,y,z,tip,w,h]
  const drop=z-clipSection(g,[x,y,z-max,tip,w,h],row,0,true)
  // On slopes seat the low edge at the requested point. A centered
  // pad otherwise touches a lower triangle and can leave a full air layer.
  if(drop>.015&&run>.01){
   const scale=(normal.z<0?1:-1)/run
   const u=normal.x*scale,v=normal.y*scale
   const dx=.48*(tip*u+w*Math.sign(u)),dy=.48*(tip*v+h*Math.sign(v))
   const shifted=[x+dx,y+dy,z,tip,w,h]
   const extra=z-clipSection(g,[x+dx,y+dy,z-max,tip,w,h],shifted,0,true)
   if(extra<drop&&extra<max-.0001){
    shifted[2]-=extra+layer*gap
    pads.push({row:shifted,cost:extra+Math.hypot(dx,dy)*.025+(length&&!w&&!h?.12*nozzle:0)})
   }
  }
  if(drop>=max-.0001)continue
  row[2]-=drop+layer*gap
  pads.push({row,cost:drop+(length&&!w&&!h?.12*nozzle:0)})
  if(drop<.001)break
 }
 return pads.sort((a,b)=>a.cost-b.cost).map(p=>p.row)
}
