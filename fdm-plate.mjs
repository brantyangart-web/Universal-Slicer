import {extraTargets} from './extra-targets.mjs'
import {directions,diagonals,landingRadii} from './plate-paths.mjs'
import {overhangSamples} from './overhangs.mjs'
import {clearRows,fittedPads} from './fdm-clearance.mjs'
import {ray} from './geometry.mjs'
import {loft} from './fdm-mesh.mjs'
import {engine,grid} from './slice.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {solvedCoverage,solvedPoints} from './markers.mjs'

const xy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
// Use the same layer origins, pixel pitch and tiny-island filter as Review.
// Store alternatives on the very same island, not an unrelated nearby face.
export function plateTargets(raw,g,job,s,progress,flats=false){
 const {spacing,threshold}=s,points=[],ignored=solvedPoints(job.parts?.[job.active])
 const layout=grid([raw],s.layer,.085,job.pose)
 const scan=flats?{items:[]}:engine([raw],layout,null,areaLimit(filterSettings(job))).scan(f=>progress(.1+.25*f))
 const solved=solvedCoverage(ignored)
 for(const [i,p] of scan.items.entries()){
  const {runs,samples}=scan.areas[i]
  if(solved(p,runs,scan.pitch,s.layer))continue
  const options=[]
  for(const [u,v] of [[0,0],...samples]){
   const hit=ray(g,[p[0]+u*scan.pitch,p[1]+v*scan.pitch,p[2]-s.layer-.001],[0,0,1],s.layer+.002)
   if(hit&&hit.point.z>s.gap*s.layer+.1)options.push(hit.point.toArray())
  }
  if(!options.length)continue
  const q=options.shift()
  if(!points.some(t=>distance(q,t)<.15))points.push([...q,null,true,options])

 }
 if(!flats&&s.detail)extraTargets(raw,g,job,s,points)
 const {regular,rim,fill,pitch}=overhangSamples(g,spacing,threshold,true,v=>progress(.35+(v-.64)*.9))
 // As in the resin placement pass, cover broad rims before the interiors.
 // Compare 3D distances so small stacked overhangs keep separate targets.
 const add=(p,step)=>{
  if(p[2]<.1+s.layer*s.gap||ignored.some(q=>distance(p,q)<.18))return
  if(points.some(q=>distance(p,q)<step))return
  points.push([...p,null,false,[]])

 }
 for(const p of rim)add(p,Math.max(s.nozzle*2,spacing*.55,rim.length*pitch/240))
 for(const p of fill)add(p,Math.max(spacing*.8,pitch*Math.sqrt(fill.length/300)))
 if(!flats)for(const {p,flat} of regular.sort((a,b)=>a.p[2]-b.p[2]))if(!flat)add(p,spacing)
 // Keep the entire review scan. Under pressure seed separated island
 // sites first and sample the broad surfaces across the full Z range.
 if(points.length>800){
  const seeds=points.filter(p=>p[4]),other=points.filter(p=>!p[4])
  const count=Math.min(seeds.length,800-Math.min(other.length,200))
  const keep=[],deferred=[]
  for(const p of seeds){
   if(keep.length<count&&!keep.some(q=>distance(p,q)<1.25*s.nozzle))keep.push(p)
   else deferred.push(p)
  }
  function sample(list,n){
   for(let i=0;i<n;i++)keep.push(list[Math.floor((i+.5)*list.length/n)])
  }
  sample(deferred,count-keep.length)
  sample(other,800-keep.length)
  points.splice(0,points.length,...keep)
 }
 if(s.retry)for(const q of regular){
  let best=null,d=Math.min(1.35,.55*spacing)
  for(const p of points){
   if(p[4]||p[5].length>=6||Math.abs(q.p[2]-p[2])>d)continue
   const l=distance(q.p,p)
   if(l<d&&l>.25){best=p;d=l}
  }
  if(best&&!best[5].some(p=>distance(p,q.p)<.42)&&!ignored.some(p=>distance(p,q.p)<.18))best[5].push(q.p)
 }
 return points
}

