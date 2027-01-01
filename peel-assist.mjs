// Fast screening pass for new resin contacts only. Full per-layer benchmark in resin-physics/.
// Units are mm, N and MPa. The swept band represents a tilting vat, not a measured firmware curve.
import {grid,Slicer} from './slice.mjs'
import {dims,audit,relation,ray,postShapes,startPoint} from './geometry.mjs'
import {nearBody} from './solids.mjs'
import {strength} from './strength.mjs'
import {baseMode,contactEnds} from './contact-fit.mjs'
import {raftProfile} from './raft.mjs'

const span=14
function sweep(mask,layout,dist,bins){
 const {pitch:p,w,h}=layout
 dist.fill(0);bins.fill(0)
 for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
  if(mask[i])dist[i]=Math.min(dist[i-1]+1,dist[i-w]+1,dist[i-w-1]+1.414,dist[i-w+1]+1.414)
 }
 // Distance to a free edge approximates the hydraulic radius of a local patch.
 // For a disk, the mean of .75*d² is R²/8, the mean Reynolds shape solution.
 for(let y=h-2;y>0;y--){
  const band=3*Math.floor((y+.5)*p)
  for(let i=(y+1)*w-2;i>y*w;i--)if(mask[i]){
   const d=dist[i]=Math.min(dist[i],dist[i+1]+1,dist[i+w]+1,dist[i+w-1]+1.414,dist[i+w+1]+1.414)
   const u=.75*((d-.5)*p)**2
   const pressure=Math.min(.1,.0025+.000972*u)
   const force=pressure*p*p
   bins[band]+=force;bins[band+1]+=force*((i%w+.5)*p);bins[band+2]+=force*((y+.5)*p)
  }
 }
}
function reactions(bins,pads,z){
 const active=pads.filter(q=>q.z<=z)
 if(!active.length)return
 let K=0,cx=0,cy=0
 for(const q of active){K+=q.k;cx+=q.k*q.x;cy+=q.k*q.y}
 cx/=K;cy/=K
 let xx=.64*K,yy=.64*K,xy=0
 for(const q of active){
  const x=q.x-cx,y=q.y-cy
  xx+=q.k*x*x;yy+=q.k*y*y;xy+=q.k*x*y
 }
 const det=xx*yy-xy*xy
 let f=0,mx=0,my=0
 for(let b=0;b<bins.length;b+=3){
  const prev=b-3*span
  f+=bins[b]-(prev>=0?bins[prev]:0)
  mx+=bins[b+1]-(prev>=0?bins[prev+1]:0)
  my+=bins[b+2]-(prev>=0?bins[prev+2]:0)
  if(f<=.001||b<3*(span-1)&&b+3<bins.length)continue
  const ax=(yy*(mx-cx*f)-xy*(my-cy*f))/det,ay=(xx*(my-cy*f)-xy*(mx-cx*f))/det
  for(const q of active){
   const demand=q.k*(f/K+(q.x-cx)*ax+(q.y-cy)*ay)
   q.risk=Math.max(q.risk,demand/q.cap)
  }
 }
}
function broad(g,xyz,base){
 const [x,y,z]=xyz
 const h=ray(g,[x,y,z-.26],[0,0,1],.52)
 if(!h||h.face.normal.z>(base?-.35:-.60))return false
 let count=0
 for(const [i,j] of [[.45,0],[-.45,0],[0,.45],[0,-.45]]){
  const a=ray(g,[x+i,y+j,z-.80],[0,0,1],1.60)
  if(a&&a.face.normal.z<-.32)count++
 }
 return count>=(base?2:3)
}
export function allowsPeelAssist(s,types){
 return s.smart!==0&&s.purpose!==1&&s.tip===.20&&s.bite===.12&&
  (!types||Object.keys(strength).every(k=>types[k].contact===strength[k].contact))
}
export function peelAssist(raw,g,j,prior,added,burden){
 const s=j.settings.Resin
 if(j.mode!=='Resin'||s.peelAssist!==1||!allowsPeelAssist(s,j.resinTypes)||!added.length||!burden)return 0
 const base=baseMode(s,burden),posts=prior.concat(added),r=raftProfile(j)
 const job={...j,posts,raft:j.raft||j.autoRaft&&g.boundingBox.min.z>r.height+r.lip&&{}}
 const links=relation(job),own=new Set(added)
 const {min,max}=g.boundingBox
 const dz=Math.max(s.layer,max.z/64)
 if(dz>max.z||max.z<=0)return 0
 const layout=grid([raw],dz,Math.max(.22,(max.x-min.x)/154,(max.y-min.y)/154),j.pose)
 const pads=[]
 for(const e of contactEnds(job,links)){
  const {p,d,top,xyz}=e
  if(!top||p.bridge||p.stick||p.tipLink)continue
  const [x,y,z]=xyz,[i,l,h]=p.high
  const cos=Math.max(.25,Math.abs(z-h)/Math.max(.001,Math.hypot(x-i,y-l,z-h)))
  const shaft=dims(job,p,links).trunk
  const k=cos*cos/(Math.max(1,z-startPoint(p,links)[2])/shaft**2+1.6/(d*shaft))
  pads.push({e,x:x-layout.x0,y:y-layout.y0,z,k,cap:Math.PI*d*d*cos,risk:0})
 }
 if(!pads.length)return 0
 const sl=new Slicer(raw,layout),mask=new Uint8Array(layout.w*layout.h)
 const dist=new Float32Array(mask.length),bins=new Float64Array(3*Math.ceil(layout.h*layout.pitch))
 for(let i=0;i<layout.n;i++){
  const z=(i+.5)*dz
  if(z<min.z||z>max.z)continue
  mask.fill(0)
  if(sl.paint(i,mask,1))continue
  sweep(mask,layout,dist,bins)
  reactions(bins,pads,z)
 }
 let changed=0
 const budget=base ? .20 : .16
 let spare=budget*pads.reduce((v,q)=>v+q.e.d**2,0)
 for(const {risk,e:{p,xyz,d,nearest}} of pads.sort((a,b)=>b.risk-a.risk)){
  if(!own.has(p)||p.manual||p.replaces||p.size<=0||p.reason==='Surface')continue
  if(risk>0&&risk<.30&&d>=.199&&d<=.201&&nearest<1.10&&p.reason==='Overhang'){
   const q={...p,contact:.18/p.size}
   if(!audit(job,g,[q],links).size){p.contact=q.contact;changed++}
   continue
  }
  if(nearest<.65||risk<(base ? .68 : .86)||d>=.4||!broad(g,xyz,base))continue
  const maxTip=base ? .375 : .25
  let target=Math.min(maxTip,Math.ceil(d*Math.sqrt(risk/(base ? .61 : .78))*40)/40)
  for(;target>d+.012;target-=.025){
   const cost=target**2-d**2
   if(cost>spare||target>dims(job,p,links).stem*.75)continue
   const q={...p,contact:target/p.size}
   if(audit(job,g,[q],links).size||nearBody(g,postShapes(job,q,links),s.clearance))continue
   p.contact=q.contact;changed++;spare-=cost
   break
  }
 }
 return changed
}

