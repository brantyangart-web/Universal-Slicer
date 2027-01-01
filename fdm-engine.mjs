// Adapted from the local FDM Lab experiment.
import {reinforce} from './fdm-taper.mjs'
import {clearRows} from './fdm-clearance.mjs'
import {fillPlate} from './fdm-plate.mjs'
import {missing} from './fdm-islands.mjs'
import * as T from 'three'
import {loft,wall} from './fdm-mesh.mjs'
import {index,ray,join} from './geometry.mjs'
export const defaults={raft:true,nozzle:.4,tip:.4,layer:.16,gap:1,spacing:3.6,angle:35,reach:8,limit:6,side:.45,shaft:1.32,fin:false,mode:'Organic'}
export function prepare(raw,lift){
 const g=index(raw.slice()),b=g.boundingBox,c=b.getCenter(new T.Vector3())
 g.translate(-c.x,-c.y,lift-b.min.z)
 g.boundsTree.refit()
 return g
}
export function auto(g,s){
 if(s.gap===0)return auto(g,{...s,gap:1})
 const {min,max}=g.boundingBox,out=[],step=s.spacing/3,pts=[]
 if((max.x-min.x)*(max.y-min.y)/step**2>180000)throw Error('Increase spacing or use a smaller STL.')
 // Center parallel line contacts across flat, bed-visible strips.
 // Bias them half a nozzle toward the free edge, away from the upright.
 if(s.fin&&s.cross){
  const cols=Math.max(1,Math.round((max.x-min.x)/s.spacing))
  const rows=Math.ceil((max.y-min.y)/.15),dy=(max.y-min.y)/rows
  if(cols*rows>250000)throw Error('Increase spacing for the line scan.')
  for(let i=0;i<cols;i++){
   const x=(max.x+min.x)/2+(i-(cols-1)/2)*s.spacing
   let start=0,height=null
   for(let j=0;j<=rows;j++){
    const h=j===rows?null:ray(g,[x,min.y+(j+.5)*dy,-.01],[0,0,1])
    const z=h&&h.point.z>2.6&&h.face.normal.z<-.99999?h.point.z:null
    if(z===height||z!=null&&height!=null&&Math.abs(z-height)<.001)continue
    if(height!=null&&(j-start)*dy>=2.9){
     const width=(j-start)*dy,n=Math.max(1,Math.ceil(width/(s.spacing+1.4)))
     for(let k=0;k<n;k++){
      const bias=n===1&&((start===0)!==(j===rows))?(start===0?-1:1)*Math.min(s.nozzle/2,(width-2.9)/2):0
      const y=min.y+start*dy+width*(k+.5)/n+bias
      const contact=ray(g,[x,y,-.01],[0,0,1])
      if(contact&&Math.abs(contact.point.z-height)<.001)out.push([x,Math.round(y*1e5)/1e5,contact.point.z])
      if(out.length>450)throw Error('Increase spacing for fewer contacts.')
     }
    }
    start=j;height=z
   }
  }
 }
 for(let x=min.x+step/2;x<max.x;x+=step)
 for(let y=min.y+step/2;y<max.y;y+=step){
  const cast=new T.Ray(new T.Vector3(x,y,-.01),new T.Vector3(0,0,1))
  for(const h of s.mode==='Organic'?g.boundsTree.raycast(cast,T.DoubleSide):[g.boundsTree.raycastFirst(cast,T.DoubleSide)])
  if(h&&h.point.z>2.6&&h.face.normal.z<0&&-h.face.normal.z+1e-7>=(s.threshold??.64))pts.push(h.point.toArray())
 }
 pts.sort((a,b)=>a[2]-b[2])
 for(const p of pts)if(!out.some(q=>dist(p,q)<s.spacing-.001&&(s.mode!=='Organic'||Math.abs(p[2]-q[2])<s.spacing*1.6))){
  out.push(p)
  if(out.length>450)throw Error('Over 450 contacts. Increase spacing.')
 }
 if(s.retry&&s.mode==='Organic')recover(g,{...s,sticks:false},out)
 if(s.sticks&&s.mode==='Organic'&&!s.plateOnly){
  const basic=plan(g,out,{...s,sticks:false})
  for(const area of missing(g,s,basic)){
   const v=area.p
   if(!area.hit||v[2]<.9||out.some(p=>dist(p,v)<.18&&Math.abs(p[2]-v[2])<.18))continue
   out.push([...v,null,true])
   if(out.length>550)throw Error('Too many targets. Increase spacing.')
  }
 }
 return out
}
// Keep existing contact indices. Probe nearby underside samples where
// a proposed route is blocked, retaining only improvements to the whole plan.
function recover(g,s,pts){
 let best=plan(g,pts,s)
 if(!best.rejected.length)return pts
 const options=new Map()
 for(const i of best.rejected){
  const p=pts[i],local=[]
  for(const radius of [.55,1.15,1.75])for(let j=0;j<8;j++){
   const x=p[0]+radius*Math.cos(j*Math.PI/4),y=p[1]+radius*Math.sin(j*Math.PI/4)
   const ray=new T.Ray(new T.Vector3(x,y,p[2]-1.35),new T.Vector3(0,0,1))
   for(const h of g.boundsTree.raycast(ray,T.DoubleSide,0,2.7)){
    if(h.face.normal.z>-(s.threshold??.52))continue
    const v=h.point.toArray()
    if(best.tips.some(t=>dist(t.p,v)<1.45&&Math.abs(t.p[2]-v[2])<2))continue
    local.push({v,cost:radius+.8*(v[2]-p[2])+.45*(1+h.face.normal.z)})
   }
  }
  options.set(i,local.sort((a,b)=>a.cost-b.cost))
 }
 for(let pass=0;pass<5;pass++){
  const trial=pts.slice(),used=best.tips.map(t=>t.p)
  for(const i of best.rejected){
   const list=options.get(i)
   while(list?.length){
    const {v}=list.shift()
    if(used.some(q=>dist(q,v)<1.45&&Math.abs(q[2]-v[2])<2))continue
    trial[i]=v;used.push(v);break
   }
  }
  const attempt=plan(g,trial,s)
  const accepted=new Set(attempt.tips.map(t=>t.i))
  if(attempt.tips.length<=best.tips.length||!best.tips.every(t=>accepted.has(t.i)))continue
  for(const t of attempt.tips)pts[t.i]=trial[t.i]
  best=attempt
 }
 return pts
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function plan(g,points,s){
 if(s.gap===0){
  // Preserve body clearance. Only the final end may reach the model.
  const p=plan(g,points,{...s,gap:1,fitZero:true})
  fitContacts(g,p,s)
  return p
 }
 if(!(s.gap>=1&&s.layer>0&&s.tip>=.04&&s.nozzle>0))throw Error('Use a positive nozzle diameter and a tip of at least 0.04 mm.')
 const parts=[],links=[],tips=[],allRoots=[],obstacles=[g]
 let webs=0
 // Later groups slide out first. Earlier groups act as solid obstacles.
 for(const exit of s.mode==='Organic'?['Down','-Y','+Y','+X','-X']:['Down']){
 const roots=[],start=parts.length
 const r=Math.max(s.shaft,2*s.nozzle,s.tip),base=.64
 // Cover every section and its entire downward sweep with overlapping boxes.
 // The model BVH tests triangles, not just vertices or a branch centerline.
 const box=new T.Box3()
 const blocked=()=>obstacles.some(o=>o.boundsTree.shapecast({
  intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>box.intersectsTriangle(t)
 }))
 function free(raw,tip=false){
  const rows=raw.rows,gap=s.gap*s.layer-1e-5
  if(rows[0][2]===0&&g.boundingBox.min.z<.0001&&!clearRows(g,rows,Math.max(s.side,.15)))return false
  for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i]
   const n=Math.ceil(Math.max(.01,dist(a,b),a[3]!==b[3]?Math.abs(a[2]-b[2]):0)/.18)
   const pad=tip?gap:Math.max(gap,s.side)
   for(let k=n-1;k>=0;k--){
    const at=(j,f)=>T.MathUtils.lerp(a[j]||0,b[j]||0,f/n)
    const r=Math.max(at(3,k),at(3,k+1))/2+pad,w=r+Math.max(at(4,k),at(4,k+1))/2
    const ry=r+Math.max(at(5,k),at(5,k+1))/2
    box.min.set(Math.min(at(0,k),at(0,k+1))-w,Math.min(at(1,k),at(1,k+1))-ry,-pad)
    box.max.set(Math.max(at(0,k),at(0,k+1))+w,Math.max(at(1,k),at(1,k+1))+ry,at(2,k+1)+pad)
    if(exit!=='Down'){
     box.min.z=at(2,k)-pad
     const axis=exit[1].toLowerCase(),positive=exit[0]==='+'
     if(positive)box.max[axis]+=10000
     else box.min[axis]-=10000
    }
    if(blocked())return false
   }
  }
  return true
 }
 const foot=([x,y,z],d)=>loft([[x,y,0,d+1.2],[x,y,base,d],[x,y,z,d]])
 function add(kind,raw,a,b){
  const link={kind,a,b,exit,rows:raw.rows}
  parts.push({kind,raw,exit,link});if(a)links.push(link)
 }
 const slope=Math.tan(s.angle*Math.PI/180)
 function escape(q,p){
  if(!p[3]&&free(foot(q,r)))return q
  if(exit!=='Down'&&!p[3])return grow(q)
  // Search for an elbow with a clear descent, nearest offset first.
  const options=[]
  if(p[3])options.push(p[3])
  else for(let radius=.8;radius<=Math.min(12,(q[2]-base)*slope);radius+=.8)
   for(let i=0;i<16;i++)options.push([radius*Math.cos(i*Math.PI/8),radius*Math.sin(i*Math.PI/8)])
  for(const [dx,dy] of options){
   const end=[q[0]+dx,q[1]+dy,q[2]-Math.hypot(dx,dy)/slope-.02]
   if(end[2]<=base+.1||ray(g,[end[0],end[1],-.01],[0,0,1],end[2]+.01))continue
   const elbow=loft([[...end,r],[...q,r]])
   if(free(elbow)&&free(foot(end,r))){
    add('branch',elbow,end,q);return end
   }
  }
 }
 // Propagate candidate centers outward one band at a time. Carry heading
 // so sustained bends are preferred over zigzags. Validate smoothed paths again.
 function grow(q){
  const axis=exit[1]==='X'?0:1,sign=exit[0]==='+'?1:-1
  let front=[{v:q,path:[q],cost:0,heading:0}]
  for(let layer=0;layer<22;layer++){
   const next=new Map()
   for(const state of front)for(const turn of [0,1,-1,2,-2,3,-3]){
    const t=turn*Math.PI/8,v=state.v.slice()
    v[axis]+=sign*1.15*Math.cos(t)
    v[1-axis]+=1.15*Math.sin(t)
    v[2]-=1.15/slope+.035
    if(v[2]<=base+.15)continue
    const cost=state.cost+Math.abs(turn)*.08+Math.abs(turn-state.heading)*.12
    const key=v.slice(0,2).map(x=>Math.round(x*1.5)).join()
    if(next.get(key)?.cost<=cost||!free({rows:[[...v,r],[...state.v,r]]}))continue
    const path=[v,...state.path]
    if(free(foot(v,r))){
     for(let pass=0;pass<3;pass++)for(let i=1;i<path.length-1;i++){
      const mid=path[i].map((x,j)=>(2*x+path[i-1][j]+path[i+1][j])/4)
      if(free({rows:[path[i-1],mid,path[i+1]].map(a=>[...a,r])}))path[i]=mid
     }
     for(let i=1;i<path.length;i++)add('branch',loft([[...path[i-1],r],[...path[i],r]]),path[i-1],path[i])
     return v
    }
    next.set(key,{path,v,cost,heading:turn})
   }
   front=[...next.values()].sort((a,b)=>a.cost-b.cost).slice(0,8)
   if(!front.length)break
  }
 }
 for(const [i,p] of points.entries()){
  // Early contacts need a slope-fitted pad and outward-offset foot.
  // Let fillPlate route them without changing the primary apex path.
  if((p[7]&&s.hybrid)||(p[4]&&!s.hybrid)||tips.some(t=>t.i===i))continue
  const [x,y,z]=p,neck=Math.max(.48,3*s.layer)
  let q,top,cap
  const len=s.fin&&!s.cross?(s.fine?1.25:2)*s.nozzle:0
  const depth=s.fin&&s.cross?Math.max(0,Math.min(2.9,r+2*1.16*slope)-s.tip):0
  for(let step=0;step<=10;step++){
   top=z-s.gap*s.layer-step*s.layer/4
   q=[x,y,top-neck-1.16]
   for(const [w,h] of s.fine&&len?[[len,0],[0,len]]:[[len,depth]]){
    cap=loft([[...q,r],[x,y,top-neck,s.tip,w,h],[x,y,top,s.tip,w,h]])
    if(free(cap,true))break
    cap=null
   }
   if(cap)break
  }
  const path=cap&&q[2]>base+.08&&escape(q,p)
  if(!path){
   continue
  }
  tips.push({i,p,top,exit});add('tip',cap,q,[x,y,top]);roots.push({q:path,d:r,count:1,pinned:!!p[3]||!!p[6]})
 }
 // Highest feasible junction first. Keep a verified straight route to the plate.
 if(s.mode!=='Posts'&&!s.plateOnly){
  let pairs=[]
  function offer(a,b){
   const u=a.q,v=b.q,l=dist(u,v)
   if(a.count+b.count>s.limit||a.pinned||b.pinned||l>s.reach||l<.01)return
   const t=T.MathUtils.clamp(.5+(u[2]-v[2])*slope/(2*l),.12,.88)
   const stretch=s.mode==='Organic'?1.24:1
   const z=Math.min(u[2]-stretch*l*t/slope,v[2]-stretch*l*(1-t)/slope)-.18
   if(z>base+.2)pairs.push({a,b,q:[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t,z]})
  }
  roots.forEach((a,i)=>roots.slice(0,i).forEach(b=>offer(a,b)))
  while(pairs.length){
   pairs.sort((a,b)=>a.q[2]-b.q[2])
   const {a,b,q}=pairs.pop(),count=a.count+b.count,d=r*Math.min(2,Math.sqrt(1+.22*(count-1)))
   const branches=[a,b].map(k=>{
    if(s.mode!=='Organic')return loft([[...q,k.d],[...k.q,k.d]])
    // Slow lateral motion at both ends, preserving the maximum tilt.
    return loft(Array.from({length:11},(_,i)=>{
     const t=i/10,f=t-.23*Math.sin(2*Math.PI*t)/(2*Math.PI)
     return [...q.map((v,j)=>T.MathUtils.lerp(v,k.q[j],j===2?t:f)),k.d]
    }))
   })
   if(!free(foot(q,d))||!branches.every(raw=>free(raw)))continue
   ;[a,b].forEach((k,i)=>{
    add('branch',branches[i],q,k.q);roots.splice(roots.indexOf(k),1)
   })
   pairs=pairs.filter(p=>![a,b].includes(p.a)&&![a,b].includes(p.b))
   const next={q,d,count}
   roots.forEach(k=>offer(next,k));roots.push(next)
  }
 }
 roots.forEach(({q,d})=>add('stem',foot(q,d),[q[0],q[1],0],q))
 if(s.sticks&&s.mode==='Organic'&&!s.plateOnly){
  // Probe existing branches in this exit group only. A single tapered
  // offshoot must sit inside its host and share its entire removal path.
  const hosts=[]
  for(const link of links){
   if(link.exit!==exit||!['stem','branch'].includes(link.kind))continue
   const rows=link.rows
   for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j],n=Math.max(1,Math.ceil((b[2]-a[2])/.38))
    for(let k=0;k<n;k++){
     const v=a.slice(0,3).map((x,m)=>x+(b[m]-x)*k/n)
     if(v[2]>=.38)hosts.push(v)
    }
   }
  }
  const diam=Math.max(s.nozzle*2.4,s.tip,s.minStem||0,s.trunkFloor ? .8 : 0),neck=Math.max(2*s.layer,.32)
  const targets=points.map((p,i)=>({p,i})).sort((a,b)=>Number(!!b.p[4])-Number(!!a.p[4]))
  for(const {p,i} of targets){
   if(p[3]||p[6]||tips.some(t=>t.i===i||dist(t.p,p)<.56&&Math.abs(t.p[2]-p[2])<.6))continue
   const [x,y,z]=p
   const options=[]
   for(const a of hosts){
    const d=dist(a,p),dz=z-a[2]-s.gap*s.layer-neck
    if(dz<1||dz>8||d>dz*slope||d<.12)continue
    options.push({a,d,cost:dz+.45*d})
   }
   options.sort((a,b)=>a.cost-b.cost)
   find:for(let step=0;step<=6&&options.length;step++){
    const top=z-(s.gap+step/4)*s.layer
    for(const {a,d} of options){
     const h=top-neck-a[2]
     if(h<.9||d>h*slope)continue
     const m=Math.min(.65,h*.48)
     const shoulder=[x+(a[0]-x)*m/h,y+(a[1]-y)*m/h,top-neck-m,diam]
     for(const [w,l] of [[s.nozzle*1.25,0],[0,s.nozzle*1.25]]){
      const rows=[[...a,diam],shoulder,[x,y,top-neck,s.tip,w,l],[x,y,top,s.tip,w,l]]
      if(!free({rows},true))continue
      add('stick',loft(rows),a,[x,y,top])
      tips.push({i,p,top,exit,stick:true})
      break find
     }
    }
   }
   // Isolated starts with no reachable host get one narrow post only
   // if its footprint and its full extraction sweep are clear.
   if(p[4]&&!tips.some(t=>t.i===i)&&z<36&&z>2.25){
    const width=Math.max(s.trunkFloor||0,diam,Math.min(r,.9+.018*z))
    outer:for(let step=0;step<=6;step++){
     const top=z-(s.gap+step/4)*s.layer
     for(const [w,l] of [[s.nozzle*1.25,0],[0,s.nozzle*1.25]]){
      const rows=[[x,y,top-neck-.82,width],[x,y,top-neck,s.tip,w,l],[x,y,top,s.tip,w,l]]
      if(!free({rows},true))continue
      const q=rows[0].slice(0,3)
      if(q[2]<=base+.05)continue
      const trunk=foot(q,width)
      if(!free(trunk))continue
      add('stem',trunk,[x,y,0],q);add('stick',loft(rows),q,[x,y,top])
      tips.push({i,p,top,exit,post:true});roots.push({q,d:width,count:1})
      break outer
     }
    }
   }
  }
 }
 if(s.mode==='Web'){
  const edges=[],groups=roots.map((_,i)=>i)
  roots.forEach(({q:a},i)=>roots.slice(0,i).forEach(({q:b},j)=>{
   if(dist(a,b)<=2*s.reach)edges.push({a,b,i,j,l:dist(a,b)})
  }))
  for(const {a,b,i,j,l} of edges.sort((a,b)=>a.l-b.l)){
   if(groups[i]===groups[j]||l<.1)continue
   const h=Math.min(a[2],b[2]),raw=wall(a,b,s.nozzle*1.12,h)
   if(!free(raw))continue
   const old=groups[i]
   groups.forEach((v,k)=>{if(v===old)groups[k]=groups[j]})
   add('web',raw,[a[0],a[1],h],[b[0],b[1],h]);webs++
  }
 }
 if(s.reinforce)reinforce(parts.slice(start),s,rows=>free({rows}))
 allRoots.push(...roots.map(k=>({...k,exit})))
 if(parts.length>start&&s.mode==='Organic')obstacles.push(index(join(parts.slice(start).map(p=>p.raw))))
 if(tips.length===points.length)break
 }
 if(s.hybrid){
  const start=parts.length
  fillPlate(g,points,s,parts,tips,allRoots)
  if(s.reinforce)reinforce(parts.slice(start),s,rows=>clearRows(g,rows,s.side))
 }
 const rejected=points.map((_,i)=>i).filter(i=>!tips.some(t=>t.i===i))
 const bases=connectBases(g,allRoots,s,parts,links)
 return {parts,links,rejected,tips,roots:allRoots,webs,bases,raw:join(parts.map(p=>p.raw))}
}


