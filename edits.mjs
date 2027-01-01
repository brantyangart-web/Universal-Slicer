import {withConnectors} from './anchors.mjs'
import {audit,makePost,relation,startPoint,postShapes,vec} from './geometry.mjs'
import {midpoint,stickCollision} from './stick.mjs'
import {supportObstruction} from './interior.mjs'
import {automaticRoute} from './routing.mjs'
import {enabled,localJob,configFor} from './models.mjs'

// Keep detachment and height warnings separate. A detached tip can also
// have a colliding trunk, so test its actual solids before deciding.
export function intersecting(j,g,issues,links=relation(j)){
 const ids=new Set()
 for(const [id,reason] of issues){
  const p=links.byId.get(id)
  if(!p||!enabled(j,p.owner))continue
  if(isCollision(reason)||supportObstruction(j,g,p,links,postShapes(j,p,links),true))ids.add(id)
 }
 return ids
}

// A child of a removed trunk has no printable base. Recover a safe route at
// its original contact, preserving its ID, dimensions and editing history.
export function withoutPosts(j,g,ids){
 const posts=[],orphans=[],affected=new Set()
 for(const p of j.posts){
  if(ids.has(p.id)){affected.add(p.owner);continue}
  if(ids.has(p.parent))orphans.push(p)
  else posts.push(p)
 }
 let recovered=0
 for(const p of orphans){
  const job=localJob(j,p.owner)
  const stem=makePost({...job,next:p.id},p.tip,null,p.manual,true)
  if(!stem)continue
  const seed={...p,...stem,size:p.size}
  delete seed.fraction;delete seed.anchorOwner;delete seed.fallback
  const q=automaticRoute(job,g,seed,posts,{island:true})
  if(q){posts.push(q);recovered++}
 }
 const present=new Set(posts.map(p=>p.id))
 const missing=withConnectors(posts,j.posts.filter(p=>!present.has(p.id)).map(p=>p.id))
 const kept=posts.filter(p=>!missing.has(p.id))
 return {posts:kept,affected,recovered,lost:orphans.length-recovered+posts.length-kept.length}
}

// Only explicit manual snaps may accept a collision. Try every clear
// alternative before offering the least disruptive crossing.
export function proposedSnap(j,g,p,point,model){
 if(!p||!point||p.owner!==model)return {error:'Select a support on the same model.'}
 if(vec(p.tip).distanceToSquared(vec(point))<1e-12)return {error:'The tip is already here.'}
 if(p.tipLink){p={...p};delete p.tipLink}
 if(p.stick){
  const q=midpoint({...p,manual:true,tip:point.slice()})
  const issue=audit(j,g,[q]).get(p.id)
  if(!issue)return {post:q}
  return stickCollision(issue)?{post:q,warning:issue}:{error:issue}
 }
 const settings=configFor(j,model).settings[j.mode]
 const top=point[2]-Math.max(0,settings.gap)*settings.layer
 const links=relation(j)
 const parent=links.byId.get(p.parent)
 if(p.parent&&!parent)return {error:'The shared trunk is missing.'}
 const low=(parent?startPoint(p,links):p.bend||p.low)[2]
 const children=j.posts.filter(q=>q.parent===p.id)
 const reach=Math.hypot(point[0]-p.high[0],point[1]-p.high[1])
 const first=p.high[2]
 const heights=[first,top-Math.max(.15,reach*.55),top-Math.max(.4,reach),top-1.4,top-2.5,(top+low)/2]
 let fallback,score=Infinity,error='Too little height above the lower joint.'
 for(const h of new Set(heights)){
  if(h>first||h<=low+.01||h>=top-.001)continue
  const q={...p,manual:true,tip:[...point],high:[p.high[0],p.high[1],h]}
  delete q.fallback
  links.byId.set(p.id,q)
  // An earlier shaft collision can mask an inverted angled FDM taper.
  if(settings.gap>0&&!postShapes(j,q,links).some(s=>s.kind==='Upper taper'&&s.axis.z>0)){
   error='Too little height for the FDM gap.'
   continue
  }
  const issues=audit(j,g,parent?[q,parent,...children]:[q,...children],links)
  if(!issues.size)return {post:q}
  const invalid=[...issues.values()].find(reason=>!isCollision(reason))
  if(invalid){error=invalid;continue}
  // Avoid changing branch paths and preserve the current elbow if tied.
  const cost=issues.size+(issues.size-(issues.has(p.id)?1:0))
  if(cost<score){
   score=cost
   const related=issues.size>(issues.has(p.id)?1:0)
   fallback={post:q,warning:related?'Connected support intersects model':issues.get(p.id)}
  }
 }
 return fallback||{error}
}

const isCollision=reason=>/ (intersects|inside) model$/.test(reason)
