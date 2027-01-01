import {relation,dims,postShapes,vec,audit,trunkTop} from './geometry.mjs'
import {obstruction,strut,nearBody} from './solids.mjs'
import {activePosts} from './models.mjs'

const height=p=>trunkTop(p)[2]-p.low[2]
const fraction=(p,z)=>(z-p.low[2])/height(p)
const at=(p,t)=>vec(p.low).lerp(vec(trunkTop(p)),t)
const state=p=>JSON.stringify([p.wideBase,p.ties])

// Braces are derived from the two plate stems. Refit on release, never in
// the mouse-move loop. Fractions keep both ends attached while dragging.
export function reinforce(j,g,links=relation(j),onChange){
 const posts=activePosts(j)
 const before=onChange&&posts.map(state)
 for(const p of posts){delete p.ties;delete p.wideBase}
 if(j.bracing&&j.mode==='Resin'){
  const roots=[],gap=j.settings.Resin.clearance
  for(const p of posts){
   if(p.bridge||p.parent||height(p)<6)continue
   const {trunk,foot}=dims(j,p,links)
   const load=links.load.get(p.id)||0
   const ratio=height(p)/trunk
   if(!load&&height(p)<11&&ratio<10)continue
   if(audit(j,g,[p],links).size)continue
   // A conical lower shaft adds section where there is room, preserving
   // the upper joint, user tip and existing footprint. Back off in slots.
   const target=Math.min(foot*.82,p.fixedShaft?trunk*(p.manual?1:1.10):20,Math.max(trunk*(load?1.15:1),height(p)/13))
   for(const amount of [1,.5]){
    const width=trunk+(target-trunk)*amount
    if(width<=trunk+.04)break
    p.wideBase=width
    const shapes=postShapes(j,p,links)
    if(!obstruction(g,shapes)&&!nearBody(g,shapes,gap))break
    delete p.wideBase
   }
   roots.push({p,trunk,ratio,degree:0})
  }
  tiePairs(g,roots,gap)
 }
 if(onChange)posts.forEach((p,i)=>{if(before[i]!==state(p))onChange(p)})
}

function tiePairs(g,roots,gap){
 // The most slender stems get first choice. Limit each to two neighbors.
 roots.sort((a,b)=>b.ratio-a.ratio)
 for(const a of roots){
  const p=a.p
  if(a.degree||a.ratio<10||height(p)<11)continue
  const choices=[]
  for(const b of roots){
   const q=b.p
   if(b===a||b.degree>=2||p.owner!==q.owner)continue
   const distance=Math.hypot(trunkTop(q)[0]-trunkTop(p)[0],trunkTop(q)[1]-trunkTop(p)[1])
   if(distance>8||distance<.6*(a.trunk+b.trunk)+.25)continue
   const low=Math.max(2.3,p.low[2]+.6,q.low[2]+.6)
   const high=Math.min(trunkTop(p)[2],trunkTop(q)[2])-.65
   if(high-low<distance*1.05||high<trunkTop(p)[2]*.43)continue
   choices.push({b,low,high,distance,score:distance+.5*(trunkTop(p)[2]-high)+b.degree})
  }
  choices.sort((x,y)=>x.score-y.score)
  for(const {b,low,high,distance} of choices.slice(0,6)){
   const q=b.p,d=Math.min(.9,Math.max(.4,.48*Math.min(a.trunk,b.trunk)))
   const span=high-low,count=Math.min(12,Math.max(1,Math.floor(span/Math.max(9,distance*1.3))))
   const step=span/count,rise=Math.min(step,Math.max(3.2,distance*1.15))
   for(let i=0;i<count;i++){
    const z=low+step*(i+.5)
    for(const sign of [i%2?-1:1,i%2?1:-1]){
     const t=fraction(p,z+sign*rise/2),u=fraction(q,z-sign*rise/2)
     const rod=strut('Brace',at(p,t),at(q,u),d/2,d/2)
     if(!rod||Math.abs(rod.axis.z)<Math.SQRT1_2||nearBody(g,[rod],gap)||obstruction(g,[rod],true))continue
     ;(p.ties??=[]).push([q.id,t,u,d])
     break
    }
   }
   if(p.ties){a.degree++;b.degree++;break}
  }
 }
}
