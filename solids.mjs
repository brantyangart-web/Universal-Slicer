import * as T from 'three'
import {padDepth} from './fdm-gap.mjs'

const up=new T.Vector3(0,0,1),point=a=>new T.Vector3(...a)
const sides=18
const angles=Array.from({length:sides},(_,i)=>[Math.cos(2*Math.PI*i/sides),Math.sin(2*Math.PI*i/sides)])
const unitSphere=new T.SphereGeometry(1,16,10).toNonIndexed().attributes.position.array

export function strut(kind,a,b,r0,r1,allow=0){
 const axis=b.clone().sub(a),length=axis.length()
 if(length<1e-7)return
 axis.divideScalar(length)
 const u=new T.Vector3(1,0,0).applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis))
 const v=new T.Vector3().crossVectors(axis,u)
 return {kind,a,b,axis,length,u,v,r0,r1,allow}
}

// Preserve the two historical half-stick reference intervals for linked
// supports. Split them at the shoulder only for drawing and physical checks.
export function stickSections(s){
 if(s.shoulder==null)return [s]
 const m=s.a.clone().lerp(s.b,s.shoulder),r=Math.max(s.r0,s.r1)
 return [strut(s.kind,s.a,m,s.r0,r,s.r0<r?s.allow:0),
         strut(s.kind,m,s.b,r,s.r1,s.r1<r?s.allow:0)]
}
export function stickRadius(s,t){
 const f=s.shoulder
 if(f!=null)t=s.r0<s.r1?Math.min(1,t/f):Math.max(0,(t-f)/(1-f))
 return s.r0+(s.r1-s.r0)*t
}

