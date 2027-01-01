import {boundedCut} from './bounded-cut.mjs'
import {openCut} from './plane-cut.mjs'
import {drillPath} from './drill-path.mjs'
import {repairs} from './mesh-repair.mjs'
import {Ray,Vector3,DoubleSide,Matrix4,Box3,Triangle} from 'three'
import {clean,index,meshGeometry,join,world} from './geometry.mjs'
import Module from 'manifold-3d'
import {rebuild} from './rebuild.mjs'
import {trimChambers} from './chamber-cut.mjs'
import {keepChamber} from './chamber-policy.mjs'

const within=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
const validate=(v,min,max)=>{if(!within(v,min,max))throw Error('Value outside the supported range.');return v}
const sizeOf=box=>box.getSize(new Vector3())
// A Manifold solid can include closed negative surface shells. Count those
// shells by indexed connectivity and signed volume, not solid count.
function shells(mesh){
 const {vertProperties:v,triVerts:t,numProp:d,mergeFromVert:from,mergeToVert:to}=mesh
 const parents=Uint32Array.from({length:v.length/d},(_,i)=>i)
 function root(k){
  while(parents[k]!==k){parents[k]=parents[parents[k]];k=parents[k]}
  return k
 }
 for(let k=0;k<(from?.length||0);k++)parents[root(from[k])]=root(to[k])
 for(let k=0;k<t.length;k+=3){
  const a=root(t[k]);parents[root(t[k+1])]=a;parents[root(t[k+2])]=a
 }
 const volumes=new Map()
 for(let k=0;k<t.length;k+=3){
  const i=root(t[k]),a=d*t[k],b=d*t[k+1],c=d*t[k+2]
  const six=v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1])+v[a+1]*(v[b+2]*v[c]-v[b]*v[c+2])+v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c])
  volumes.set(i,(volumes.get(i)||0)+six)
 }
 const sealed=new Set()
 for(const [k,x] of volumes)if(x< -1e-7)sealed.add(k)
 return {count:sealed.size,inside:vertex=>sealed.has(root(vertex))}
}
export function pickFaces(raw,indices){
 const out=new Float32Array(indices.length*9)
 for(let n=0;n<indices.length;n++)out.set(raw.subarray(indices[n]*9,indices[n]*9+9),n*9)
 return out
}

// Reconnect an STL triangle soup at shared vertices. Never split a part at
// sharp normal seams. Preserve small shells physically touching larger ones.
export function components(raw,progress,deduplicate){
 const total=raw.length/9,parents=Int32Array.from({length:total},(_,i)=>i)
 const vertices=new Map(),faces=new Set(),keep=[]
 function root(t){
  while(t!==parents[t]){parents[t]=parents[parents[t]];t=parents[t]}
  return t
 }
 let serial=0
 const round=v=>Math.round(v*100000)
 for(let t=0;t<total;t++){
  const ids=[]
  for(let v=t*9;v<t*9+9;v+=3){
   const key=round(raw[v])+','+round(raw[v+1])+','+round(raw[v+2])
   let entry=vertices.get(key)
   if(entry)parents[root(t)]=root(entry.face)
   else vertices.set(key,entry={face:t,id:serial++})
   ids.push(entry.id)
  }
  if(!deduplicate){keep.push(t);continue}
  const key=ids.sort((a,b)=>a-b).join(',')
  if(ids[0]===ids[1]||ids[1]===ids[2]||faces.has(key))continue
  faces.add(key);keep.push(t)
 }
 vertices.clear();faces.clear();progress(.42)
 const parts=new Map()
 for(const t of keep){
  const k=root(t)
  let group=parts.get(k)
  if(!group)parts.set(k,group={ids:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]})
  group.ids.push(t)
  for(let i=0;i<9;i++){
   const a=i%3,x=raw[t*9+i]
   group.min[a]=Math.min(group.min[a],x);group.max[a]=Math.max(group.max[a],x)
  }
 }
 const ordered=[...parts.values()]
 for(const c of ordered)c.span=Math.max(...c.min.map((x,k)=>c.max[k]-x))
 ordered.sort((a,b)=>b.span-a.span||b.ids.length-a.ids.length)
 return {ordered,parts,keep,total,root}
}
export function cleanFragments(raw,limit,progress=()=>{},deduplicate=true){
 validate(limit,0,500)
 const {ordered,parts,keep,total}=components(raw,progress,deduplicate)
 const retain=[],small=[],removed=[]
 for(const c of ordered){
  if(c===ordered[0]||c.span>=limit)for(const t of c.ids)retain.push(t)
  else small.push(c)
 }
 if(!retain.length)throw Error('No usable component.')
 const main=small.length?index(pickFaces(raw,retain)):null
 const identity=new Matrix4()
 let count=0
 for(const [i,c] of small.entries()){
  const mesh=meshGeometry(pickFaces(raw,c.ids))
  const attached=main.boundingBox.intersectsBox(mesh.boundingBox)&&main.boundsTree.intersectsGeometry(mesh,identity)
  if(!attached)count++
  for(const t of c.ids)(attached?retain:removed).push(t)
  mesh.dispose()
  if(i%50===0)progress(.62+.35*i/small.length)
 }
 const duplicates=total-keep.length
 return {raw:pickFaces(raw,retain),removed:pickFaces(raw,removed),count,duplicates,components:parts.size,changed:!!(count||duplicates)}
}

