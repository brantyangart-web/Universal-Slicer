import {Vector3,Ray,DoubleSide} from 'three'
import {refineTapers} from './tapers.mjs'
import {makePost,index} from './geometry.mjs'
import {automaticRoute,refineTrees} from './routing.mjs'
import {rimLayout} from './rim.mjs'

const rowHeight=Math.sqrt(3)/2
const neighbors=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]
const maxSamples=60000,maxTips=600
const axis=n=>new Vector3(...(Math.abs(n.x)<.85?[1,0,0]:[0,1,0])).cross(n).normalize()
const belongs=(part,h)=>h.faceIndex*9>=part.offset&&h.faceIndex*9<part.offset+part.length

// Flood a fine triangular lattice, anchored to the first face of each stroke.
// Project from adjacent samples so a brush near a rim doesn't wrap around it
// or paint a second sheet behind the first. No dependency on mesh tessellation.
export class SurfaceBrush{
 constructor(g,part,{diameter=6,spacing=2.4,rimSpacing=1.2,inset=.22,angle=15,rim=true,interior=true}={}){
  Object.assign(this,{g,part,diameter,spacing,rimSpacing,inset,angle,rim,interior,strokes:[],future:[],cells:[]})
  this.range=Number.isInteger(g.userData.part)?{offset:0,length:part.length}:part
 }
 accepts(hit,stroke){
  return hit&&belongs(this.range,hit)&&(!stroke||hit.face.normal.dot(stroke.normal)>=Math.cos(this.angle*Math.PI/180)-1e-7)
 }
 start(hit,erase,clip){
  if(!this.accepts(hit)||erase&&!this.cells.length)return
  const normal=hit.face.normal.clone().normalize(),u=axis(normal)
  const stroke={normal,u,v:normal.clone().cross(u),origin:hit.point.clone(),radius:this.diameter/2,
   erase,clip:clip.clone(),samples:[],grid:new Map(),step:Math.min(.24,this.diameter/18)}
  this.strokes.push(stroke);this.future=[]
  return stroke
 }
 sample(stroke,hit){
  // Keep the path so raising the normal limit can recover skipped faces.
  if(!this.accepts(hit))return false
  const last=stroke.samples.at(-1)
  if(last&&last.point.distanceTo(hit.point)<stroke.radius*.16)return false
  const sample={point:hit.point.clone(),normal:hit.face.normal.clone()}
  stroke.samples.push(sample)
  this.stamp(stroke,sample)
  return true
 }
 stamp(stroke,sample){
  const {origin,u,v,normal:n,radius:r,grid,clip}=stroke
  const angle=this.angle*Math.PI/180,threshold=Math.cos(angle)-1e-7
  if(sample.normal.dot(n)<threshold)return
  const center=sample.point
  if(stroke.erase){
   this.cells=this.cells.filter(c=>c.point.distanceToSquared(center)>r*r||c.normal.dot(n)<threshold||clip.distanceToPoint(c.point)<-.001)
   return
  }
  const step=stroke.step
  const delta=center.clone().sub(origin)
  const row=Math.round(delta.dot(v)/(rowHeight*step)),col=Math.round(delta.dot(u)/step-row*.5)
  const queue=[[col,row,delta.dot(n)]],seen=new Set(),probe=new Ray(new Vector3(),n.clone().negate())
  const reach=step*Math.tan(angle)+.002
  for(let k=0;k<queue.length;k++){
   if(this.cells.length>=maxSamples){this.full=true;return}
   const [a,b,height]=queue[k],key=a+','+b
   if(seen.has(key))continue
   seen.add(key)
   let cell=grid.get(key)
   if(!cell){
    probe.origin.copy(origin).addScaledVector(u,(a+b*.5)*step).addScaledVector(v,b*rowHeight*step).addScaledVector(n,height+reach)
    const h=this.g.boundsTree.raycastFirst(probe,DoubleSide,0,reach*2)
    if(!this.accepts(h,stroke))continue
    if(clip.distanceToPoint(h.point)<-.001)continue
    if(h.point.distanceToSquared(center)>r*r+1e-8)continue
    cell={point:h.point,normal:h.face.normal,step,height:height+reach-h.distance,a,b,stroke}
    grid.set(key,cell)
    this.cells.push(cell)
   }else if(cell.point.distanceToSquared(center)>r*r+1e-8)continue
   for(const [x,y] of neighbors)queue.push([a+x,b+y,cell.height])
  }
 }
 rebuild(){
  this.cells=[];this.full=false
  for(const stroke of this.strokes){
   stroke.grid.clear()
   for(const sample of stroke.samples)this.stamp(stroke,sample)
  }
 }
 undo(redo=false){
  const from=redo?this.future:this.strokes,to=redo?this.strokes:this.future
  if(!from.length)return
  to.push(from.pop())
  this.rebuild()
 }
 // Reserve the rim first, then fill the interior. Each distribution has
 // its own distance to existing tips. The paint mask never moves on resize.
 layout(posts){
  const bins=new Map(),rim=[],interior=[]
  let d=Math.min(.62*this.rimSpacing,Math.max(.36*this.rimSpacing,1.5*this.inset)),output=rim
  const key=(x,y,z)=>x+','+y+','+z
  function insert(p,existing=false){
   if(output.length>maxTips)return
   const x=Math.floor(p.x/d),y=Math.floor(p.y/d),z=Math.floor(p.z/d)
   if(!existing){
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
     const bin=bins.get(key(i,j,k))
     if(bin?.some(q=>q.distanceToSquared(p)<d*d-1e-6))return
    }
    output.push(p.toArray())
   }
   const id=key(x,y,z)
   if(!bins.has(id))bins.set(id,[])
   bins.get(id).push(p)
  }
  // The pitch is measured around the curve. Only reject near duplicates
  // across narrow folds, or a spot already occupied by an existing tip.
  for(const p of posts)insert(new Vector3(...p.tip),true)
  const outline=this.cells.length?rimLayout(this,this.rimSpacing,p=>insert(p)):[]
  d=this.spacing;output=interior;bins.clear()
  for(const p of posts)insert(new Vector3(...p.tip),true)
  for(const point of outline)insert(point,true)
  for(const tip of rim)insert(new Vector3(...tip),true)
  // Snap a regular lattice of the requested pitch to actual painted samples.
  // Project each primary tip onto the face at its precise lattice location.
  const probe=new Ray()
  for(const c of this.cells){
   const {a,b,step,stroke:s}=c
   const i=Math.round(a*step/d),j=Math.round(b*step/d)
   if(Math.round(i*d/step)!==a||Math.round(j*d/step)!==b)continue
   const dx=i*d-a*step,dy=j*d-b*step
   if(Math.abs(dx)+Math.abs(dy)<1e-7)insert(c.point)
   else{
    probe.origin.copy(c.point).addScaledVector(s.u,dx+.5*dy).addScaledVector(s.v,dy*rowHeight).addScaledVector(s.normal,.5*step)
    probe.direction.copy(s.normal).negate()
    const h=this.g.boundsTree.raycastFirst(probe,DoubleSide,0,step)
    if(this.accepts(h,s)&&s.clip.distanceToPoint(h.point)>=-.001)insert(h.point)
   }
   if(interior.length>maxTips)break
  }
  for(const c of this.cells){
   if(interior.length>maxTips)break
   insert(c.point)
  }
  const tips=(this.rim?rim:[]).concat(this.interior?interior:[])
  return {tips:tips.slice(0,maxTips),limited:tips.length>maxTips,rimCount:rim.length,interiorCount:interior.length}
 }
}

// Route on the worker. All contacts stay pinned to the painted surface.
// Keep other models as obstacles and use the active model's print profile.
import {loads} from './resin-load.mjs'
import {fitContacts,easeTrunks} from './contact-fit.mjs'
import {applyPreset,grades} from './strength.mjs'
export function routePaint(raw,j,tips,progress=()=>{},grade='Auto'){
 const g=index(raw),posts=j.posts.slice(),added=[]
 for(const [i,point] of tips.entries()){
  const seed=makePost(j,point)
  if(seed){
   seed.owner=j.active;seed.reason='Surface'
   applyPreset(j,seed,grade)
   const post=automaticRoute(j,g,seed,posts,{thorough:false,batch:true})
   if(post){posts.push(post);added.push(post)}
  }
  if(i%10===0)progress((i+1)/tips.length)
 }
 refineTrees(j,g,j.posts,added)
 const tune=j.mode==='Resin'&&!grades.includes(grade)&&j.settings.Resin.smart!==0&&added.length
 if(tune)fitContacts(j,g,j.posts,added,loads(g,posts))
 refineTapers(j,g,j.posts,added)
 if(tune)easeTrunks(j,g,j.posts,added)
 return {added,next:j.next,skipped:tips.length-added.length}
}
