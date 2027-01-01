import {Vector3,Ray,DoubleSide,Plane} from 'three'
import {index} from './geometry.mjs'
import {SurfaceBrush} from './surface.mjs'

const neighbors=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]
const key=(a,b)=>a+','+b
// A triangular lattice projected onto each downward-facing sheet. Keep
// downhill samples across angle changes. Recast only if the pitch changes.
function sample(g,step,progress){
 const {min,max}=g.boundingBox
 const dy=step*Math.sqrt(3)/2,cols=new Map(),cells=[]
 const stroke={u:new Vector3(1,0,0),v:new Vector3(0,-1,0),normal:new Vector3(0,0,-1),
  origin:new Vector3(min.x+step*.25,max.y-dy*.5,min.z-.01),clip:new Plane(new Vector3(0,0,1),1e9)}
 const ray=new Ray(new Vector3(),new Vector3(0,0,1))
 for(let b=0;b*dy+dy*.5<max.y-min.y;b++){
  const y=stroke.origin.y-dy*b
  for(let a=-Math.floor(b/2);;a++){
   const x=stroke.origin.x+step*(a+b*.5)
   if(x>=max.x)break
   ray.origin.set(x,y,min.z-.1)
   const hits=g.boundsTree.raycast(ray,DoubleSide).sort((l,r)=>l.distance-r.distance)
   let prev=-Infinity,winding=0
   for(const h of hits){
    if(h.distance-prev<.0001)continue
    prev=h.distance
    const normal=h.face.normal,outside=winding===0
    winding+=normal.z<0?1:-1
    if(!outside||-normal.z<.00001)continue
    const cell={a,b,point:h.point,normal,step,stroke,done:false}
    let list=cols.get(key(a,b))
    if(!list)cols.set(key(a,b),list=[])
    list.push(cell);cells.push(cell)
    if(cells.length>420000)throw Error('Too many surfaces. Increase spacing.')
   }
  }
  if(b%20===0)progress(.65*b*dy/Math.max(dy,max.y-min.y))
 }
 return {step,dy,cells,cols}
}
function regions({step,dy,cells,cols},angle){
 const threshold=Math.max(.00001,Math.sin(angle*Math.PI/180)-.000001)
 const patches=[],offset=new Vector3()
 let eligible=0
 for(const cell of cells){
  cell.done=-cell.normal.z<threshold
  if(!cell.done)eligible++
 }
 if(eligible>220000)throw Error('Too many surfaces. Increase the overhang angle.')
 for(const cell of cells){
  if(cell.done)continue
  cell.done=true
  let size=0
  const set=[cell]
  for(const c of set){
   size+=step*dy/Math.max(.1,-c.normal.z)
   for(const [u,v] of neighbors)for(const other of cols.get(key(c.a+u,c.b+v))||[]){
    if(other.done||c.normal.dot(other.normal)<.25)continue
    offset.subVectors(other.point,c.point)
    if(Math.abs(offset.z)>step*2.4||Math.abs(offset.dot(c.normal))>.68*step)continue
    other.done=true;set.push(other);break
   }
  }
  if(set.length>=4)patches.push({size,set})
 }
 return patches
}

// One session per preview. SurfaceBrush caches the contour by cell identity,
// so spacing changes usually only need a fresh distribution along the curve.
export function traceSession(raw,posts=[]){
 const g=index(raw),{min,max}=g.boundingBox
 const baseStep=Math.sqrt((max.x-min.x)*(max.y-min.y)/65000)
 let samples,prevAngle,groups,mask,patches,surface
 return (options,progress=()=>{})=>{
  const {angle,area,rimSpacing,spacing,rim,interior,inset=.22}=options
  if(![angle,area,rimSpacing,spacing].every(Number.isFinite)||angle<0||angle>90||area<0||Math.min(spacing,rimSpacing)<.35)throw Error('Invalid tracing settings.')
  const step=Math.max(.14,Math.min(.28,rimSpacing/5,spacing/6),baseStep)
  if(samples?.step!==step){
   samples=sample(g,step,progress);prevAngle=undefined
  }
  if(prevAngle!==angle){
   groups=regions(samples,angle);prevAngle=angle;mask=null
  }
  const active=groups.filter(group=>group.size>=area)
  // At a fixed angle, area filtering is monotonic. Equal counts give
  // exactly the same subset of patches.
  if(!mask||patches!==active.length){
   mask=new SurfaceBrush(g,{offset:0,length:raw.length},{angle:90-angle})
   surface=0;patches=active.length
   for(const {set,size} of active){
    surface+=size
    for(const c of set)mask.cells.push(c)
   }
  }
  Object.assign(mask,{rimSpacing,spacing,inset,rim,interior})
  progress(.74)
  const result=mask.layout(posts)
  progress(1)
  return {...result,patches,surface,step,rimCount:rim?result.rimCount:0,interiorCount:interior?result.interiorCount:0}
 }
}
export function traceOverhangs(raw,options,posts=[],progress){
 return traceSession(raw,posts)(options,progress)
}