import {distances} from './distance-field.mjs'
// Hollowing needs a full interior distance field. It uses a separate
// memory budget and reports the effective step in the chamber editor.
function volumeField(raw,pitch,wall,progress){
 const g=index(raw),box=g.boundingBox,extent=sizeOf(box).toArray()
 let step=pitch
 const dims=()=>extent.map(s=>Math.ceil(s/step)+6)
 let n=dims()
 while(n[0]*n[1]*n[2]>4500000||Math.max(...n)>1024){
  step*=Math.max(1.025,Math.cbrt(n[0]*n[1]*n[2]/4500000),Math.max(...n)/1024)
  n=dims()
 }
 if(wall&&step>wall*.56)throw Error('Wall is too thin for this model size. Increase the wall thickness.')
 const [nx,ny,nz]=n,plane=nx*ny
 const min=box.min.toArray().map(v=>v-2.471*step)
 const max=n.map((k,i)=>min[i]+(k-1)*step)
 const field=new Float32Array(plane*nz)
 const ray=new Ray(new Vector3(),new Vector3(0,0,1))
 let ambiguous=0
 for(let y=1;y<ny-1;y++){
  for(let x=1;x<nx-1;x++){
   ray.origin.set(min[0]+x*step,min[1]+y*step,min[2])
   const hits=g.boundsTree.raycast(ray,DoubleSide).sort((a,b)=>a.distance-b.distance)
   let last=-1,winding=0,start
   for(const hit of hits){
    if(hit.distance-last<1e-6)continue
    last=hit.distance
    if(!winding)start=hit.distance
    winding+=hit.face.normal.z<0?1:-1
    if(winding===0){
     for(let z=Math.ceil(start/step);z<Math.ceil(hit.distance/step);z++)field[x+y*nx+plane*z]=1e10
    }
   }
   if(winding)ambiguous++
  }
  if(y%8===0)progress(.1+.37*y/ny)
 }
 distances(field,n)
 for(let k=0;k<field.length;k++)field[k]=Math.sqrt(field[k])-.5-wall/step
 function sdf(p){
  const x=(p[0]-min[0])/step,y=(p[1]-min[1])/step,z=(p[2]-min[2])/step
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
  if(a<0||a>=nx-1||b<0||b>=ny-1||c<0||c>=nz-1)return -step
  const t=a+b*nx+c*plane,u=x-a,v=y-b,w=z-c
  const slice=i=>((1-u)*field[i]+u*field[i+1])*(1-v)+((1-u)*field[i+nx]+u*field[i+nx+1])*v
  return step*((1-w)*slice(t)+w*slice(t+plane))
 }
 return {sdf,step,bounds:{min,max},ambiguous}
}

