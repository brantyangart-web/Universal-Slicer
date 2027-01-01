import {earlyStarts} from './early-starts.mjs'
import {fitTypes} from './fdm-types.mjs'
import {printable} from './fdm-printable.mjs'
import {addWalls} from './fdm-walls.mjs'
import {checkGap} from './fdm-gap.mjs'
import {auto,plan} from './fdm-engine.mjs'
import {plateTargets} from './fdm-plate.mjs'
import {treeSettings,withContactGap} from './fdm-mesh.mjs'
import {closest,index,vec} from './geometry.mjs'
import {solvedPoints} from './markers.mjs'
import {stabilize} from './fdm-stability.mjs'

// Manual FDM edits are constraints on the next tree search. A blocked edit
// cannot quietly delete a neighboring tip or replace the previous layout.
export function grow(raw,job,edit={},progress=()=>{}){
 const requested=treeSettings(job),g=index(raw),existing=job.forest?.tips||[]
 checkGap(requested.gap)
 // Collision tests and all routing use a clear body. Only the final
 // vertical pad is allowed to overlap the model by the specified depth.
 const s=requested.gap<0?{...requested,gap:0}:requested
 if(s.angle<10||s.angle>60||s.limit<1||s.limit>16||s.spacing<.35||s.side<0||s.side>5||s.layer<=0)throw Error('Invalid FDM tree settings.')
 if(g.boundingBox.min.z<-.0001)throw Error('Part of the model is below the plate. Drop to plate first.')
 const replace=edit.action==='auto',repair=edit.action==='repair'
 const custom=new Map()
 const pts=[],fixed=new Set(),required=new Set()
 const skipped=solvedPoints(job.parts?.[job.active])
 const near=(a,b,d=.15)=>vec(a).distanceToSquared(vec(b))<d*d
 function insert(p,pin,must){
  if(g.boundingBox.min.z<.0001&&p[2]<=s.layer+.0001){
   if(must)throw Error('Choose an overhang above the first layer.')
   return
  }
  if(pts.some(q=>near(q,p,.05))){if(must)throw Error('A tree tip already exists here.');return}
  if(pin)fixed.add(pts.length)
  if(must)required.add(pts.length)
  pts.push(p)
 }
 progress(.07)
 const chosen=new Set(edit.ids??[edit.id])
 for(const [i,t] of existing.entries()){
  if(edit.action==='delete'&&chosen.has(i)||replace&&!t.pin)continue
  const moving=edit.action==='move'&&i===edit.id
  let p=moving?edit.point:t.p
  if(!closest(g,p,.055)){
   if(!repair)throw Error('A tree contact moved off the model. Repair supports first.')
   const hit=closest(g,p,1)
   if(!hit)continue
   p=hit.point.toArray()
  }
  const offset=edit.action==='offset'&&chosen.has(i)?edit.offset:t.offset
  if(t.override)custom.set(pts.length,t.override)
  insert([...p,offset||null,!offset&&!!t.rescue,null,t.solo,!!t.early&&s.hybrid&&!moving&&!(edit.action==='offset'&&chosen.has(i))],t.pin||moving||edit.action==='offset'&&chosen.has(i),!repair)
 }
 const firstNew=pts.length
 if(edit.action==='add')insert([...edit.point,null,false,null,!!edit.solo],true,true)
 if(edit.action==='paint')for(const point of edit.contacts)insert(point,true,false)
 if(edit.preset&&['add','paint'].includes(edit.action)){
  for(let i=firstNew;i<pts.length;i++)custom.set(i,edit.preset)
 }
 if(edit.action==='fix')for(const p of edit.contacts)if(p)insert([...p,null,true],false,false)
 const flats=edit.action==='flats'
 if(replace||repair||flats){
  const targets=s.hybrid||flats?plateTargets(raw,g,job,s,progress,flats):auto(g,s)
  for(const point of targets){
   if(pts.length>=800)break
   if(pts.some(p=>near(p,point,point[4]?.14:s.spacing*(s.hybrid?.5:.68)))||
     job.posts.some(p=>near(p.tip,point,.6))||skipped.some(p=>near(p,point,.18)))continue
   insert(point,false,false)
  }
  // Use the scan seeds even when a pinned tip already covers the apex.
  if(replace&&job.treeOptions?.earlyStarts!==false&&s.hybrid){
   for(const p of earlyStarts(g,pts,s,job.posts,skipped,targets))insert(p,false,false)
  }
 }
 if(!pts.length&&edit.action==='delete')return null
 if(pts.length>800)throw Error('Too many targets. Increase spacing.')
 progress(.70)
 const result=plan(g,pts,s)
 if(result.rejected.some(i=>required.has(i)))throw Error('A tree route is blocked. Previous layout kept.')
 if(!result.tips.length)throw Error('No clear FDM tree routes. Previous layout kept.')
 progress(.94)
 const tips=result.tips.map(t=>({p:t.p.slice(0,3),top:t.top,exit:t.exit,offset:t.p[3]||null,
  ...(pts[t.i][7]?{early:true,anchor:true,seat:t.top+s.gap*s.layer}:{}),solo:!!t.p[6],pin:fixed.has(t.i),rescue:!!t.p[4],stick:!!t.stick,post:!!t.post,contact:pts[t.i][7]?s.gap===0:!!t.contact}))
 const parts=result.parts.map(({kind,raw,exit,tapered,role})=>({kind,exit,...role?{role}:{},rows:raw.rows,...(tapered?{tapered:true}:{})}))
 if(s.detail)printable(g,parts,s)
 if(s.walls)addWalls(g,parts,s,s.longWalls?'slimheight_1.95_7':'slimchain_1.8_5')
 let forest={tips,parts,roots:result.roots.length,bases:result.bases.count,ties:result.bases.ties,
  blocked:result.rejected.length,signature:JSON.stringify(s)}
 if(!replace&&s.stability){
  const previous=existing.filter(t=>t.anchor)
  for(const t of tips)if(previous.some(q=>near(t.p,q.p,.01)))t.anchor=true
  forest=stabilize(g,forest,s,{posts:job.posts,auto:false})
 }
 if(requested.gap<0)forest=withContactGap(forest,g,requested.gap,s.layer)
 if(custom.size){
  const overrides=new Map()
  for(const [i,t] of result.tips.entries())if(custom.has(t.i))overrides.set(i,custom.get(t.i))
  forest=fitTypes(forest,g,requested,overrides)
 }
 return forest
}
