// Layerwise resin release screen. The SI and mm conversions match the independent
// offline Reynolds solver in resin-physics. Treat all material constants as estimates.
import {grid,Slicer} from './slice.mjs'
import {relation,startPoint,dims} from './geometry.mjs'

export const releaseCases=Object.freeze({
 reference:[.54,1.2,.20,2.5,10,14,4],
 gentle:[.32,.70,.24,1.3,4,9,6],
 stiff:[.80,1.70,.18,4,18,20,2.5],
 parallel:[.54,1.2,.20,2.5,10,10000,4]
})

// Printed components can join but can never split. Keep earlier vent paths even
// when a later section closes over a vent. The frame is always outside the part.
function topology(g,mask,queue,air){
 const {w,h}=g,neighbors=air?[-1,1,w,-w]:[-1,1,w,-w,-w-1,-w+1,w-1,w+1]
 let prev=new Int32Array(mask.length),curr=prev.slice()
 const parent=[0,1]
 function find(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 function add(a,b){
  if(!a)return b
  if(!b)return a
  a=find(a);b=find(b)
  if(a===b)return a
  const k=Math.min(a,b)
  parent[Math.max(a,b)]=k
  return k
 }
 function step(){
  curr.fill(0)
  for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
   if(!!mask[i]===air||curr[i])continue
   let a=0,n=1,id=0
   queue[0]=i;curr[i]=-1
   while(a<n){
    const k=queue[a++]
    if(air&&(k<w*2||k%w===1||k%w===w-2||k>=w*(h-2)))id=1
    if(id!==1)id=add(id,prev[k])
    for(let c=0;c<neighbors.length;c++){
     const t=k+neighbors[c]
     if(curr[t]||!!mask[t]===air)continue
     if(air&&(t<w||t>=w*(h-1)||t%w===0||t%w===w-1))continue
     curr[t]=-1;queue[n++]=t
    }
   }
   if(!id){id=parent.length;parent.push(id)}
   for(let k=0;k<n;k++)curr[queue[k]]=id
  }
  for(let i=0;i<curr.length;i++)if(curr[i])curr[i]=find(curr[i])
  const swap=prev;prev=curr;curr=swap
  return prev
 }
 return {step,find}
}