function triangles(solid,exteriorOnly=false){
 if(solid.status()!=='NoError'||!solid.numTri())throw Error('Operation produced no closed geometry.')
 const mesh=solid.getMesh(),a=mesh.vertProperties,tri=mesh.triVerts,out=new Float32Array(3*tri.length)
 // The level set can close sub-grid passages during simplification.
 // On an explicit solid rebuild retain only the outward closed shells.
 const filter=exteriorOnly?shells(mesh):null
 let n=0
 for(let i=0;i<tri.length;i+=3){
  if(filter?.inside(tri[i]))continue
  for(let j=i;j<i+3;j++){
   const k=tri[j]*mesh.numProp
   out[n++]=a[k];out[n++]=a[k+1];out[n++]=a[k+2]
  }
 }
 return clean(out.subarray(0,n))
}
// Verify boundaries on the actual result, even for a second vent into an
// already open chamber. Each cutter has a distinct source ID. Its side must
// share real edges with the skin and inner wall, not just graze a vertex.
function verifyBores(mesh,innerID,{first,paths}){
 const {vertProperties:v,triVerts:t,numProp:d,runIndex,runOriginalID}=mesh
 const edges=new Map(),stride=v.length/d
 const boundary=new Uint8Array(paths.length),caps=new Uint8Array(paths.length)
 const key=(a,b)=>a<b?a*stride+b:b*stride+a
 for(const [run,id] of runOriginalID.entries()){
  const i=id-first,p=paths[i]
  if(!p)continue
  const m=p.transform
  const depth=k=>(v[k*d]-m[12])*m[8]+(v[k*d+1]-m[13])*m[9]+(v[k*d+2]-m[14])*m[10]
  for(let k=runIndex[run];k<runIndex[run+1];k+=3){
   const a=t[k],b=t[k+1],c=t[k+2]
   edges.set(key(a,b),i);edges.set(key(b,c),i);edges.set(key(c,a),i)
   if(Math.min(depth(a),depth(b),depth(c))>p.length-.00005)caps[i]=1
  }
 }
 for(const [run,id] of runOriginalID.entries()){
  if(id!==innerID&&id!==innerID-1)continue
  const flag=id===innerID?2:1
  for(let k=runIndex[run];k<runIndex[run+1];k+=3){
   for(let j=0;j<3;j++){
    const i=edges.get(key(t[k+j],t[k+(j+1)%3]))
    if(i!==undefined)boundary[i]|=flag
   }
  }
 }
 for(const [i,p] of paths.entries()){
  p.connected=boundary[i]===3
  if(p.status==='open'&&!p.connected)p.status='unconfirmed'
  else if(p.connected&&(p.status==='blind'||(caps[i]&&p.status==='open')))p.status='partial'
 }
}
// Keep chamber faces at the end of each part. A single saved count survives
// poses, scaling and project reload. Manifold carries the source face group
// through booleans even after a drain links the two sides of the wall.
function shellResult(output,innerID,bores,tempID){
 const mesh=output.getMesh(),{vertProperties:v,triVerts:t,numProp:d,runIndex,runOriginalID}=mesh
 if(bores&&innerID!==undefined)verifyBores(mesh,innerID,bores)
 const closed=shells(mesh),interior=new Uint8Array(t.length/3)
 let total=0,discard=0
 for(let run=0;run<runOriginalID.length;run++){
  if(tempID!==undefined&&runOriginalID[run]===tempID){
   interior.fill(2,runIndex[run]/3,runIndex[run+1]/3)
   discard+=3*(runIndex[run+1]-runIndex[run])
   continue
  }
  for(let i=runIndex[run];i<runIndex[run+1];i+=3){
   if(runOriginalID[run]===innerID||closed.inside(t[i])){interior[i/3]=1;total+=9}
  }
 }
 const out=new Float32Array(3*t.length-discard),boundary=out.length-total
 let front=0,back=boundary
 for(let i=0;i<t.length;i+=3){
  const inward=interior[i/3]
  if(inward===2)continue
  let k=inward?back:front
  for(let j=i;j<i+3;j++){
   const a=t[j]*d
   out[k++]=v[a];out[k++]=v[a+1];out[k++]=v[a+2]
  }
  if(inward)back=k
  else front=k
 }
 const outside=clean(out.subarray(0,boundary))
 const inside=total?clean(out.subarray(boundary)):null
 if(inside&&outside.length!==boundary)out.set(inside,outside.length)
 const length=outside.length+(inside?.length||0)
 return {raw:length===out.length?out:out.slice(0,length),sealed:closed.count,innerFaces:(inside?.length||0)/9}
}
function solidOf(M,raw,own,groups={},report,merge=true){
 try{
  const mesh=new M.Mesh({...groups,numProp:3,vertProperties:raw,triVerts:Uint32Array.from({length:raw.length/3},(_,i)=>i)})
  const input=own(new M.Manifold(mesh.merge()))
  if(input.status()!=='NoError'||input.volume()<=0)throw Error()
  const bodies=input.decompose().map(own)
  // A negative shell already represents a cavity. Unioning it independently
  // would lose the meaning of its winding.
  if(merge&&bodies.length>1&&bodies.every(b=>b.volume()>0)){
   const merged=own(M.Manifold.union(bodies))
   if(merged.status()!=='NoError'||!(merged.volume()>0))throw Error()
   if(report&&(Math.abs(merged.volume()-input.volume())>1e-7||merged.numTri()!==input.numTri()))report.union=true
   return merged
  }
  return input
 }catch{throw Error('Mesh is open or inconsistent. Preview Rebuild solid first.')}
}

