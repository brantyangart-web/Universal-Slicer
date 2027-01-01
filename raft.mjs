// Fanatic 4 reference section (mm): (0,0) → (2,1.998) → (1,1.998) → (0,.998).
// Fit the section to this part's feet. The shelf is a percentage of flare.
export const easyReleaseRaft=Object.freeze({margin:.6,thickness:1,flare:2,lip:1,shelfPercent:50})
export const legacyRaft=Object.freeze({margin:2,thickness:.8,flare:1.5,lip:.6,shelfPercent:25})

// Offset each footprint corner by a 64-point
// circle, then use the same hull indices for all levels of the bevel.
export function hull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 if(sorted.length<2)return sorted
 function half(list){
  const out=[]
  for(const p of list){
   while(out.length>=2){
    const b=out.at(-1),a=out.at(-2)
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0])+1e-10)break
    out.pop()
   }
   out.push(p)
  }
  return out.slice(0,-1)
 }
 return half(sorted).concat(half(sorted.reverse()))
}
export function raftProfile(j){
 const s=j.settings[j.mode]
 if(j.mode==='Resin')return {height:s.thickness,lip:s.lip,margin:s.margin,flare:s.flare,shelf:s.flare*(s.shelfPercent??legacyRaft.shelfPercent)/100,footHeight:.6}
 const w=Math.round(11250*s.nozzle)/10000
 const layers=(z,min)=>Math.max(min,Math.ceil(z/s.layer-1e-5))*s.layer
 return {height:layers(1.5*w,3),lip:0,margin:Math.max(1.5,4*w),flare:Math.max(1,3*w),footHeight:layers(2*w,4)}
}
const disk=Array.from({length:64},(_,i)=>[Math.cos(i*Math.PI/32),Math.sin(i*Math.PI/32)])
export function raftRings(j){
 const shape=j.raftShapes?.[j.mode]||'HULL'
 let pts=j.raft.outline
 let {height:h,margin,lip,flare,shelf}=raftProfile(j)
 if(shape!=='HULL'){
  let x=Infinity,y=x,X=-x,Y=-x
  for(const [u,v] of pts){x=Math.min(u,x);y=Math.min(v,y);X=Math.max(u,X);Y=Math.max(v,Y)}
  if(shape==='BOX')pts=[[x,y],[X,y],[X,Y],[x,Y]]
  if(shape==='ROUND'){
   const a=(x+X)/2,b=(y+Y)/2
   margin+=pts.reduce((r,[u,v])=>Math.max(r,Math.hypot(u-a,v-b)),0)
   pts=[[a,b]]
  }
 }
 const corners=hull(pts.flatMap(([x,y])=>disk.map(([u,v])=>[x+margin*u,y+margin*v,u,v])))
 const ring=(extra,z)=>corners.map(([x,y,u,v])=>[x+extra*u,y+extra*v,z])
 if(j.mode==='FDM')return [ring(flare,0),ring(flare,h*.25),ring(0,h)]
 const rings=[ring(0,0),ring(flare,h+lip)]
 if(lip>0)rings.push(ring(flare-shelf,h+lip),ring(0,h))
 return rings
}
export function raftMesh(j){
 const rings=raftRings(j),n=rings[0].length
 const out=new Float32Array((rings.length*2*n-4)*9)
 let k=0
 function tri(a,b,c){out.set(a,k);out.set(b,k+3);out.set(c,k+6);k+=9}
 for(let i=0;i<n;i++){
  const next=(i+1)%n
  for(let t=1;t<rings.length;t++){
   const a=rings[t-1],b=rings[t]
   tri(a[i],a[next],b[next]);tri(a[i],b[next],b[i])
  }
  if(i&&next){
   const a=rings[0],b=rings.at(-1)
   tri(a[0],a[next],a[i]);tri(b[0],b[i],b[next])
  }
 }
 return out
}
