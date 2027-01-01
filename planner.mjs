// Fixed, bounded trial settings. Projects only store the user's controls.
const preset=Object.freeze({
 escape:2,range:2.1,slope:.82,capacity:7,plate:true,minGap:.45,reach:10,
 heavy:1.28,light:.68,tipUp:1.37,tipDown:.86,aspect:27,
 graft:true,twig:true,rescue:true,ratio:.79,hostMin:.52,maxStick:3.8,extraPlate:true,
 cavities:true,noManual:true,elbows:true,chains:true,detail:true,probe:true,retries:375,
 merge:.64,hostLength:6,tough:true,shell:true
})
import {rescueResin} from './resin-rescue.mjs'
import {graft} from './graft.mjs'
import {fitContacts,easeTrunks} from './contact-fit.mjs'
import {peelAssist} from './peel-assist.mjs'
import {redistribute} from './pull-balance.mjs'
import {sizeResin,loads} from './resin-load.mjs'
import {canopy,consolidate} from './canopy.mjs'
import {refineTapers} from './tapers.mjs'
import {areaLimit,filterSettings} from './specks.mjs'
import {dependencies} from './anchors.mjs'
import {withoutPosts} from './edits.mjs'
import {grid,engine} from './slice.mjs'
import {index,ray,makePost,audit,arr,vec,checkedSupports} from './geometry.mjs'
import {owner,assignOwners} from './plate.mjs'
import {targets,localJob} from './models.mjs'
import {solvedCoverage,solvedPoints} from './markers.mjs'
import {Ray,DoubleSide} from 'three'

import {overhangSamples} from './overhangs.mjs'
import {coverage} from './coverage.mjs'
import {automaticRoute,refineTrees,branchRoute} from './routing.mjs'

// Upgrade one model without changing its print profile. Preserve hand edits,
// painted contacts and prior stick rescues, and replay the optional branch pass.
export function updateSupports(raw,job,progress=()=>{}){
  const redoBranches=job.mode==='Resin'&&job.plateOnly&&job.posts.some(p=>p.parent&&!p.manual)
  const posts=job.posts.map(p=>p.stick||p.reason==='Surface'||p.manual===undefined?{...p,manual:true}:p)
  const result=generate(raw,{...job,posts},v=>progress(redoBranches?v*.6:v),'auto')
  if(!result.count&&posts.some(p=>!p.manual))return null
  if(!redoBranches)return result
  const extra=generate(raw,{...job,posts:result.posts,next:result.next},v=>progress(.6+.4*v),'branches')
  return {...extra,count:result.count+extra.count}
}

