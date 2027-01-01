// Adapted from the local FDM Lab experiment.
import * as T from 'three'
const Z=new T.Vector3(0,0,1)
const clamp=(a,b,c)=>Math.max(b,Math.min(c,a))
export function rotateTo(raw,up){
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(...up).normalize(),Z)
 return new T.BufferAttribute(raw.slice(),3).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).array
}
// Compact face records hold a unit normal, area and centroid. Sample by
// area so tessellation density doesn't make small details dominate.
function faces(raw){
 const all=new Float64Array(raw.length/9*7)
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),cross=a.clone()
 let total=0,n=0
 for(let i=0;i<raw.length;i+=9){
  a.fromArray(raw,i);b.fromArray(raw,i+3);c.fromArray(raw,i+6)
  cross.subVectors(b,a).cross(c.sub(a))
  const area=cross.length()/2
  if(!area)continue
  cross.divideScalar(2*area).toArray(all,n)
  all[n+3]=area;total+=area
  for(let j=0;j<3;j++)all[n+4+j]=(raw[i+j]+raw[i+j+3]+raw[i+j+6])/3
  n+=7
 }
 if(!total)throw Error('No usable surface')
 const full=all.subarray(0,n)
 if(n<=7*8192)return {full,sample:full,total}
 const sample=new Float64Array(8192*7),stride=total/8192
 let k=0,end=full[3]
 for(let i=0;i<8192;i++){
  while(end<(i+.5)*stride){k+=7;end+=full[k+3]}
  for(let j=0;j<7;j++)sample[i*7+j]=full[k+j]
  sample[i*7+3]=stride
 }
 return {full,sample,total}
}
export function search(raw,mode='FDM',lift=5,maxTilt=180,angle=40,extraAxes=[]){
 if(!Number.isFinite(maxTilt)||maxTilt<0||maxTilt>180)throw Error('Tilt must be between 0 and 180 degrees.')
 if(!raw.length||raw.length%9!==0)throw Error('Expected triangle coordinates.')
 const allowed=v=>v[2]>=Math.cos(maxTilt*Math.PI/180)-1e-10
 const start=performance.now(),{full,sample,total}=faces(raw)
 const resin=mode==='Resin',threshold=Math.sin(angle*Math.PI/180)
 const hist=new Float64Array(96)
 function score(up,exact=false){
  const [x,y,z]=up,f=exact?full:sample
  let min=Infinity,max=-Infinity
  const coords=exact||sample===full?raw:sample,step=coords===raw?3:7
  for(let i=step===3?0:4;i<coords.length;i+=step){
   const h=x*coords[i]+y*coords[i+1]+z*coords[i+2]
   if(h<min)min=h
   if(h>max)max=h
  }
  const height=max-min,scale=95/Math.max(height,.00001)
  let area=0,travel=0,flat=0,peak=0,sum=0
  hist.fill(0)
  for(let i=0;i<f.length;i+=7){
   const d=-(x*f[i]+y*f[i+1]+z*f[i+2])
   if(!resin&&d<=threshold)continue
   const h=x*f[i+4]+y*f[i+5]+z*f[i+6]-min
   const projected=d*f[i+3]
   if(resin)hist[clamp(Math.floor(h*scale),0,95)]+=projected
   if(d<=threshold||(!resin&&lift===0&&h<.001&&d>.99999))continue
   area+=projected;travel+=projected*h
   if(d>.97)flat+=projected
  }
  if(resin)for(const v of hist){sum+=v;peak=Math.max(peak,sum)}
  const cost=resin?area+.32*flat+.42*peak+.07*Math.sqrt(total)*height:
    area+.55*travel/Math.sqrt(total)+.0015*Math.sqrt(total)*height
  return {up,area,height,peak,cost}
 }
 const axes=[[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]]
 const samples=axes.slice()
 for(let i=0;i<256;i++){
  const z=1-(2*i+1)/256,r=Math.sqrt(1-z*z),t=i*2.399963229728653
  samples.push([r*Math.cos(t),r*Math.sin(t),z])
 }
 // Preserve exact planar seating on arbitrary imported orientations.
 const largest=[]
 for(let i=0;i<full.length;i+=7)if(largest.length<10||full[i+3]>largest.at(-1).area){
  largest.push({area:full[i+3],up:[-full[i],-full[i+1],-full[i+2]]})
  largest.sort((a,b)=>b.area-a.area);largest.length=Math.min(10,largest.length)
 }
 samples.push(...largest.map(t=>t.up))
 if(maxTilt>0&&maxTilt<180){
  const angle=maxTilt*Math.PI/180
  for(let k=0;k<32;k++)samples.push([Math.sin(angle)*Math.cos(k*Math.PI/16),Math.sin(angle)*Math.sin(k*Math.PI/16),Math.cos(angle)])
 }
 const coarse=samples.filter(allowed).map(u=>score(u)).sort((a,b)=>a.cost-b.cost),seeds=[]
 for(const row of coarse){
  if(seeds.every(s=>new T.Vector3(...s.up).dot(new T.Vector3(...row.up))<.94))seeds.push(row)
  if(seeds.length===4)break
 }
 const finalist=[...axes.filter(allowed),...extraAxes.filter(allowed),...coarse.slice(0,4).map(t=>t.up)]
 let tested=coarse.length
 for(let best of seeds){
  for(const step of [7,3,1,.35]){
   const u=new T.Vector3(...best.up),a=u.clone().cross(Math.abs(u.z)>.9?new T.Vector3(1,0,0):Z).normalize(),b=u.clone().cross(a)
   for(let i=0;i<8;i++){
    const v=u.clone().addScaledVector(a,Math.cos(i*Math.PI/4)*step*Math.PI/180).addScaledVector(b,Math.sin(i*Math.PI/4)*step*Math.PI/180).normalize()
    if(!allowed(v.toArray()))continue
    const candidate=score(v.toArray());tested++
    if(candidate.cost<best.cost)best=candidate
   }
  }
  finalist.push(best.up)
 }
 const rows=[...new Map(finalist.map(v=>[v.join(),v])).values()].map(v=>score(v,true))
 const original=rows[0]
 const ranked=rows.filter(r=>r.area<=original.area+1e-7).sort((a,b)=>a.cost-b.cost)
 return {original,best:ranked[0],ranked,candidates:rows,tested,ms:Math.round(performance.now()-start)}
}