// Keep temporary closures in their own Manifold run. They are excluded
// from drill depth measurements and discarded when the result is expanded.
function loadSurface(M,own,candidate,merge=true){
 const {raw,innerFaces,caps}=candidate
 const temporary=!!caps?.length
 if(!innerFaces&&!temporary)return {...candidate,solid:solidOf(M,raw,own,{},candidate.repair,merge)}
 const first=M.Manifold.reserveIDs(3),tempID=temporary?first+2:undefined
 const runs=[0],tags=[first]
 if(innerFaces){runs.push(raw.length/3-3*innerFaces);tags.push(first+1)}
 if(temporary){runs.push(raw.length/3);tags.push(tempID)}
 const data=temporary?join([raw,caps]):raw
 runs.push(data.length/3)
 const solid=solidOf(M,data,own,{runIndex:Uint32Array.from(runs),runOriginalID:Uint32Array.from(tags)})
 return {...candidate,solid,innerID:innerFaces?first+1:undefined,tempID}
}
async function prepareSurface(M,raw,own,opts,local=false,manual=false){
 const innerFaces=Number.isInteger(opts.innerFaces)&&opts.innerFaces>0&&opts.innerFaces*9<raw.length?opts.innerFaces:0
 if(!manual){
  try{return loadSurface(M,own,{raw,innerFaces})}catch{}
 }
 const limit=validate(opts.patchLimit??2,0,100),weld=validate(opts.weldLimit??.02,0,.15)
 for await(const candidate of repairs(raw,innerFaces,local,limit,weld)){
  const merge=!manual||!!opts.joinSolids
  try{return loadSurface(M,own,candidate,merge)}catch{}
  // A consistently inside-out exterior has no mismatched edge pairs.
  // Reverse the whole object, never individual cavity shells.
  if(!candidate.innerFaces&&!candidate.caps.length){
   const reversed=candidate.raw.slice()
   for(let i=0;i<reversed.length;i+=9)for(let k=i;k<i+3;k++){
    const x=reversed[k];reversed[k]=reversed[k+3];reversed[k+3]=x
   }
   try{return loadSurface(M,own,{...candidate,raw:reversed,repair:{...candidate.repair,flips:reversed.length/9-candidate.repair.flips}},merge)}catch{}
  }
 }
 throw Error('Could not close every edge. In Clean up, increase Max opening or Weld distance and preview Make manifold. Use Rebuild solid only if necessary.')
}
// Last resort for a damaged, unrelated part of a multi-shell STL. Work
// only on the picked component plus every shell whose bounds overlap it.
// Excluded faces are copied verbatim, and no tool may enter their bounds.
async function localSurface(M,raw,own,opts,points){
 try{return await prepareSurface(M,raw,own,opts,true)}
 catch(error){
  if(opts.innerFaces||!points.length)throw error
  const {parts,root}=components(raw,()=>{},false)
  if(parts.size<2||parts.size>4096)throw error
  const geo=index(raw),picked=new Set()
  for(const p of points){
   const hit=geo.boundsTree.closestPointToPoint(new Vector3(...p),{},0,.002)
   if(!hit)throw error
   picked.add(parts.get(root(hit.faceIndex)))
  }
  const box=p=>new Box3(new Vector3(...p.min),new Vector3(...p.max))
  const bounds=new Box3()
  for(const p of picked)bounds.union(box(p))
  let changed=true
  while(changed){
   changed=false
   for(const p of parts.values())if(!picked.has(p)&&box(p).expandByScalar(.025).intersectsBox(bounds)){
    picked.add(p);bounds.union(box(p));changed=true
   }
  }
  if(picked.size===parts.size)throw error
  const ids=[],rest=[]
  for(let i=0;i<raw.length/9;i++)(picked.has(parts.get(root(i)))?ids:rest).push(i)
  const region=await prepareSurface(M,pickFaces(raw,ids),own,opts,true)
  region.untouched=pickFaces(raw,rest)
  region.excluded=[...parts.values()].filter(p=>!picked.has(p)).map(box)
  region.repair={...region.repair,skipped:region.excluded.length}
  return region
 }
}
function restoreSurface(surface,result){
 if(surface.untouched)result.raw=join([surface.untouched,result.raw])
 return result
}
function guardCaps({caps,excluded},matrix,min,max){
 if(excluded){
  const bounds=new Box3(new Vector3(...min),new Vector3(...max)).applyMatrix4(matrix)
  if(excluded.some(b=>b.intersectsBox(bounds)))throw Error('This cut could reach another damaged part. Shorten it or repair the mesh.')
 }
 if(!caps?.length)return
 const inv=matrix.clone().invert(),box=new Box3(new Vector3(...min),new Vector3(...max)).expandByScalar(.0001)
 const triangle=new Triangle()
 for(let i=0;i<caps.length;i+=9){
  triangle.a.fromArray(caps,i).applyMatrix4(inv)
  triangle.b.fromArray(caps,i+3).applyMatrix4(inv)
  triangle.c.fromArray(caps,i+6).applyMatrix4(inv)
  if(box.intersectsTriangle(triangle))throw Error('The cut crosses an open edge. Move it, shorten the depth or repair the opening first.')
 }
}
export {drillPath} from './drill-path.mjs'
// A preview only needs the proposed voids. Retain their individual ranges in
// a single array so the layer renderer can reuse its scanline working memory.
// Approximate the widest section by accumulating projected signed face
// areas over Z. The seek target stays away from tiny tips and narrow necks.
function sectionHeight(a,box){
 const lo=box.min.z,h=box.max.z-lo,n=48,levels=new Float64Array(n+1)
 if(!h)return lo
 for(let k=0;k<a.length;k+=9){
  const z=(a[k+2]+a[k+5]+a[k+8])/3
  const area=(a[k+3]-a[k])*(a[k+7]-a[k+1])-(a[k+4]-a[k+1])*(a[k+6]-a[k])
  levels[Math.round(n*(z-lo)/h)]-=area
 }
 let sum=0,best=-Infinity,at=.5
 for(let k=0;k<n;k++){
  sum+=levels[k]
  const t=(k+.5)/n,score=sum*(1-.3*(t-.5)**2)
  if(score>best){at=t;best=score}
 }
 return lo+h*at
}
function chamberPlan(chambers,pose,original=chambers,own){
 const parts=[],arrays=[]
 let end=0
 for(const {body,volume} of chambers){
  const a=triangles(body)
  const raw=pose?world(a,pose):a
  const box=meshGeometry(raw).boundingBox
  const center=box.getCenter(new Vector3()).toArray(),size=sizeOf(box).toArray()
  end+=raw.length
  parts.push({volume,center,size,end,z:sectionHeight(raw,box)})
  arrays.push(raw)
 }
 const trims=[]
 for(const [id,c] of chambers.entries()){
  if(c===original[id])continue
  const removed=own(original[id].body.subtract(c.body))
  const a=triangles(removed)
  arrays.push(pose?world(a,pose):a)
  end+=a.length
  trims.push({id,end,volume:original[id].volume-c.volume})
 }
 return {parts,trims,raw:join(arrays)}
}
// Resolve the actual underside contact in source space. Never use the
// nearest small fragment as a substitute for the selected component.
function looseIsland(raw,opts,progress){
 const contact=new Vector3(...opts.contact)
 const hit=index(raw).boundsTree.closestPointToPoint(contact,{},0,.001)
 if(!hit)throw Error('Surface changed. Check islands again.')
 const {ordered,parts,keep,root}=components(raw,progress,false)
 const key=root(hit.faceIndex),piece=parts.get(key)
 if(piece===ordered[0]||piece.span>3)return
 const ids=keep.filter(i=>root(i)!==key)
 const retained=pickFaces(raw,ids),removed=pickFaces(raw,piece.ids)
 const rest=index(retained),fragment=meshGeometry(removed)
 if(rest.boundingBox.intersectsBox(fragment.boundingBox)&&rest.boundsTree.intersectsGeometry(fragment,new Matrix4()))return
 let innerFaces=opts.innerFaces||0
 if(innerFaces&&piece.ids.some(i=>i>=keep.length-innerFaces))throw Error('This is an inner wall. Check the hollow model instead.')
 if(innerFaces>=ids.length)throw Error('Cannot remove the outer wall.')
 return {changed:true,raw:retained,removed,innerFaces,span:piece.span}
}

