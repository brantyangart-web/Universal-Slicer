import {vec,postShapes,relation,dims} from './geometry.mjs'
import {crossesRun} from './solids.mjs'

// Bin by height, so a live edit checks only solids near the island.
// Geometry is expressed in the scan frame even after a model is moved.
export function coverage(j,errors,links=relation(j),inverse=null){
 const bins=new Map()
 function add(shape){
  const a=shape.a,b=shape.b||a
  const r=shape.radius||Math.max(shape.r0,shape.r1)
  const padZ=shape.radius||r*Math.hypot(shape.axis.x,shape.axis.y)
  const box={shape,x0:Math.min(a.x,b.x)-r,x1:Math.max(a.x,b.x)+r,
   y0:Math.min(a.y,b.y)-r,y1:Math.max(a.y,b.y)+r,
   z0:Math.min(a.z,b.z)-padZ,z1:Math.max(a.z,b.z)+padZ}
  for(let z=Math.floor(box.z0/4);z<=Math.floor(box.z1/4);z++){
   if(!bins.has(z))bins.set(z,[])
   bins.get(z).push(box)
  }
 }
 if(j.forest&&!j.forest.stale){
  const s=j.settings.FDM
  for(const t of j.forest.tips){
   if(t.p[2]-t.top>(Math.max(0,t.override?.gap??s.gap)+1)*s.layer+.001)continue
   const a=vec(t.p)
   if(inverse)a.applyMatrix4(inverse)
   add({a,radius:(t.override?.tip??s.tip)/2,contact:true})
  }
 }
 for(const p of j.posts){
  const problems=[errors.get(p.id),errors.get(p.parent)].filter(Boolean)
  // Explicitly accepted crossings count only at their intended upper contact.
  // Never give credit to an obstructed shaft, detached tip or invalid gap.
  if(problems.length&&(!p.acceptedContact||problems.some(s=>!/(intersects|inside) model$/.test(s))))continue
  const shapes=problems.length?[]:postShapes(j,p,links)
  // Count the intended FDM contact across the configured breakaway gap.
  // A real shaft or elbow still has to reach the layer to provide coverage.
  if(!p.tipLink)shapes.push({a:vec(p.tip),radius:dims(j,p,links).tip/2,contact:true})
  for(const s of shapes){
   if(inverse){
    s.a=s.a.clone().applyMatrix4(inverse)
    if(s.b){
     s.b=s.b.clone().applyMatrix4(inverse)
     for(const k of ['u','v','axis'])s[k]=s[k].clone().transformDirection(inverse)
    }
   }
   add(s)
  }
 }
 return function supported([x,y,z],runs,pitch,layer){
  // Accept small differences caused by raster sampling without spanning
  // another layer. Require overlap with the actual component, including holes.
  const eps=Math.min(.025,.25*layer),z0=z-layer-eps,z1=z+eps
  if(!runs?.length)return false
  let left=Infinity,right=-Infinity
  for(let k=0;k<runs.length;k+=3){
   left=Math.min(left,runs[k+1]);right=Math.max(right,runs[k+2])
  }
  const dy=pitch/2,X=x+right*pitch+dy,Y=y+runs.at(-3)*pitch+dy
  const xMin=x+left*pitch-dy,yMin=y+runs[0]*pitch-dy
  for(let b=Math.floor(z0/4);b<=Math.floor(z1/4);b++){
   for(const box of bins.get(b)||[]){
    if(box.z0>z1||box.z1<z0||box.x1<xMin||box.x0>X||box.y1<yMin||box.y0>Y)continue
    const {shape:s}=box
    if(s.contact&&(s.a.z<z0||s.a.z>z1))continue
    // A cap above a separate island cannot support it from above.
    if(!s.contact&&box.z0>z)continue
    for(let k=0;k<runs.length;k+=3){
     const py=y+runs[k]*pitch
     if(py+dy<box.y0)continue
     if(py-dy>box.y1)break
     const a=x+runs[k+1]*pitch-dy,c=x+runs[k+2]*pitch+dy
     if(c<box.x0||a>box.x1)continue
     if(crossesRun(s,a,c,py,dy,s.contact?s.a.z:z0,s.contact?s.a.z:z1))return true
    }
   }
  }
  return false
 }
}