// Same primitives drive the viewport, layer masks, STL and clearance checks.
// Both ends of a frustum are normal to its own axis, regardless of shaft direction.
export function pieces(p,base,d,s,raft,fdm=false){
 const bite=fdm?s.bite:p.contactDepth??s.bite
 const shapes=[],R=d.trunk/2,r=d.tip/2,low=point(p.parent?base:p.low),high=point(p.high)
 function segment(kind,a,b,r0,r1,allow=0){
  const shape=strut(kind,a,b,r0,r1,allow)
  if(shape)shapes.push(shape)
 }
 function elbow(a,end){
  // In a gap thinner than a full ball, a straight coaxial joint can share
  // its circular rim. Keep the full ball as soon as the joint bends.
  const dir=high.clone().sub(low).normalize(),toward=point(end).sub(a)
  if(p.bridge&&toward.length()<R+.02&&dir.cross(toward).length()<1e-6)return
  shapes.push({kind:'Elbow',a,radius:R})
 }
 function taper(a,end,top){
  const b=point(end)
  if(top?p.tipLink:p.rootLink){segment('Join',a,b,R,R);return}
  if(top&&(fdm||s.gap)){
   b.z-=Math.max(0,s.gap)*s.layer
   // Keep the highest point of the tilted FDM cap below the requested gap.
   const dx=Math.hypot(a.x-b.x,a.y-b.y)
   if(dx>0){
    let z=b.z
    for(let i=0;i<8;i++)z=b.z-r*dx/Math.hypot(dx,z-a.z)
    b.z=z
   }
  }
  const length=b.distanceTo(a)
  // Extending a bridge adds parallel wall, never extra taper.
  const neck=Math.max(1.4,2*R)
  if(p.bridge&&length>neck){
   const end=b.clone().lerp(a,neck/length)
   segment('Join',a,end,R,R)
   a=end
  }
  const allowance=Math.min(.42*a.distanceTo(b),Math.max(.045,1.65*r))
  const shoulder=top&&!fdm&&p.taperBase?Math.min(R,Math.max(r,p.taperBase/2)):R
  segment(top?'Upper taper':'Lower taper',a,b,shoulder,r,allowance)
  if(top&&fdm&&s.gap<0){
   segment('Contact',b,b.clone().addScaledVector(up,padDepth(s)),r,r)
  }else if(bite&&length>0){
   const end=b.clone().addScaledVector(b.clone().sub(a).normalize(),bite)
   segment('Contact',b,end,r,r)
  }
 }
 if(p.stick){
  const top=point(p.tip),bottom=point(base)
  if((fdm||s.gap)&&!p.tipLink){
   const z=top.z-s.layer*Math.max(0,s.gap),dx=Math.hypot(top.x-bottom.x,top.y-bottom.y)
   top.z=z
   if(dx)for(let i=0;i<8;i++)top.z=z-r*dx/Math.hypot(dx,top.z-bottom.z)
  }
  const center=bottom.clone().lerp(top,.5)
  for(const end of [bottom,top]){
   const length=center.distanceTo(end)
   const radius=(end===bottom?p.rootLink:p.tipLink)?R:r
   const neck=Math.min(length*.4,Math.max(.35,2*R))
   const half=strut('Stick',center,end,R,radius,Math.min(.42*length,Math.max(.045,1.65*radius)))
   if(!half)continue
   if(radius<R)half.shoulder=1-neck/length
   shapes.push(half)
  }
  if(fdm&&s.gap<0&&!p.tipLink)segment('Contact',top,top.clone().addScaledVector(up,padDepth(s)),r,r)
  else if(bite)for(const end of [bottom,top]){
   if(end===bottom?p.rootLink:p.tipLink)continue
   const extension=end.clone().addScaledVector(end.clone().sub(center).normalize(),bite)
   segment('Contact',end,extension,r,r)
  }
  return shapes
 }
 const upright=p.bend?point(p.bend):high
 if(raft&&!p.parent&&!p.bridge)low.z=Math.max(low.z,Math.min(upright.z-.05,raft.height+raft.footHeight))
 const baseR=d.baseTrunk?d.baseTrunk/2:R
 segment('Shaft',low,upright,baseR,R)
 if(p.bend){
  elbow(upright,p.tip)
  segment('Shaft',upright,high,R,R)
 }
 elbow(high,p.tip)
 if(p.bridge)elbow(low,p.root)
 taper(high,p.tip,true)
 if(p.bridge)taper(low,p.root,false)
 else if(!p.parent){
  const bottom=point(base),edge=bottom.clone();edge.z=raft?Math.min(low.z*.9,raft.height+.18*raft.footHeight):low.z*.28
  segment('Foot',bottom,edge,d.foot/2,d.foot/2)
  segment('Foot',edge,low,d.foot/2,baseR)
 }
 return shapes
}

// Shared rings make one watertight skin, including both contact bites.
function stickSurface([lower,upper,...bites]){
 const loBite=bites.find(s=>s.a===lower.b),hiBite=bites.find(s=>s.a===upper.b)
 const {u,v,r0}=upper
 const levels=[[lower.b,lower.r1]]
 for(const half of [lower,upper]){
  if(half.shoulder!=null)levels.push([half.a.clone().lerp(half.b,half.shoulder),r0])
 }
 levels.push([upper.b,upper.r1])
 if(loBite)levels.unshift([loBite.b,lower.r1])
 if(hiBite)levels.push([hiBite.b,upper.r1])
 const rings=levels.map(([o,r])=>angles.map(([x,y])=>o.clone().addScaledVector(u,r*x).addScaledVector(v,r*y)))
 const out=new Float32Array((rings.length*2*sides-4)*9)
 let k=0
 function tri(a,b,c){a.toArray(out,k);b.toArray(out,k+3);c.toArray(out,k+6);k+=9}
 for(let i=0;i<sides;i++){
  const n=(i+1)%sides
  for(let t=1;t<rings.length;t++){
   const a=rings[t-1],b=rings[t]
   tri(a[i],a[n],b[n]);tri(a[i],b[n],b[i])
  }
  if(i&&n){
   const a=rings[0],b=rings.at(-1)
   tri(a[0],a[n],a[i]);tri(b[0],b[i],b[n])
  }
 }
 return out
}
export function surface(pieces){
 if(pieces[0]?.kind==='Stick')return stickSurface(pieces)
 const tubeSize=(4*sides-4)*9
 const out=new Float32Array(pieces.reduce((n,p)=>n+(p.radius?unitSphere.length:tubeSize),0))
 let k=0
 function triangle(a,b,c){a.toArray(out,k);b.toArray(out,k+3);c.toArray(out,k+6);k+=9}
 for(const {a,b,u,v,r0,r1,radius} of pieces){
  if(radius){
   for(let i=0;i<unitSphere.length;i+=3){
    out[k++]=a.x+radius*unitSphere[i]
    out[k++]=a.y+radius*unitSphere[i+1]
    out[k++]=a.z+radius*unitSphere[i+2]
   }
   continue
  }
  const ring=(o,r)=>angles.map(([x,y])=>o.clone().addScaledVector(u,r*x).addScaledVector(v,r*y))
  const lo=ring(a,r0),hi=ring(b,r1)
  for(let i=0;i<sides;i++){
   const next=(i+1)%sides
   triangle(lo[i],lo[next],hi[next]);triangle(lo[i],hi[next],hi[i])
   if(i&&next){triangle(lo[0],lo[next],lo[i]);triangle(hi[0],hi[i],hi[next])}
  }
 }
 return out
}