// Multilevel solve of -Laplacian(u) = 1 with half-cell walls. Reuse all buffers.
export function pressureSolver(g,mask){
 function setup(w,h,pitch,inside,depth){
  const u=new Float32Array(w*h)
  const child=depth<3&&Math.min(w,h)>15?setup(Math.ceil(w/2),Math.ceil(h/2),pitch*2,new Uint8Array(Math.ceil(w/2)*Math.ceil(h/2)),depth+1):null
  const cw=child?.w
  const steps=child?5:Math.max(30,Math.min(135,Math.ceil(1.4*Math.max(w,h))))
  const omega=child?1.52:Math.min(1.88,2/(1+Math.sin(Math.PI/Math.max(w,h))))
  function solve(){
   u.fill(0)
   if(child){
    for(let y=1;y<child.h-1;y++)for(let x=1;x<cw-1;x++){
     const i=2*(y*w+x)
     child.inside[y*cw+x]=+(inside[i]+inside[i+1]+inside[i+w]+inside[i+w+1]>=2)
    }
    const coarse=child.solve()
    for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++)if(inside[i]){
     const x=i%w,a=(y>>1)*cw+(x>>1),b=a+(x%2?1:-1),s=y%2?cw:-cw
     u[i]=(9*coarse[a]+3*(coarse[b]+coarse[a+s])+coarse[b+s])/16
    }
   }
   const pp=pitch*pitch
   for(let k=0;k<steps;k++){
    let diff=0
    for(let phase=0;phase<2;phase++)for(let y=1;y<h-1;y++)for(let i=y*w+1+((y+phase)&1);i<(y+1)*w-1;i+=2){
     if(!inside[i])continue
     const den=8-inside[i-1]-inside[i+1]-inside[i-w]-inside[i+w]
     const d=(pp+u[i-1]+u[i+1]+u[i-w]+u[i+w])/den-u[i]
     u[i]=Math.max(0,u[i]+omega*d);diff=Math.max(diff,Math.abs(d))
    }
    if(diff<pp*.0006)break
   }
   return u
  }
  return {w,h,inside,solve}
 }
 return setup(g.w,g.h,g.pitch,mask,0).solve
}
function moments(bands,span,volume,pads,rec,layer,z,xy){
 let K=0,cx=0,cy=0,capacity=0
 for(const p of pads){capacity+=p.cap;K+=p.k;cx+=p.k*p.x;cy+=p.k*p.y}
 if(K){cx/=K;cy/=K}
 let xx=.64*K,yy=.64*K,xy2=0
 for(const p of pads){
  const x=p.x-cx,y=p.y-cy
  xx+=p.k*x*x;yy+=p.k*y*y;xy2+=p.k*x*y
 }
 const det=xx*yy-xy2*xy2
 let f=volume[0],mx=volume[1],my=volume[2],local=0
 for(let b=0;b<bands.length;b+=3){
  const prev=b-3*span
  f+=bands[b]-(prev>=0?bands[prev]:0)
  mx+=bands[b+1]-(prev>=0?bands[prev+1]:0)
  my+=bands[b+2]-(prev>=0?bands[prev+2]:0)
  if(f<.0001||b<3*(span-1)&&b+3<bands.length)continue
  rec.force=Math.max(rec.force,f)
  if(!K)continue
  // If force exceeds the sum of the attached tip capacities, changing how
  // that force is shared among these same tips cannot be sufficient.
  if(capacity>0)rec.combined=Math.max(rec.combined,f/capacity)
  const ax=(yy*(mx-cx*f)-xy2*(my-cy*f))/det,ay=(xx*(my-cy*f)-xy2*(mx-cx*f))/det
  for(const pad of pads){
   const demand=pad.k*(f/K+(pad.x-cx)*ax+(pad.y-cy)*ay)
   const ratio=demand/pad.cap
   if(ratio>pad.ratio){
    pad.ratio=ratio;pad.layer=layer;pad.load=demand
    pad.center=[mx/f+xy.x0,my/f+xy.y0,z]
   }
   if(ratio>rec.ratio){rec.ratio=ratio;rec.id=pad.id}
   local=Math.max(local,ratio)
  }
 }
 return local
}

function padsOf(j,errors,g,strength){
 const links=relation(j),pads=[]
 for(const p of j.posts){
  if(errors?.has(p.id)||p.parent&&errors?.has(p.parent))continue
  const {tip:d,trunk}=dims(j,p,links)
  const [x,y,z]=p.tip,[a,b,c]=p.stick?p.root:p.high
  const cos=Math.max(.25,Math.abs(z-c)/Math.max(.001,Math.hypot(x-a,y-b,z-c)))
  const length=Math.max(1,z-startPoint(p,links)[2])
  const k=cos*cos/(length/trunk**2+1.6/(d*Math.max(d,trunk)))
  pads.push({id:p.id,tip:p.tip,root:p.root,x:x-g.x0,y:y-g.y0,z,k,d,cap:Math.PI*d*d*strength*cos/4,
   bridge:p.bridge,linked:p.rootLink,body:0,anchor:0,ratio:0,layer:0,load:0})
 }
 return pads
}
function attach(pts,ids,g){
 const {w,h,pitch:p,x0,y0}=g,x=(pts[0]-x0)/p-.5,y=(pts[1]-y0)/p-.5
 const r=Math.max(1,Math.ceil(.18/p)),ix=Math.round(x),iy=Math.round(y)
 let best=Math.max(.18/p,.83)**2,body=0
 for(let j=Math.max(0,iy-r);j<=Math.min(h-1,iy+r);j++)for(let i=Math.max(0,ix-r);i<=Math.min(w-1,ix+r);i++){
  const d=(x-i)**2+(y-j)**2
  if(ids[j*w+i]&&d<=best){body=ids[j*w+i];best=d}
 }
 return body
}


