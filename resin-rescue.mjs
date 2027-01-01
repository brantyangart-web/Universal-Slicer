import {relation,audit,ray,arr,vec,makePost,syncAutoRaft,checkedSupports} from './geometry.mjs'
import {solvedPoints,solvedCoverage} from './markers.mjs'
import {coverage} from './coverage.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {grid,engine} from './slice.mjs'
import {proposedStick} from './stick.mjs'
import {exits,shared,rooted,context} from './canopy.mjs'
import {hostIndex} from './graft.mjs'

const fan=[0,22,42,57,66].flatMap((angle,k)=>{
 const r=angle*Math.PI/180,n=k===0?1:k*6
 return Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n)*Math.sin(r),Math.sin(i*2*Math.PI/n)*Math.sin(r),-Math.cos(r)])
})
const narrow=Array.from({length:95},(_,k)=>{
 const z=-.32-(k+.5)*.68/95,r=Math.sqrt(1-z*z)
 return [r*Math.cos(k*2.4),r*Math.sin(k*2.4),z]
})
// Keep a local bridge as the final option inside a pocket. Probe the
// first continuous path only. Never accept a crossing, even if very short.
function smallBridge(c,seed){
 const {j,g,links,options}=c
 const list=[],tip=seed.tip
 const side=options.detail?ray(g,[tip[0],tip[1],tip[2]-.004],[0,0,1],.008)?.face.normal:null
 const axis=side&&side.z<-.32?[arr(side)]:[]
 for(const d of options.detail?[...axis,...fan,...narrow]:fan){
  const h=ray(g,arr(vec(tip).addScaledVector(vec(d),.003)),d,options.maxStick||4)
  if(!h||h.point.z<.1||h.distance<.08||-h.face.normal.dot(vec(d))<=.08)continue
  const cost=h.distance+.45*d[2]+.3*(1+h.face.normal.dot(vec(d)))+(side?.z<0?.44*(1-side.dot(vec(d))):0)
  list.push({root:arr(h.point),dist:h.distance,cost})
 }
 list.sort((a,b)=>a.cost-b.cost)
 for(const {root,dist} of list.slice(0,options.detail?50:16)){
  for(const d of [Math.max(.26,dist/11),.2]){
   if(dist>2.4&&d===.2)continue
   const q=proposedStick({...j,next:seed.id},g,[root,tip],d,[],false,false,links)
   if(!q.post||q.error||q.warning)continue
   return {...q.post,manual:false,reason:seed.reason,grade:'Light'}
  }
 }
}

export function rescueResin(j,raw,g,prior,added,o={}){
 if(!o.rescue||!j.parts?.length||j.plateOnly)return
 const posts=prior.concat(added),job={...j,posts},s=j.settings.Resin
 const links=relation(job)
 syncAutoRaft(job,g,links)
 const errors=audit(job,g,posts,links),arrays=[raw,checkedSupports(job,errors)]
 const layout=grid(arrays,s.layer,.085,j.pose)
 const result=engine(arrays,layout,null,areaLimit(filterSettings(j)),o.cross!==false).scan()
 const covered=coverage(job,errors,links),solved=solvedCoverage(solvedPoints(j.parts[0]))
 const c=context(job,g,posts,o),hosts=hostIndex(job,g,posts,o,true)
 const slots=[]
 let tries=0
 for(const [i,point] of result.items.entries()){
  const {runs,samples}=result.areas[i]
  if(covered(point,runs,layout.pitch,s.layer)||solved(point,runs,layout.pitch,s.layer))continue
  const area=runs.reduce((a,x,k,b)=>k%3===2?a+x-b[k-1]+1:a,0)
  slots.push({point,samples,area})
 }
 slots.sort((a,b)=>b.area-a.area||a.point[2]-b.point[2])
 const recent=[]
 for(const {point,samples,area} of slots){
  if(++tries>(o.retries??250))break
  let best
  const small=[]
  const shifts=o.probe?[[.34,.34],[-.34,-.34],[.34,-.34],[-.34,.34]]:[]
  for(const [x,y] of [[0,0],...samples,...shifts]){
   const [px,py,z]=point
   const h=ray(g,[px+x*layout.pitch,py+y*layout.pitch,z-s.layer+.00001],[0,0,1],s.layer)
   if(!h||h.face.normal.z>0)continue
   const tip=arr(h.point)
   if(recent.some(p=>vec(p).distanceTo(h.point)<(o.separation??.125)))continue
   const seed=makePost({...j,next:j.next},tip,null,false)
   if(!seed)continue
   seed.owner=0;seed.reason='Island';seed.contact=Math.min(.18,s.tip);seed.grade='Light'
   if((Math.abs(x)%1||Math.abs(y)%1)&&o.probe&&small.length){
    const join=j.trees&&hosts.twig(seed)
    if(join){best=join;break}
    small.push(seed)
    continue
   }
   const rays=exits(c,seed,true)
   if(j.trees){
    best=hosts.limb(seed,exits(c,seed,true,true))||hosts.twig(seed)||shared(c,seed,rays)
   }
   if(!best&&rays.length&&o.extraPlate)best=rooted(c,seed,rays)
   if(best)break
   small.push(seed)
  }
  if(!best&&o.micro!==false)for(const seed of small){
   best=smallBridge(c,seed)
   if(best)break
  }
  if(!best)continue
  c.accept(best)
  added.push(best);posts.push(best);recent.push(best.tip)
  j.next++
 }
 return {slots:slots.length,added:recent.length}
}