// Trim only the first unsupported layer in its original scan frame. Bound
// the cut in XY and reject cuts that catch multiple disconnected features.
function trimIsland(M,surface,{region,pose,layer,pitch},own){
 const {solid,innerID,tempID,repair}=surface
 const {point:[x,y,z],runs}=region
 pitch=region.pitch??pitch
 let left=0,right=0,bottom=0,top=0
 for(let i=0;i<runs.length;i+=3){
  bottom=Math.min(bottom,runs[i]);top=Math.max(top,runs[i])
  left=Math.min(left,runs[i+1]);right=Math.max(right,runs[i+2])
 }
 const width=(right-left+3)*pitch,height=(top-bottom+3)*pitch
 if(!runs.length||Math.max(width,height)>2||layer>.5)throw Error('Too large for a local trim. Try a support instead.')
 const origin=new Matrix4().makeTranslation(x+(left-1.5)*pitch,y+(bottom-1.5)*pitch,z-layer)
 const transform=new Matrix4().fromArray(pose).invert().multiply(origin)
 const box=own(M.Manifold.cube([width,height,layer*1.2]))
 const cutter=own(box.transform(transform.toArray()))
 guardCaps(surface,transform,[0,0,0],[width,height,layer*1.2])
 const cut=own(solid.intersect(cutter)),result=own(solid.subtract(cutter))
 if(cut.decompose().map(own).length!==1||cut.volume()<=0||result.volume()<=0||
    result.decompose().map(own).length!==solid.decompose().map(own).length)
  throw Error('Cannot isolate this detail safely. Try a support instead.')
 return restoreSurface(surface,{...shellResult(result,innerID,null,tempID),removed:triangles(cut),changed:true,trim:true,repair})
}
export async function processMesh(raw,op,opts={},progress=()=>{},wasmBinary){
 if(op==='cleanup')return cleanFragments(raw,opts.limit,progress)
 if(op==='hollow'||op==='chambers'){
  const session=await prepareHollow(raw,opts,progress,wasmBinary)
  try{
   if(op==='chambers')return session.preview()
   return session.apply(opts)
  }finally{session.dispose()}
 }
 if(op==='island'){
  const loose=looseIsland(raw,opts,progress)
  if(loose)return loose
 }
 if(!['splitPlane','rebuild','holes','island','repairMesh'].includes(op))throw Error('Unknown mesh operation.')
 const M=await Module(wasmBinary?{wasmBinary}:{})
 M.setup()
 const allocated=[],own=m=>{allocated.push(m);return m}
 try{
  if(op==='splitPlane'){
   if(opts.center){
    const local=boundedCut(raw,opts,M)
    if(local){
     for(const piece of local){
      // Validate both capped outputs without re-meshing untouched surfaces.
      try{
       const {solid}=loadSurface(M,own,{raw:piece.raw},false)
       const sealed=shells(solid.getMesh()).count
       piece.shellInfo={innerFaces:0,...piece.shellInfo,sealed}
       delete piece.localSeal
      }catch{
       // Keep the same explicit warning as an unrestricted local repair.
       piece.localSeal=true
      }
     }
     return local
    }
   }
   // The plane is expressed in file coordinates. Both process surfaces
   // receive exactly the same cut regardless of their independent poses.
   let surface
   try{surface=loadSurface(M,own,{raw,innerFaces:opts.innerFaces},false)}
   catch{return openCut(raw,opts,M)}
   const halves=surface.solid.splitByPlane(opts.normal,opts.offset).map(own).reverse()
   return halves.map(h=>{
    if(h.status()!=='NoError'||!h.numTri()||h.volume()<=0)throw Error('Choose a plane with solid material on both sides.')
    const {raw,innerFaces,sealed}=shellResult(h,surface.innerID)
    return {raw,shellInfo:{sealed,innerFaces,...(opts.wall?{wall:opts.wall}:{})}}
   })
  }
  if(op==='island')return trimIsland(M,await localSurface(M,raw,own,opts,[opts.contact]),opts,own)
  if(op==='repairMesh'){
   // Keep the inner-face suffix of a hollow model intact. Loose-piece
   // filtering is optional and must never discard an enclosed cavity.
   const loose=opts.limit&&!opts.innerFaces?cleanFragments(raw,opts.limit,progress,false):null
   const result=await prepareSurface(M,loose?.changed?loose.raw:raw,own,opts,false,true)
   const {repair,innerFaces}=result
   if(loose){repair.loose=loose.count;repair.removed+=loose.duplicates}
   const changed=!!(repair.union||repair.loose||repair.removed||repair.flips||repair.fins||repair.welds||repair.patches||repair.splits)
   const final=repair.union?shellResult(result.solid):{raw:result.raw,innerFaces,sealed:shells(result.solid.getMesh()).count}
   if(repair.union)solidOf(M,final.raw,own)
   return {...final,repair,changed,removed:loose?.removed}
  }
  if(op==='rebuild'){
   const result=await rebuild(raw,validate(opts.pitch,.05,3),f=>progress(.57*f))
   // Rejoin locked strip seams, remove collinear faces, and validate the
   // closed result once, before either the preview or Apply can use it.
   progress(.6)
   const mesh=new M.Mesh({numProp:3,vertProperties:result.raw,triVerts:Uint32Array.from({length:result.raw.length/3},(_,i)=>i)})
   const rebuilt=own(new M.Manifold(mesh.merge()))
   if(rebuilt.status()!=='NoError')throw Error('Rebuild could not close this mesh. Try a different grid step.')
   progress(.78)
   const reduced=own(rebuilt.simplify(result.step*.1))
   result.raw=triangles(reduced,true)
   return result
  }
  if(!opts.holes?.length||opts.holes.length>64)throw Error('Choose 1 to 64 holes.')
  const surface=await localSurface(M,raw,own,opts,opts.holes.map(h=>h.point))
  let {solid,innerID,innerFaces:inner,tempID,caps,repair}=surface
  raw=surface.raw
  if(!inner&&shells(solid.getMesh()).count){
   const sorted=shellResult(solid,undefined,null,tempID)
   raw=sorted.raw;inner=sorted.innerFaces
   ;({solid,innerID,tempID}=loadSurface(M,own,{raw,innerFaces:inner,caps}))
  }
  progress(.08)
  {
   const g=index(raw),inside=inner?i=>i>=raw.length/9-inner:null
   const paths=opts.holes.map(h=>drillPath(g,h,inside))
   const first=M.Manifold.reserveIDs(paths.length)
   let output=solid
   for(const [i,hole] of opts.holes.entries()){
    const path=paths[i],r=hole.diameter/2
    guardCaps(surface,new Matrix4().fromArray(path.transform),[-r,-r,0],[r,r,path.length])
    const cylinder=own(M.Manifold.cylinder(path.length,r,r,48))
    const tool=own(own(cylinder.asOriginal(first+i)).transform(path.transform))
    const before=output.volume()
    output=own(output.subtract(tool))
    if(output.status()!=='NoError'||!(before-output.volume()>1e-5))throw Error('Hole '+(i+1)+' missed the wall or duplicates another hole.')
    progress(.1+.85*(i+1)/paths.length)
   }
   return restoreSurface(surface,{...shellResult(output,innerID,{first,paths},tempID),paths,changed:true,repair})
  }
 }finally{
  for(const m of allocated.reverse())m.delete()
 }
}