// Clip nearby model triangles against the full circumscribed taper. This also
// catches narrow obstructions between rays, and triangles enclosing the axis.
// Scratch space is local to this synchronous BVH query, with no per-face arrays.
const bufA=new Float64Array((sides+6)*3),bufB=bufA.slice()
function clip(input,n,out,x,y,z,t){
 let k=0,j=n-3
 let prev=input[j]*x+input[j+1]*y+input[j+2]*z+t
 for(let i=0;i<n;j=i,i+=3){
  const d=input[i]*x+input[i+1]*y+input[i+2]*z+t
  if((d<0)!==(prev<0)){
   const f=prev/(prev-d)
   for(let h=0;h<3;h++)out[k++]=input[j+h]+f*(input[i+h]-input[j+h])
  }
  if(d>=0){out[k++]=input[i];out[k++]=input[i+1];out[k++]=input[i+2]}
  prev=d
 }
 return k
}
// Expand the complete shaft/ball/brace including both caps. Conservative at
// corners and between facets. Never count the intended contact or its cone.
export function nearBody(g,shapes,margin,inner){
 if(!(margin>0))return
 for(const s of shapes)if(['Shaft','Elbow','Brace','Join','Foot'].includes(s.kind)&&intersects(g.boundsTree,s,margin,inner))return s.kind
}
function intersects(tree,shape,clearance=0,inner){
 if(shape.shoulder!=null)return stickSections(shape).some(part=>intersects(tree,part,clearance,inner))
 const margin=clearance||.012
 const {a,b,axis,length,u,v,r0,r1,radius,allow}=shape
 if(radius){
  const sphere=new T.Sphere(a,radius+margin)
  if(!inner)return tree.intersectsSphere(sphere)
  return tree.shapecast({
   intersectsBounds:box=>box.intersectsSphere(sphere),
   intersectsTriangle:(tri,i)=>!inner(i)&&tri.intersectsSphere(sphere)
  })
 }
 const pad=clearance,end=length-(inner?0:allow)+pad,slope=(r1-r0)/length
 const box=new T.Box3().setFromPoints([a,b]).expandByScalar(Math.max(r0,r1)+2*margin+.003)
 const local=new T.Vector3()
 function project(pt,i){
  local.subVectors(pt,a)
  bufA[i]=local.dot(u);bufA[i+1]=local.dot(v);bufA[i+2]=local.dot(axis)
 }
 return tree.shapecast({
  intersectsBounds:b=>box.intersectsBox(b),
  intersectsTriangle:(tri,i)=>{
   if(inner?.(i))return false
   project(tri.a,0);project(tri.b,3);project(tri.c,6)
   const m=clip(bufA,9,bufB,0,0,1,pad)
   if(!m)return false
   let n=clip(bufB,m,bufA,0,0,-1,end)
   if(!n)return false
   let src=bufA,dst=bufB
   for(const [x,y] of angles){
    n=clip(src,n,dst,x,y,slope,r0+(clearance?margin*Math.hypot(1,slope):.012))
    if(!n)return false
    const swap=src;src=dst;dst=swap
   }
   return true
  }
 })
}