export function pullMap(raw,j,{scenario='reference',steps=170,width=166,errors=null,progress=()=>{},useCups=true,visual=false}={}){
 if(j.mode!=='Resin'||!raw?.length||!Object.hasOwn(releaseCases,scenario))throw Error('Choose a resin model and release profile.')
 const [mu,v,hgap,traction,cup,span,strength]=releaseCases[scenario],coef=.012*mu*v/hgap**3
 const dz=j.settings.Resin.layer,full=grid([raw],dz,.10,j.pose)
 const stride=Math.max(1,Math.ceil((full.z1-full.z0)/dz/steps))
 const g=grid([raw],dz,Math.max(.10,(full.x1-full.x0)/width,(full.y1-full.y0)/width),j.pose)
 const {w,h,pitch:p,x0,y0}=g,pp=p*p,mask=new Uint8Array(w*h),queue=new Int32Array(w*h)
 const bodies=topology(g,mask,queue,false),voids=useCups?topology(g,mask,queue,true):null
 const wet=pressureSolver(g,mask),slicer=new Slicer(raw,g,true),pads=padsOf(j,errors,g,strength)
 const tracks=[],gaps=[],ground=new Set(),prior=new Map()
 let volume=0,peak=0,ratio=0,combined=0,combinedLayer=0,deficit=0,peakLayer=0,worstLayer=0,maxCup=0,cupLayer=0,bad=0,warnings=0,miss=0
 const first=Math.max(0,Math.floor(g.z0/dz)),nBins=Math.ceil(h*p)+1
 for(let k=first;k<g.n;k+=stride){
  const layer=Math.min(g.n-1,k+Math.floor((Math.min(stride,g.n-k)-1)/2)),z=(layer+.5)*dz
  mask.fill(0)
  warnings+=slicer.paint(layer,mask,1)
  const ids=bodies.step(),air=voids?.step(),fluid=wet()
  const groups=new Map(),depth=Math.min(g.n-k,stride)*dz
  let trapped=0
  for(let y=1;y<h-1;y++){
   let wall=0
   for(let i=y*w+1;i<(y+1)*w-1;i++){
    const id=ids[i]
    if(id)wall=id
    const hole=!id&&air?.[i]>1
    if(!id&&(!hole||!wall))continue
    let c=groups.get(wall)
    if(!c){
     c={id:wall,volume:[0,0,0],pads:[],alt:[],bands:new Float64Array(nBins*3),a:0,x:0,y:0}
     groups.set(wall,c)
    }
    const x=(i%w+.5)*p,yy=(y+.5)*p,b=3*Math.floor(yy)
    const pressure=hole?cup:Math.min(100,traction+coef*fluid[i])
    const force=pressure*pp*.001
    c.bands[b]+=force;c.bands[b+1]+=force*x;c.bands[b+2]+=force*yy
    if(hole)trapped+=pp
    else {c.a+=pp;c.x+=pp*x;c.y+=pp*yy}
   }
  }
  // Combine old masses and restraint as bodies grow together. Retain mass
  // after sections temporarily disappear. Approximate partial immersion.
  const old=[...prior];prior.clear()
  for(const [id,m]of old){
   const target=bodies.find(id),t=prior.get(target)
   if(t)for(let a=0;a<3;a++)t[a]+=m[a]
   else prior.set(target,m)
  }
  if(!k)for(const id of groups.keys())ground.add(id)
  for(const id of ground)if(bodies.find(id)!==id){ground.delete(id);ground.add(bodies.find(id))}
  for(const q of pads){
   if(!q.body&&q.z<=z+dz*.5&&z-q.z<.16+stride*dz)q.body=attach(q.tip,ids,g)
   if(q.bridge&&!q.anchor&&q.root[2]<=z+dz*.5&&z-q.root[2]<.16+stride*dz)q.anchor=attach(q.root,ids,g)
   if(q.body)q.body=bodies.find(q.body)
   if(q.anchor)q.anchor=bodies.find(q.anchor)
   if(q.body&&!q.bridge)groups.get(q.body)?.pads.push(q)
  }
  for(const q of pads)if(q.bridge&&q.body&&(q.linked||q.anchor&&q.body!==q.anchor&&(groups.get(q.anchor)?.pads.length||ground.has(q.anchor))))groups.get(q.body)?.alt.push(q)
  const row={layer,z,force:0,combined:0,ratio:0,cup:trapped,id:0,open:0}
  for(const c of groups.values()){
   const m=prior.get(c.id)||[0,0,0]
   volume+=c.a*depth
   m[0]+=c.a*depth;m[1]+=c.x*depth;m[2]+=c.y*depth
   prior.set(c.id,m)
   const immersed=Math.min(1,7/Math.max(.1,z-g.z0)),grav=9.80665e-6*(1.18-1.11*immersed)
   const active=c.pads.length?c.pads:c.alt,bed=ground.has(c.id)
   moments(c.bands,span,m.map(x=>x*grav),bed?[]:active,row,layer,z,g)
   if(!bed&&!active.length&&c.a>=Math.max(.04,2*pp)){
    row.open+=c.a
    if(gaps.length<3000)gaps.push({area:c.a,layer,point:[c.x/c.a+x0,c.y/c.a+y0,z]})
   }
  }
  if(row.force>peak){peak=row.force;peakLayer=layer}
  if(row.ratio>ratio){ratio=row.ratio;worstLayer=layer}
  if(row.cup>maxCup){maxCup=row.cup;cupLayer=layer}
  if(row.ratio>1)bad++
  if(row.combined>1)deficit++
  if(row.combined>combined){combined=row.combined;combinedLayer=layer}
  if(row.open>0)miss++
  tracks.push(row)
  if(tracks.length%4===0)progress((layer+1)/g.n)
 }
 const hot=pads.filter(q=>q.body&&q.ratio>0).sort((a,b)=>b.ratio-a.ratio).map(({id,d,tip,ratio,layer,center,load,cap})=>({id,d,tip,ratio,layer,center,load,cap}))
 const zones=[]
 for(const q of gaps.sort((a,b)=>b.area-a.area)){
  if(!zones.some(r=>Math.hypot(...r.point.map((v,i)=>v-q.point[i]))<2))zones.push(q)
  if(zones.length>=6)break
 }
 let projection=null
 if(visual){
  const at=hot.length?worstLayer:peakLayer
  mask.fill(0);slicer.paint(at,mask,1)
  const fluid=wet(),values=new Uint8Array(w*h)
  for(let i=0;i<values.length;i++)if(mask[i])values[i]=Math.max(1,Math.min(255,Math.round((traction+coef*fluid[i])*255/20)))
  projection={w,h,p,x0,y0,at,values}
 }
 return {projection,scenario,volume,peak,ratio,combined,combinedLayer,deficit,peakLayer,worstLayer,bad,miss,stride,pitch:p,tracks,hot,zones,maxCup,cupLayer,warnings,unmapped:pads.filter(q=>!q.body&&!q.bridge).length}
}