// A low, open raft. Prefer short strips inside one removal group, then
// thinner ties between groups. Cut the ties before sliding groups away.
function connectBases(g,roots,s,parts,links){
 const groups=roots.map((_,i)=>i),edges=[]
 let ties=0
 if(s.raft)roots.forEach((a,i)=>roots.slice(0,i).forEach((b,j)=>{
  const l=dist(a.q,b.q),tie=a.exit!==b.exit
  edges.push({i,j,l,tie,cost:l*(tie?1.65:1)})
 }))
 const box=new T.Box3()
 for(const {i,j,l,tie} of edges.sort((a,b)=>a.cost-b.cost)){
  if(groups[i]===groups[j])continue
  const a=roots[i].q,b=roots[j].q,w=s.nozzle*(tie?3:5.5)
  const h=Math.min(.62,.2+s.layer*(tie?1:2))
  const pad=w/2+Math.max(s.side,s.gap*s.layer)
  let clear=true
  const n=Math.ceil(l/.35)
  for(let k=0;k<=n;k++){
   const x=T.MathUtils.lerp(a[0],b[0],k/(n||1)),y=T.MathUtils.lerp(a[1],b[1],k/(n||1))
   box.min.set(x-pad-.18,y-pad-.18,-s.side)
   box.max.set(x+pad+.18,y+pad+.18,h+Math.max(s.side,s.gap*s.layer))
   if(g.boundsTree.shapecast({intersectsBounds:v=>v.intersectsBox(box),intersectsTriangle:t=>box.intersectsTriangle(t)})){clear=false;break}
  }
  if(!clear)continue
  const old=groups[i]
  groups.forEach((v,k)=>{if(v===old)groups[k]=groups[j]})
  if(l<.01)continue
  const kind=tie?'tie':'raft',exit=tie?'Cut':roots[i].exit
  const raw=wall(a,b,w,h)
  parts.push({kind,raw,exit})
  links.push({kind,exit,a:[a[0],a[1],h],b:[b[0],b[1],h]})
  if(tie)ties++
 }
 return {count:new Set(groups).size,ties}
}