// A shaft entirely inside a closed shell can miss every surface. Require
// matching winding on both sides so an isolated open face does not block it.
export function inside(g,pt){
 if(!g.boundingBox.containsPoint(pt))return false
 const dir=new T.Vector3(.137,.259,1).normalize()
 function winding(){
  let sum=0
  for(const h of g.boundsTree.raycast(new T.Ray(pt,dir),T.DoubleSide)){
   sum+=Math.sign(h.face.normal.dot(dir))
  }
  return sum
 }
 const first=winding()
 if(!first)return false
 dir.negate()
 return Math.sign(first)===Math.sign(winding())
}
export function obstruction(g,shapes,collisionsOnly=false,inner){
 for(const shape of shapes){
  if(shape.kind==='Contact'&&!inner)continue
  if(!collisionsOnly&&shape.kind==='Upper taper'&&shape.axis.z<=0)return 'Too little height'
  if(!collisionsOnly&&shape.kind==='Lower taper'&&shape.axis.z>=0)return 'Inverted lower taper'
  if(!collisionsOnly&&shape.radius&&shape.a.z<shape.radius-.0001)return 'Elbow below plate'
  if(intersects(g.boundsTree,shape,0,inner))return shape.kind+' intersects model'
 }
 const shaft=shapes[0]
 // A cavity strut can run partly inside the wall material. The filtered
 // test above still examines the entire contact through the outer skin.
 if(inner&&(shaft?.kind==='Shaft'||shaft?.kind==='Stick'))return
 if(shaft?.kind==='Stick')return inside(g,shaft.a)?'Stick inside model':undefined
 if(shaft?.kind!=='Shaft')return collisionsOnly?undefined:'Too little height'
 if(inside(g,shaft.a.clone().lerp(shaft.b,.5)))return 'Shaft inside model'
}

// Clip an island's horizontal pixel run (X × layer interval) against a
// support solid. Include each pixel's half-width along Y in every plane.
export function crossesRun(shape,x0,x1,y,dy,z0,z1){
 if(shape.shoulder!=null)return stickSections(shape).some(part=>crossesRun(part,x0,x1,y,dy,z0,z1))
 const {a,radius,axis,length,u,v,r0,r1}=shape
 if(radius){
  const dx=Math.max(0,x0-a.x,a.x-x1),dz=Math.max(0,z0-a.z,a.z-z1)
  return dx*dx+dz*dz+Math.max(0,Math.abs(y-a.y)-dy)**2<=radius*radius
 }
 function corner(i,x,z){
  const X=x-a.x,Y=y-a.y,Z=z-a.z
  bufA[i]=X*u.x+Y*u.y+Z*u.z
  bufA[i+1]=X*v.x+Y*v.y+Z*v.z
  bufA[i+2]=X*axis.x+Y*axis.y+Z*axis.z
 }
 corner(0,x0,z0);corner(3,x1,z0);corner(6,x1,z1);corner(9,x0,z1)
 const slack=Math.abs(axis.y)*dy
 let n=clip(bufA,12,bufB,0,0,1,slack)
 if(!n)return false
 n=clip(bufB,n,bufA,0,0,-1,length+slack)
 let src=bufA,dst=bufB
 const slope=(r1-r0)/length
 for(const [x,y] of angles){
  if(!n)return false
  const extra=dy*Math.abs(x*u.y+y*v.y+slope*axis.y)
  n=clip(src,n,dst,x,y,slope,r0+extra)
  const swap=src;src=dst;dst=swap
 }
 return n>0
}