// The resin plate search tests offset feet and a diagonal shoulder.
// For FDM the shoulder must rise fast enough for the current branch
// angle, the stem must carry two extrusion lines and the end sits flat.
// Only the local volume must clear the model. These paths can need cutting.
export function fillPlate(g,points,s,parts,tips,roots){
 const base=.64,slope=Math.tan(s.angle*Math.PI/180),done=new Set(tips.map(t=>t.i))
 const exit='Cut',hosts=[],dirs=[...directions,...diagonals]
 const put=(kind,rows)=>parts.push({kind,exit,raw:loft(rows)})
 function host(rows){
  if(s.plateOnly||!s.sticks)return
  for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i],n=Math.ceil((b[2]-a[2])/.55)
   for(let j=0;j<n;j++){
    const t=j/n
    hosts.push([0,1,2].map(k=>a[k]+t*(b[k]-a[k])))
   }
  }
 }
 for(const part of parts)if(['stem','branch'].includes(part.kind))host(part.raw.rows)
 function attempt(p,i,target){
  const z=p[2]
  const min=Math.max(s.nozzle*2,s.tip,s.minStem,s.trunkFloor ? .8 : 0)
  const shaft=Math.max(min,s.shaft),slim=Math.max(s.trunkFloor||0,min,Math.min(shaft,.8+.012*z))
  const solo=target[6],fixed=target[3],seed=!!target[4]
  const add=(top,branch=false)=>{
   tips.push({i,p:[...p.slice(0,3),fixed,seed,null,solo],top,exit,contact:true,stick:branch,post:!branch})
   done.add(i)
   return true
  }
  const fit=s.fitZero?{...s,gap:0}:s
  const pads=fittedPads(g,p,target[7]?{...fit,fin:false}:fit).slice(0,3)
  for(const pad of pads){
   const [x,y,top]=pad,neck=Math.min(Math.max(s.layer*3,.32),top*.15)
   if(top<=base+neck+.14)continue
   const end=[x,y,top-neck,...pad.slice(3)]
   if(!clearRows(g,[end,pad]))continue
   // Reuse existing trunks where possible. A failed join always falls
   // through to the individual plate search.
   if(!solo&&!fixed&&hosts.length){
    const near=[]
    for(const a of hosts){
     const h=end[2]-a[2],d=xy(a,end)
     if(h<.65||h>15||d>Math.min(s.reach,h*slope)||a[2]<base)continue
     near.push({a,h,cost:h+.65*d})
    }
    near.sort((a,b)=>a.cost-b.cost)
    for(const {a,h} of near.slice(0,32)){
     const len=Math.min(h*.7,1.2)
     const shoulder=[x+(a[0]-x)*len/h,y+(a[1]-y)*len/h,end[2]-len,min]
     const lead=[[...a,min],shoulder]
     if(!clearRows(g,[shoulder,end],.001)||!clearRows(g,lead,s.side))continue
     put('stick',[...lead,end,pad])
     return add(top,true)
    }
   }
   for(const d of new Set([shaft,slim])){
    const drop=Math.min(Math.max(.9,(d-s.tip)/2/slope+.3),end[2]-base-.1)
    const reach=drop*slope
    const options=fixed?[fixed]:[[0,0],...dirs.map(([u,v])=>[u*reach,v*reach])]
    const origins=[]
    for(const [dx,dy] of options){
     const run=Math.hypot(dx,dy),scale=run>reach?reach/run:1
     const a=[x+dx*scale,y+dy*scale,end[2]-drop,d]
     if(!clearRows(g,[a,end],.001)||!clearRows(g,[[a[0],a[1],a[2]-.0001,d],a],s.side))continue
     function land(b){
      if(b[2]<=base+.035)return false
      if(ray(g,[b[0],b[1],-.001],[0,0,1],b[2]+.001))return false
      const stem=[[b[0],b[1],0,d+1.2],[b[0],b[1],base,d],b]
      if(a!==b&&!clearRows(g,[b,a],s.side)||!clearRows(g,stem,s.side))return false
      put('stem',stem);host(stem)
      if(a!==b){put('branch',[b,a]);host([b,a])}
      put('tip',[a,end,pad])
      if(target[7])parts.at(-1).role='early'
      roots.push({q:b.slice(0,3),d,exit,count:1})
      return add(top)
     }
     if(run<=reach+.00001&&land(a))return true
     if(run>0)origins.push({a,ux:dx/run,uy:dy/run,run:run*scale,land})
    }
    for(const radius of fixed?[Math.hypot(...fixed)]:landingRadii(true)){
     if(radius>(end[2]-base)*slope+.001)break
     for(const {a,ux,uy,run,land} of origins){
      if(radius<=run+.001)continue
      const b=[x+radius*ux,y+radius*uy,a[2]-(radius-run)/slope-.01,d]
      if(land(b))return true
     }
    }
   }
  }
 }
 for(const [i,p] of points.entries()){
  if(done.has(i))continue
  if(attempt(p,i,p))continue
  if(s.retry&&!p[3])for(const v of p[5]||[]){
   if(tips.some(t=>distance(t.p,v)<(p[4]?.12:Math.max(s.nozzle,s.spacing*.52))))continue
   if(attempt(v,i,p))break
  }
 }
}
