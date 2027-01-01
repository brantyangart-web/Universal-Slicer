import {Matrix4,Vector3} from 'three'
import {world,meshGeometry,index,relation,audit,raftFit,syncAutoRaft,checkedSupports} from './geometry.mjs'
import {reinforce} from './bracing.mjs'
import {grid,engine} from './slice.mjs'
import {coverage} from './coverage.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {search} from './orientation.mjs'
import {candidatePose} from './fdm-pose.mjs'
import {generate} from './planner.mjs'
import {tightPosts} from './contact-fit.mjs'
import {pullMap} from './pull-map.mjs'
import {padArea} from './pull-review.mjs'
import {choosePullPose,introducesHighRisk} from './pull-setup.mjs'

// Compare complete supported layouts, not just projected area. Never
// rotate from the normal Auto button or silently replace the user's work.
export function resinAngles(src,job,lift,tilt=180,progress=()=>{},pull=null){
 const raw=world(src,job.pose)
 const bounds=meshGeometry(raw).boundingBox
 const center=bounds.getCenter(new Vector3())
 const up=new Vector3(0,0,1).transformDirection(new Matrix4().fromArray(job.pose)).toArray()
 const layer=job.settings.Resin.layer
 const options=search(raw,'Resin',lift,tilt,job.settings.Resin.angle,[up])
 const candidates=[options.original]
 function offer(v,cut=.99){
  if(v&&candidates.length<4&&candidates.every(o=>new Vector3(...o.up).dot(new Vector3(...v.up))<cut))candidates.push(v)
 }
 offer(options.best)
 offer(options.candidates.find(v=>v.up===up))
 for(const v of [...options.ranked,...options.candidates.slice().sort((a,b)=>a.cost-b.cost)])offer(v,.94)
 const attempts=[],layouts=[],checks=[]
 const sensitivity=pull&&pull.scenario!=='stiff',end=sensitivity?.90:1
 let best
 for(const [i,v] of candidates.entries()){
  try{
   // Avoid re-centring a correctly elevated baseline. Float32 bounds can
   // drift by a micron fraction and change which triangles a raster ray hits.
   const pose=pull&&!i&&Math.abs(bounds.min.z-lift)<1e-4?job.pose.slice():candidatePose(src,job.pose,v.up,lift,center)
   const j={...job,posts:[],pose,active:0,parts:[{...job.parts[0],pose,solved:[]}],raft:null,review:null,forest:null}
   const model=world(src,pose),g=index(model)
   if(!job.autoRaft&&job.raft)j.raft=raftFit({...j,raw:src})
   const plan=generate(model,j,p=>progress(end*(i+.72*p)/candidates.length))
   j.posts=plan.posts;j.next=plan.next
   const links=relation(j)
   if(!j.autoRaft&&j.raft)j.raft=raftFit({...j,raw:src})
   syncAutoRaft(j,g,links)
   reinforce(j,g,links)
   const errors=audit(j,g),arrays=[model,checkedSupports(j,errors)]
   const layout=grid(arrays,layer,.085,pose)
   const scan=(offset=0)=>{
    const region={...layout,x0:layout.x0+offset*layout.pitch,y0:layout.y0+offset*layout.pitch}
    return engine(arrays,region,null,areaLimit(filterSettings(job)),true).scan()
   }
   const r=scan(),covered=coverage(j,errors,links)
   let left=r.total,big=0
   for(const [k,point] of r.items.entries()){
    const {runs}=r.areas[k]
    if(covered(point,runs,layout.pitch,layer)){left--;continue}
    if(runs.reduce((n,x,a)=>a%3===2?n+x-runs[a-1]+1:n,0)*layout.pitch**2>.04)big++
   }
   const phase=scan(.5)
   const bridges=j.posts.filter(p=>p.bridge&&!p.rootLink&&!p.tipLink).length
   const roots=j.posts.filter(p=>!p.parent&&!p.bridge).length
   const info={left,bridges,roots,flags:errors.size,total:r.total,offset:phase.total,big,posts:j.posts.length,warnings:r.warnings}
   const score=3*big+3*Math.max(0,left-5)+left+.025*phase.total+.07*bridges+.018*roots+.004*j.posts.length+.6*v.cost/Math.max(1,options.best.cost)
   if(pull){
    const check=pullMap(model,j,{...pull,errors,progress:x=>progress(end*(i+.72+x*.28)/candidates.length)})
    const tight=tightPosts(j,g,errors,links)
    info.pull={deficit:check.deficit,combined:check.combined,force:check.peak,ratio:check.ratio,area:padArea(j),posts:j.posts.length,bridges,
     islands:left,urgent:tight.filter(a=>a.urgent).length,near:tight.length,errors:errors.size,
     cup:check.maxCup,bad:check.bad,samples:check.tracks.length,miss:check.miss,unmapped:check.unmapped,warnings:check.warnings}
    checks.push({job:j,errors})
    layouts.push({posts:j.posts,pose,next:j.next,info,score})
   }
   attempts.push({info,up:v.up,score})
   const q=best?.info
   if(!q||info.flags<q.flags||info.flags===q.flags&&(
    left<=5&&q.left>5||left<=q.left&&big<=q.big&&score<best.score)){
    best={posts:j.posts,pose,next:j.next,info,score}
   }
  }catch(e){
   if(!i)throw e
   attempts.push({up:v.up,failure:e.message})
  }
  progress(end*(i+1)/candidates.length)
 }
 if(pull){
  const choice=choosePullPose(layouts.map(x=>x.info.pull))
  // Same geometry and placement, different release conditions. Report
  // sensitivity separately from the scenario the user asked us to rank.
  let high=null
  if(choice&&sensitivity){
   high=[0,choice].map((ix,n)=>{
    const {job:j,errors}=checks[ix]
    const r=pullMap(world(src,j.pose),j,{errors,scenario:'stiff',steps:320,width:208,progress:x=>progress(end+.05*(n+x))})
    return {ratio:r.ratio,bad:r.bad,samples:r.tracks.length,deficit:r.deficit,unmapped:r.unmapped}
   })
  }
  progress(1)
  if(introducesHighRisk(high))return {...layouts[0],choice:0,attempts,high,blocked:true}
  return {...layouts[choice],choice,attempts,high}
 }
 return {...best,attempts}
}
