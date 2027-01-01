import {Vector3,Ray,DoubleSide} from 'three'

// A sparse mask in the stroke plane merges differently aligned brush grids.
// Store separate sheets at each pixel so even coincident projections can
// have independent outlines. A pixel retains a live surface sample.
const dx=[1,0,-1,0],dy=[0,1,0,-1]
const key=(x,y)=>x+','+y
function raster({cells,u,v,normal,origin,step}){
 const pitch=.6*step,columns=new Map(),pixels=[],delta=new Vector3()
 for(const c of cells){
  delta.subVectors(c.point,origin)
  const x=delta.dot(u)/pitch,y=delta.dot(v)/pitch,z=delta.dot(normal)
  const r=Math.max(.76*c.step/pitch,.76)
  for(let i=Math.ceil(x-r);i<=x+r;i++)for(let j=Math.ceil(y-r);j<=y+r;j++){
   const dist=(x-i)**2+(y-j)**2
   if(dist>r*r)continue
   const id=key(i,j)
   let list=columns.get(id)
   if(!list)columns.set(id,list=[])
   const old=list.find(p=>Math.abs(p.z-z)<step*1.6&&p.c.normal.dot(c.normal)>.15)
   if(!old){
    const p={i,j,c,z,dist,next:[],seen:0}
    list.push(p);pixels.push(p)
   }else if(dist<old.dist){old.c=c;old.z=z;old.dist=dist}
  }
 }
 // Link the closest compatible heights, reciprocally, across pixel sides.
 for(const p of pixels)for(let k=0;k<2;k++){
  const list=columns.get(key(p.i+dx[k],p.j+dy[k]))
  if(!list)continue
  let next=null,best=step*1.75
  for(const q of list){
   const d=Math.abs(p.z-q.z)
   if(d<best&&!q.next[k+2]&&p.c.normal.dot(q.c.normal)>.1){next=q;best=d}
  }
  if(next){p.next[k]=next;next.next[k+2]=p}
 }
 return {pixels,pitch,columns}
}

// Walk exposed sides with the paint on the left. This includes inner holes,
// disconnected dabs and concavities. Touching only at a corner stays separate.
function* loops(pixels){
 for(const start of pixels)for(let side=0;side<4;side++){
  if(start.next[side]||start.seen&(1<<side))continue
  let p=start,k=side
  const path=[]
  do{
   p.seen|=1<<k
   path.push(p.c)
   k=(k+1)%4
   while(p.next[k]){
    p=p.next[k]
    k=(k+3)%4
   }
  }while(!(p.seen&(1<<k)))
  yield path
 }
}

// The mask supplies topology only. Smooth sub-cell stair steps in world
// space, then fit the inset path to the actual painted sheet. A probe
// outside a narrow patch falls back to its nearest live sample.
function contours(brush,chart){
 const {pixels,pitch,columns}=raster(chart)
 const {origin,u,v,step}=chart,delta=new Vector3(),probe=new Ray()
 function fit(point,c){
  delta.subVectors(point,origin)
  const x=Math.round(delta.dot(u)/pitch),y=Math.round(delta.dot(v)/pitch)
  let nearest=c,dist=c.point.distanceToSquared(point)
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
   const list=columns.get(key(i,j))
   if(!list)continue
   for(const {c:q} of list){
    const d=q.point.distanceToSquared(point)
    if(d<dist&&q.normal.dot(c.normal)>.25){dist=d;nearest=q}
   }
  }
  const {point:base,normal,stroke}=nearest
  if(dist>step*step*1.9)return {point:base,c:nearest}
  const reach=step*.65
  probe.origin.copy(point).addScaledVector(normal,delta.subVectors(base,point).dot(normal)+reach)
  probe.direction.copy(normal).negate()
  const hit=brush.g.boundsTree.raycastFirst(probe,DoubleSide,0,reach*2)
  const ok=brush.accepts(hit,stroke)&&stroke.clip.distanceToPoint(hit.point)>=-.001&&
   hit.face.normal.dot(normal)>.25&&hit.point.distanceToSquared(base)<step*step*1.9
  return {point:ok?hit.point:base,c:nearest}
 }
 const paths=[]
 for(const path of loops(pixels)){
  const n=path.length
  // Disregard pinholes at the resolution of the sampling lattice.
  if(n<=6&&pixels.length>4)continue
  const width=Math.min(4,Math.floor(n/5))
  const smooth=path.map((c,i)=>{
   const p=new Vector3()
   for(let d=-width;d<=width;d++)p.add(path[(i+d+n)%n].point)
   return p.divideScalar(width*2+1)
  })
  const offset=Math.min(brush.inset,n*pitch*.09)
  const points=smooth.map((p,i)=>{
   const c=path[i],w=Math.max(1,width)
   const tangent=smooth[(i+w)%n].clone().sub(smooth[(i-w+n)%n])
   const inward=new Vector3().crossVectors(c.normal,tangent).normalize()
   // The centers of outermost painted cells are already inside by about
   // half a sample. Account for that before adding tip clearance.
   const pos=p.clone().addScaledVector(inward,Math.max(0,offset-.45*c.step))
   return fit(pos,c)
  })
  points.push(points[0])
  let length=0
  const distances=points.map(({point},i)=>{
   if(i)length+=point.distanceTo(points[i-1].point)
   return length
  })
  paths.push({points,length,distances,fit})
 }
 return paths
}

function outlines(brush){
 const {cells,inset,cache}=brush
 if(cache?.cells===cells&&cache.count===cells.length&&cache.inset===inset)return cache.paths
 const charts=[]
 for(const c of cells){
  let chart=charts.find(q=>q.normal.dot(c.stroke.normal)>.4&&q.normal.dot(c.normal)>.2)
  if(!chart){
   const {u,v,origin,normal}=c.stroke
   chart={u,v,origin,normal,cells:[],step:0}
   charts.push(chart)
  }
  chart.cells.push(c)
  chart.step=Math.max(chart.step,c.step)
 }
 const paths=charts.flatMap(chart=>contours(brush,chart))
 brush.cache={cells,count:cells.length,inset,paths}
 return paths
}

export function rimLayout(brush,spacing,insert){
 const outline=[]
 for(const {points,length,distances,fit} of outlines(brush)){
  for(const {point} of points)outline.push(point)
  // Divide the complete perimeter into equal intervals including the seam.
  const count=Math.max(1,Math.round(length/spacing))
  // A sharp bend between two contacts shortens their chord. Slide the
  // entire sequence around the loop so the bend receives a tip whenever
  // possible. The arc pitch stays identical, including across the seam.
  let best,cost=Infinity
  const pitch=length/count
  for(const phase of [0,.5,.25,.75,.125,.375,.625,.875]){
   const sample=[]
   let k=1
   for(let i=0;i<count;i++){
    const t=pitch*(i+phase)
    while(distances[k]<t)k++
    const a=points[k-1],b=points[k]
    const f=(t-distances[k-1])/Math.max(1e-10,distances[k]-distances[k-1])
    sample.push({point:a.point.clone().lerp(b.point,f),c:f<.5?a.c:b.c})
   }
   let penalty=0
   for(let i=0;i<count;i++){
    const chord=sample[i].point.distanceTo(sample[(i+1)%count].point)
    penalty+=(pitch-chord)**2
   }
   if(penalty<cost){best=sample;cost=penalty}
   if(count<3||cost<.003*pitch*pitch)break
  }
  for(const {point,c} of best)insert(fit(point,c).point)
 }
 return outline
}