function sampleBody(M,own,raw,opts,wall,progress){
 const field=volumeField(raw,validate(opts.pitch,.05,3),wall,progress)
 const {step,ambiguous}=field
 progress(.54)
 const sampled=own(M.Manifold.levelSet(field.sdf,field.bounds,step))
 if(sampled.status()!=='NoError'||!sampled.numTri())throw Error(wall?'No space for this wall thickness.':'No solid interior found.')
 const reduced=own(sampled.simplify(step*.14))
 progress(.8)
 return {reduced,step,ambiguous}
}

// Keep this exact decomposition alive in the dedicated worker while the
// user inspects it. No second measurement or ID remapping on commit.
export async function prepareHollow(raw,opts,progress=()=>{},wasmBinary){
 const M=await Module(wasmBinary?{wasmBinary}:{})
 M.setup()
 const allocated=[],own=m=>{allocated.push(m);return m}
 function dispose(){while(allocated.length)allocated.pop().delete()}
 try{
  const wall=validate(opts.wall,.3,50)
  let surface
  try{surface=await prepareSurface(M,raw,own,opts);raw=surface.raw}catch{ /* Allow inspection of unrepairable open meshes. */ }
  const {reduced,step,ambiguous}=sampleBody(M,own,raw,opts,wall,progress)
  const chambers=reduced.decompose().map(own).map(body=>({body,volume:body.volume()})).sort((a,b)=>b.volume-a.volume)
  if(!chambers.length)throw Error('No space for this wall thickness.')
  let active=chambers,retained=new Set(),applied=[],solid=surface?.solid
  // Measure the same solid used at commit. An open mesh can still be inspected.
  function measure(){
   if(!solid)throw Error('Hollowing still needs a closed surface. Increase Max opening or try Make manifold before Rebuild solid.')
   return solid.volume()
  }
  function preview(cuts=opts.cuts||[]){
   // A worker message clones the strokes. Compare their values before
   // reusing any measured bodies. Undo and edited prefixes replay losslessly.
   const temp=[],hold=m=>{temp.push(m);return m}
   try{
    const keys=cuts.map(c=>JSON.stringify(c))
    const append=applied.length<=keys.length&&applied.every((key,i)=>key===keys[i])
    const start=append?active:chambers,extra=append?cuts.slice(applied.length):cuts
    const next=extra.length?trimChambers(M,start,extra,hold):start
    const plan=chamberPlan(next,opts.pose,chambers,hold)
    const keep=new Set(next.filter((c,i)=>c!==chambers[i]).map(c=>c.body))
    for(const m of retained)if(!keep.has(m))m.delete()
    retained=keep;active=next;applied=keys
    let solidVolume
    try{solidVolume=measure()}catch{solidVolume=null}
    return {step,ambiguous,plan,solidVolume,repair:surface?.repair}
   }finally{
    for(const m of temp.reverse())if(!retained.has(m))m.delete()
   }
  }
  function apply(settings){
   validate(settings.chamber,0,100000000)
   const marks=settings.cuts?.filter(c=>keepChamber(chambers[c.id].volume,c.id,settings))
   const bodies=marks?.length?trimChambers(M,chambers,marks,own,true):active
   // A neck cut may shrink a kept void below the original threshold.
   const keep=bodies.filter((c,i)=>keepChamber(marks?.length?chambers[i].volume:c.volume,i,settings)).map(c=>c.body)
   if(!keep.length)throw Error('All cavities are filled. Keep a chamber to hollow the model.')
   progress(.1)
   measure()
   progress(.55)
   const voids=bodies===chambers&&keep.length===chambers.length?reduced:own(M.Manifold.union(keep))
   const output=own(solid.subtract(voids))
   const volume=solid.volume()-output.volume()
   if(!(volume>0)||output.status()!=='NoError')throw Error('No valid cavity formed. Try a smaller pitch.')
   progress(.96)
   return {...shellResult(output),repair:surface?.repair,step,ambiguous,volume,chambers:keep.length,filled:chambers.length-keep.length,changed:true}
  }
  return {preview,apply,dispose(){for(const m of retained)m.delete();dispose()}}
 }catch(e){dispose();throw e}
}