export function generate(raw,j,progress=()=>{},action='auto',markers=[],sites=[],markerLayer,markerOwners){
  if(!(j.parts?.length>1))return generateModel(raw,j,progress,action,markers,sites,markerLayer)
  // Sample each requested mesh in its own bounds. All other meshes remain
  // collision obstacles. Never regenerate or merge another model's posts.
  const obstacles=index(raw),ids=targets(j)
  assignOwners(j,obstacles)
  const saved=j.posts.filter(p=>!ids.includes(p.owner))
  const result={posts:saved,next:j.next,count:0,replaced:0,removed:0,kept:saved.length,skipped:0,unresolved:0,warnings:0}
  const owners=markerOwners||markers.map(p=>owner(j,obstacles,p))
  for(const [k,id] of ids.entries()){
    const part=j.parts[id]
    const local={...localJob(j,id),parts:undefined,posts:j.posts.filter(p=>p.owner===id),next:result.next}
    const selected=(_,i)=>owners[i]===id
    const plan=generateModel(raw.subarray(part.offset,part.offset+part.length),local,
      t=>progress((k+t)/ids.length),action,markers.filter(selected),sites.filter(selected),markerLayer,null,part)
    for(const p of plan.posts){p.owner=id;result.posts.push(p)}
    for(const key of ['count','replaced','removed','kept','skipped','unresolved','warnings'])result[key]+=plan[key]
    result.next=plan.next
  }
  return result
}
function generateModel(raw,j,progress,action,markers,sites,markerLayer,obstacles,part=j.parts?.[0]){
  const g=index(raw),s=j.settings[j.mode],box=g.boundingBox
  obstacles??=g
  const repairing=action==='repair',branches=action==='branches'
  const detached=new Set()
  if(repairing)for(const [id,msg] of audit(j,obstacles))if(msg==='Contact off surface')detached.add(id)
  let scan={items:markers,warnings:0}
  const prior=repairing?withoutPosts(j,obstacles,detached).posts:j.posts.filter(p=>action!=='auto'||p.manual)
  if(action==='auto'){
    const kept=new Set(prior.map(p=>p.id)),byId=new Map(j.posts.map(p=>[p.id,p]))
    for(const p of prior)for(const id of dependencies(p)){
      if(kept.has(id)||!byId.has(id))continue
      kept.add(id);prior.push({...byId.get(id),manual:true})
    }
  }
  // An optional infill pass revisits smaller overhang gaps, leaving the
  // configured trunk pitch and every existing foot intact.
  const added=[],spacing=s.spacing*(branches?.85:1)
  let skipped=0,unresolved=0,overhangCount=0,flatCount=0
  const ignored=new Set()
  let layout
  function offer(point,seed,step,reason,original=null){
    if((!seed&&overhangCount>=600)||point[2]<Math.max(0,s.gap)*s.layer+.08)return
    const x=point[0],y=point[1],z=point[2]
    if(!seed&&ignored.size){
      const {pitch,x0,y0,w,layer}=layout
      const pixel=Math.floor((y-y0)/pitch)*w+Math.floor((x-x0)/pitch)
      if(ignored.has(Math.ceil(z/layer-.5)+'|'+pixel))return
    }
    const tooNear=q=>Math.abs(q.tip[2]-z)<step&&Math.hypot(q.tip[0]-x,q.tip[1]-y)<step
    // Batch nearby starts first. The second layer sweep rescues isolated
    // details still disconnected after the first contact is in place.
    if(seed)step=Math.min(action==='auto'&&j.mode==='Resin'&&s.smart!==0&&!j.plateOnly?.56:.08,step)
    if(prior.some(tooNear)||added.some(tooNear))return
    const p=makePost(j,point,null,original?.manual??(!repairing&&!branches&&action!=='auto'))
    if(!p)return
    p.reason=reason
    if(original){
      p.size=original.size
      for(const k of ['contact','ResinDiameter','FDMDiameter','contactDepth','fixedShaft','taperBase','grade'])if(original[k]!==undefined)p[k]=original[k]
      p.replaces=original.id

    }
    if(!original&&j.mode==='Resin'&&s.smart!==0&&action==='auto'){
      p.contact=Math.min(s.tip,.20)
      p.taperBase=.8
    }else if(!original&&j.mode==='Resin'&&s.band>0){
      const height=1-(z-box.min.z)/Math.max(.001,(box.max.z-box.min.z)*s.band/100)
      if(height>0){
        let count=0
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6
          if(ray(g,[x+1.4*Math.cos(a),y+1.4*Math.sin(a),z-.65],[0,0,1],1.3))count++
        }
        p.contact=s.tip+Math.max(0,s.low-s.tip)*Math.max(0,(count-5)/7)*height
      }
    }
    const posts=repairing?added:[...prior,...added]
    const post=branches?branchRoute(j,obstacles,p,posts):
      automaticRoute(j,obstacles,p,posts,{island:reason==='Island',thorough:seed,batch:true})
    if(!post){if(!seed)skipped++;return}
    if(j.parts)post.owner=owner(j,g,post.tip)
    if(!seed)overhangCount++
    added.push(post)
    return true
  }
  // Try the old vertical line first. A small radial search handles revised edges.
  // Only accept downward surfaces on the original model, never a neighbor.
  for(const old of j.posts)if(detached.has(old.id)){
    const [x,y,z]=old.tip
    search:for(const r of [0,.35,.8,1.5]){
      for(let i=0;i<(r?8:1);i++){
        const a=i*Math.PI/4
        const hits=g.boundsTree.raycast(new Ray(vec([x+r*Math.cos(a),y+r*Math.sin(a),z-2]),vec([0,0,1])),DoubleSide,0,4)
        hits.sort((a,b)=>Math.abs(a.point.z-z)-Math.abs(b.point.z-z))
        for(const h of hits){
          if(h.face.normal.z>=-.02)continue
          const pt=arr(h.point)
          if(j.parts&&old.owner!==undefined&&owner(j,g,pt)!==old.owner)continue
          if(offer(pt,true,.25,'Replacement',old))break search
        }
      }
    }
  }
  let supported
  if(repairing||branches||action==='auto'){
    const job={...j,posts:prior.concat(added)}
    const errors=audit(job,obstacles)
    supported=coverage(job,errors)
    const arrays=[raw],existing=checkedSupports(job,errors)
    if(existing.length)arrays.push(existing)
    layout=grid(arrays,s.layer,.085,j.pose)
    scan=engine(arrays,layout,null,areaLimit(filterSettings(j)),j.mode==='Resin').scan(x=>progress(.5*x),null,(i,cells)=>{
      for(const k of cells)ignored.add(i+'|'+k)
    })
  }
  // If the representative pixel is inaccessible, use other actual pixels
  // in that component. Never move the target to an unrelated nearby surface.
  const height=action==='fix'&&markerLayer?markerLayer:s.layer
  const solved=solvedCoverage(solvedPoints(part))
  for(const [i,pt] of scan.items.entries()){
    if(scan.areas&&solved(pt,scan.areas[i].runs,scan.pitch,height))continue
    if(supported?.(pt,scan.areas[i].runs,scan.pitch,height))continue

    const alternatives=scan.areas?scan.areas[i].samples.map(([x,y])=>[pt[0]+x*scan.pitch,pt[1]+y*scan.pitch,pt[2]]):sites[i]||[]
    let placed=false
    for(const [x,y,z] of [pt,...alternatives]){
      const h=ray(g,[x,y,z-height-.001],[0,0,1],height+.002)
      if(!h)continue
      const contact=arr(h.point)
      if(prior.some(p=>vec(p.tip).distanceTo(h.point)<.08)||added.some(p=>vec(p.tip).distanceTo(h.point)<.08)){
        placed=true;break
      }
      if(offer(contact,true,spacing,'Island')){placed=true;break}
    }
    if(!placed){unresolved++;skipped++}
    if(i%25===0)progress(.5+.14*i/scan.items.length)
  }
  if(action!=='fix'&&!repairing){
    const flat=action==='flats'||j.flat!==false
    const samples=overhangSamples(g,spacing,Math.sin(s.angle*Math.PI/180),flat,progress)
    const {pitch,rim,fill}=samples,regular=action==='flats'?[]:samples.regular
    flatCount=samples.flatCount
    // Budget the entire perimeter and area before placing the first row.
    // Otherwise a broad face can exhaust the cap on one side.
    const rimStep=Math.max(s.stem,spacing*.55,rim.length*pitch/240)
    for(const p of rim)offer(p,false,rimStep,'Rim')
    const available=Math.max(1,600-overhangCount-(regular.some(q=>!q.flat)?60:0))
    const fillStep=Math.max(spacing*.8,pitch*Math.sqrt(fill.length/available))
    for(const p of fill)offer(p,false,fillStep,'Flat')
    for(const q of regular)if(!q.flat)offer(q.p,false,spacing,'Overhang')
  }
  if(!branches)refineTrees(j,obstacles,repairing?[]:prior,added)
  const lab=action==='auto'&&j.mode==='Resin'&&s.smart!==0
  if(lab){
    progress(.955)
    canopy(j,obstacles,prior,added,preset)
    consolidate(j,obstacles,prior,added,preset)
  }
  const burden=lab?sizeResin(j,g,prior,added,preset):null
  const tune=j.mode==='Resin'&&s.smart!==0&&!repairing&&added.length
  if(tune)fitContacts(j,g,prior,added,burden||loads(g,prior.concat(added)))
  refineTapers(j,obstacles,prior,added)
  if(tune)easeTrunks(j,obstacles,prior,added,true)
  if(lab&&!j.plateOnly){
    progress(.967)
    // Direct API calls may not include a plate directory. Keep links in
    // the single-model frame used by the desktop worker in both cases.
    const local=j.parts?j:{...j,active:0,parts:[{...part,pose:j.pose,offset:0,length:raw.length}]}
    if(!j.parts)for(const p of added)p.owner=0
    graft(local,obstacles,prior,added,preset)
    progress(.98)
    rescueResin(local,raw,g,prior,added,preset)
    easeTrunks(local,g,prior,added,true)
    j.next=local.next
  }
  if(lab&&s.peelAssist===1&&added.length){
    peelAssist(raw,obstacles,j,prior,added,burden)
    const job={...j,posts:prior.concat(added)}
    const changes=redistribute(job,obstacles,raw,{burden,allow:new Set(added.map(p=>p.id))})
    if(changes.added||changes.changed){
      added.length=0
      for(const p of job.posts.slice(prior.length))added.push(p)
      j.next=job.next
    }
  }
  const flatTips=added.filter(p=>p.reason==='Flat'||p.reason==='Rim').length
  return {burden,removed:detached.size,kept:prior.length,replaced:added.filter(p=>p.replaces).length,posts:prior.concat(added),next:j.next,warnings:scan.warnings,count:added.length,skipped,unresolved,flatCount,flatTips}
}