// Color the visible cut using its actual layer. Keep original island alerts,
// contours, print roles and support colors. Downsample only the fluid solve.
const palette=[[83,62,137],[136,93,247],[236,100,137],[250,163,72],[255,239,120]]
export function pressureCut(g,section,scenario){
 if(!Object.hasOwn(releaseCases,scenario))return
 const [mu,v,hgap,traction]=releaseCases[scenario]
 const {w,h}=g,{roles,pixels}=section,k=Math.max(1,Math.ceil(Math.max(w,h)/400))
 const nx=Math.ceil(w/k)+2,ny=Math.ceil(h/k)+2,mask=new Uint8Array(nx*ny)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(roles[y*w+x]===1)mask[(1+Math.floor(y/k))*nx+1+Math.floor(x/k)]++
 for(let i=0;i<mask.length;i++)mask[i]=+(mask[i]*2>=k*k)
 const field=pressureSolver({w:nx,h:ny,pitch:g.pitch*k},mask)(),coef=.012*mu*v/hgap**3
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,t=i*4
  if(roles[i]!==1||pixels[t]!==250||pixels[t+1]!==250)continue
  const u=field[(1+Math.floor(y/k))*nx+1+Math.floor(x/k)]
  const shade=Math.min(4,(traction+coef*u)/5),index=Math.min(3,Math.floor(shade))
  for(let a=0;a<3;a++)pixels[t+a]=Math.round(palette[index][a]*(1-shade+index)+palette[index+1][a]*(shade-index))
 }
}