// Clip local triangles to the same 20-sided XY footprint used by loft().
// The lowest surviving vertex is the first surface the end can reach.
// A side-exit end must also clear the full horizontal sweep.
function fitContacts(g,p,s){
 const radius=s.tip/2,unit=Array.from({length:20},(_,i)=>{
  const a=i*Math.PI/10
  return [Math.cos(a),Math.sin(a),radius*Math.cos(Math.PI/20)]
 })
 const earlier=[g]
 const groups=[...new Set(p.parts.map(v=>v.exit))]
 for(const exit of groups){
  if(exit==='Cut')continue
  const parts=p.parts.filter(v=>v.exit===exit)
  for(const part of parts){
   if(!['tip','stick'].includes(part.kind))continue
   const {link}=part,[x,y,old]=link.b
   const t=p.tips.find(t=>t.p[0]===x&&t.p[1]===y&&t.top===old)
   if(!t)continue
   const end=link.rows.at(-1),dx=(end[4]||0)/2,dy=(end[5]||0)/2
   const planes=unit.map(([a,b,d])=>[a,b,d+dx*Math.abs(a)+dy*Math.abs(b)])
   let top=t.p[2]
   const clip=(tree,sweep)=>{
    const box=new T.Box3(new T.Vector3(x-radius-dx,y-radius-dy,old-.00001),new T.Vector3(x+radius+dx,y+radius+dy,top+.00001))
    let cuts=planes
    if(sweep&&exit!=='Down'){
     const i=exit[1]==='X'?0:1,sign=exit[0]==='+'?1:-1
     box[sign>0?'max':'min'].setComponent(i,sign*1e6)
     cuts=planes.filter(n=>n[i]*sign<1e-8)
    }
    tree.boundsTree.shapecast({
     intersectsBounds:b=>box.intersectsBox(b),
     intersectsTriangle:tri=>{
      if(!box.intersectsTriangle(tri))return false
      let poly=[tri.a,tri.b,tri.c].map(v=>[v.x-x,v.y-y,v.z])
      for(const [a,b,d] of cuts){
       const next=[]
       for(let j=0;j<poly.length;j++){
        const u=poly[j],v=poly[(j+1)%poly.length]
        const f=a*u[0]+b*u[1]-d,h=a*v[0]+b*v[1]-d
        if(f<=0)next.push(u)
        if((f>0)!==(h>0))next.push(u.map((q,k)=>q+(v[k]-q)*f/(f-h)))
       }
       poly=next
       if(!poly.length)break
      }
      if(poly.some(v=>v[2]>=old-1e-6))for(const v of poly)top=Math.min(top,v[2])
      return false
     }
    })
   }
   clip(g,false)
   const target=top
   if(exit!=='Down')for(const tree of earlier)clip(tree,true)
   if(top<=old+.001||top<target-.001)continue
   // Preserve the nozzle-width footprint until the actual surface.
   const rows=[...link.rows,[x,y,top,s.tip,2*dx,2*dy]]
   part.raw=loft(rows);link.rows=rows;link.b=[x,y,top]
   t.top=top;t.contact=true
  }
  if(parts.length)earlier.push(index(join(parts.map(v=>v.raw))))
 }
 p.raw=join(p.parts.map(v=>v.raw))
}
