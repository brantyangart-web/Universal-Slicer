import {MeshoptSimplifier} from 'meshoptimizer/simplifier'
import {ShapeUtils,Vector2,Vector3,Box3} from 'three'

// Operate on position IDs, never the user's vertex buffer. Only unmatched
// edges participate in a tolerance weld. Keep one original endpoint, so a
// chain of nearby samples cannot walk a vertex beyond the specified limit.
function stitch(raw,ids,boundary,tolerance){
 const vertices=new Set(boundary.flatMap(e=>[ids[e],ids[next(e)]]))
 const bins=new Map(),replace=new Map()
 for(const i of vertices){
  const a=3*i,x=raw[a],y=raw[a+1],z=raw[a+2]
  const u=Math.floor(x/tolerance),v=Math.floor(y/tolerance),w=Math.floor(z/tolerance)
  let best=tolerance*tolerance,match
  for(let r=u-1;r<=u+1;r++)for(let s=v-1;s<=v+1;s++)for(let t=w-1;t<=w+1;t++){
   const bin=bins.get(r+','+s+','+t)
   if(!bin)continue
   for(const j of bin){
    const d=(x-raw[j*3])**2+(y-raw[j*3+1])**2+(z-raw[j*3+2])**2
    if(d<=best){best=d;match=j}
   }
  }
  if(match!==undefined)replace.set(i,match)
  else{
   const key=u+','+v+','+w
   if(!bins.has(key))bins.set(key,[])
   bins.get(key).push(i)
  }
 }
 if(!replace.size)return
 const out=ids.slice()
 for(let i=0;i<out.length;i++)out[i]=replace.get(ids[i])??ids[i]
 return {ids:out,welds:replace.size}
}
const next=e=>e%3===2?e-2:e+1
// Find a sheet attached along overloaded edges. Walk only ordinary
// edge pairs, never cross a fan. A strip is removable only if every
// edge at its attachment will have exactly two surviving neighbors.
function danglingSheets(pair,ids,skip){
 const visited=new Uint8Array(skip.length),fans=new Map()
 const key=e=>Math.min(ids[e],ids[next(e)])*ids.length+Math.max(ids[e],ids[next(e)])
 for(let e=0;e<pair.length;e++)if(pair[e]===-2){
  const k=key(e)
  fans.set(k,(fans.get(k)||0)+1)
 }
 if(!fans.size)return 0
 const strips=[]
 for(let e=0;e<pair.length;e++)if(pair[e]===-2&&!visited[Math.floor(e/3)]){
  const faces=[Math.floor(e/3)],joins=new Set()
  visited[faces[0]]=1
  let free=0,valid=true
  for(let i=0;i<faces.length;i++)for(let k=3*faces[i];k<3*faces[i]+3;k++){
   const h=pair[k]
   if(h===-1)free++
   else if(h===-2){
    const x=key(k)
    if(joins.has(x)||fans.get(x)!==3)valid=false
    joins.add(x)
   }else if(!visited[Math.floor(h/3)]){
    visited[Math.floor(h/3)]=1;faces.push(Math.floor(h/3))
   }
  }
  if(valid&&free&&faces.length<=256)strips.push({faces,joins})
 }
 const shared=new Set(),claimed=new Set()
 for(const s of strips)for(const k of s.joins){
  if(claimed.has(k))shared.add(k)
  claimed.add(k)
 }
 let n=0
 for(const s of strips)if(![...s.joins].some(k=>shared.has(k))){
  for(const f of s.faces)skip[f]=1
  n+=s.faces.length
 }
 return n
}
function collinear(raw,a,b,c){
 const x=raw[3*b]-raw[3*a],y=raw[3*b+1]-raw[3*a+1],z=raw[3*b+2]-raw[3*a+2]
 const u=raw[3*c]-raw[3*a],v=raw[3*c+1]-raw[3*a+1],w=raw[3*c+2]-raw[3*a+2]
 return x*v===y*u&&x*w===z*u&&y*w===z*v
}
// On touching closed parts a shared face can occur twice legitimately.
// In the fallback pass remove a repeated face only where two or more
// edges have odd incidence. The third can border a missing face. The final solid import is mandatory.
function topology(raw,ids,preserve=false){
 const count=ids.length/3,skip=new Uint8Array(count),seen=new Set()
 let removed=0
 const incidence=new Map(),keyAt=e=>Math.min(ids[e],ids[next(e)])*ids.length+Math.max(ids[e],ids[next(e)])
 if(preserve)for(let e=0;e<ids.length;e++){
  const k=keyAt(e)
  incidence.set(k,(incidence.get(k)||0)+1)
 }
 for(let i=0;i<ids.length;i+=3){
  const [a,b,c]=[ids[i],ids[i+1],ids[i+2]].sort((x,y)=>x-y)
  const key=a+','+b+','+c
  if(a===b||b===c||collinear(raw,a,b,c)){skip[i/3]=1;removed++;continue}
  if(seen.has(key)){
   const keys=[keyAt(i),keyAt(i+1),keyAt(i+2)]
   if(!preserve||keys.filter(k=>incidence.get(k)%2===1).length>=2){
    skip[i/3]=1;removed++
    if(preserve)for(const k of keys)incidence.set(k,incidence.get(k)-1)
    continue
   }
  }
  seen.add(key)
 }
 seen.clear();incidence.clear()
 const edges=new Map(),pair=new Int32Array(ids.length)
 let fins=0
 // Rebuild the adjacency after removing any dangling strips.
 for(let pass=0;pass<2;pass++){
  edges.clear();pair.fill(-1)
  for(let e=0;e<ids.length;e++){
   if(skip[Math.floor(e/3)])continue
   const a=ids[e],b=ids[next(e)],key=Math.min(a,b)*ids.length+Math.max(a,b)
   const h=edges.get(key)
   if(h===undefined)edges.set(key,e)
   else if(pair[h]===-1){pair[e]=h;pair[h]=e}
   else{
    if(pair[h]>=0)pair[pair[h]]=-2
    pair[h]=pair[e]=-2
   }
  }
  if(pass)break
  fins=danglingSheets(pair,ids,skip)
  if(!fins)break
 }
 edges.clear()
 const flip=new Int8Array(count).fill(-1),queue=new Uint32Array(count),boundary=[]
 let flips=0,conflicts=0
 for(let t=0;t<count;t++){
  if(skip[t]||flip[t]>=0)continue
  let n=1,rev=0
  queue[0]=t;flip[t]=0
  for(let p=0;p<n;p++){
   const f=queue[p]
   rev+=flip[f]
   for(let e=3*f;e<3*f+3;e++){
    const h=pair[e]
    if(h===-1){boundary.push(e);continue}
    if(h<0){if(!preserve)conflicts++;continue}
    const other=Math.floor(h/3),expected=flip[f]^Number(ids[e]===ids[h])
    if(flip[other]<0){flip[other]=expected;queue[n++]=other}
    else if(flip[other]!==expected)conflicts++
   }
  }
  // Preserve majority winding independently for each shell (including voids).
  if(rev>n/2)for(let k=0;k<n;k++)flip[queue[k]]^=1
  flips+=Math.min(rev,n-rev)
 }
 return {ids,skip,flip,boundary,conflicts,removed,fins,flips}
}

function patch(raw,loop){
 const pts=loop.map(i=>new Vector3().fromArray(raw,i*3))
 const normal=new Vector3(),a=new Vector3(),b=new Vector3()
 for(let i=2;i<pts.length;i++)normal.add(a.subVectors(pts[i-1],pts[0]).cross(b.subVectors(pts[i],pts[0])))
 if(normal.lengthSq()<1e-22)return
 normal.normalize()
 const size=new Box3().setFromPoints(pts).getSize(a).length()
 if(pts.some(p=>Math.abs(b.subVectors(p,pts[0]).dot(normal))>Math.min(.5,size*.25)))return
 const axis=Math.abs(normal.x)>.8?new Vector3(0,1,0):new Vector3(1,0,0)
 const u=axis.cross(normal).normalize(),v=normal.clone().cross(u)
 const shape=pts.map(p=>new Vector2(p.dot(u),p.dot(v)))
 const faces=ShapeUtils.triangulateShape(shape,[])
 if(faces.length!==loop.length-2)return
 const ids=[]
 for(const [i,j,k] of faces){
  const cross=a.subVectors(pts[j],pts[i]).cross(b.subVectors(pts[k],pts[i])).dot(normal)
  if(cross<1e-14)return
  ids.push(loop[i],loop[j],loop[k])
 }
 return {ids,size}
}

function finish(raw,t,innerFaces,temporary,limit){
 const {ids,skip,flip,boundary,conflicts,removed,fins,flips,welds=0,tolerance=0}=t
 if(conflicts||boundary.length>60000)return
 const innerStart=skip.length-innerFaces
 // Several holes can meet at one vertex. Trace directed boundary
 // walks, splitting at repeated vertices to recover simple cycles.
 const links=new Map(),splits=new Map()
 for(const e of boundary){
  const f=Math.floor(e/3)
  const a=ids[flip[f]?e:next(e)],b=ids[flip[f]?next(e):e]
  if(!links.has(a))links.set(a,[])
  links.get(a).push({a,b,f})
 }
 const loops=[]
 for(const [start,out] of links)while(out.length){
  const path=[],visits=new Map()
  let p=start
  do{
   const e=links.get(p)?.pop()
   if(!e)return
   visits.set(p,path.length);path.push(e);p=e.b
   if(visits.has(p)){
    const ring=path.splice(visits.get(p))
    if(ring.length<3||ring.length>2048||ring.every(x=>x.f===ring[0].f))return
    loops.push(ring)
    for(const x of ring)visits.delete(x.a)
   }
  }while(path.length)
 }
 const outerCaps=[],innerCaps=[],temp=[]
 let patches=0,openings=0
 for(const ring of loops){
  const loop=ring.map(e=>e.a)
  // A long edge opposite a chain of collinear edges is a split
  // seam. Reuse the existing vertices, without creating a thin patch.
  let fixed=false
  if(loop.length>=3){
   const length=i=>new Vector3().fromArray(raw,3*loop[i]).distanceToSquared(new Vector3().fromArray(raw,3*loop[(i+1)%loop.length]))
   let k=0
   for(let i=1;i<loop.length;i++)if(length(i)>length(k))k=i
   const chain=loop.slice(k+1).concat(loop.slice(0,k+1))
   const a=loop[k],b=chain[0],start=new Vector3().fromArray(raw,b*3)
   const edge=new Vector3().fromArray(raw,a*3).sub(start)
   let prev=0
   const straight=chain.slice(1,-1).every(id=>{
    const delta=new Vector3().fromArray(raw,id*3).sub(start)
    const t=edge.dot(delta)/edge.lengthSq()
    if(t<=prev||t>=1||delta.addScaledVector(edge,-t).length()>.00001)return false
    prev=t
    return true
   })
   if(straight){
    const f=ring[k].f
    if(splits.has(f))return
    const c=ids.subarray(3*f,3*f+3).find(i=>i!==a&&i!==b)
    if(chain.includes(c))return
    const triangles=[]
    for(let i=1;i<chain.length;i++)triangles.push(chain[i-1],chain[i],c)
    splits.set(f,triangles)
    fixed=true
   }
  }
  if(fixed)continue
  const cap=patch(raw,loop)
  if(!cap)return
  if(cap.size<=limit){
   const interior=ring.every(e=>e.f>=innerStart)
   if(!interior&&ring.some(e=>e.f>=innerStart))return
   ;(interior?innerCaps:outerCaps).push(...cap.ids);patches++
  }else if(temporary){temp.push(...cap.ids);openings++}
  else return
 }
 const added=[...splits.values()].reduce((n,t)=>n+t.length/3-1,0)
 const length=raw.length-9*(removed+fins-added)+3*(outerCaps.length+innerCaps.length+temp.length)
 if(!length)return
 const data=new Float32Array(length)
 let pos=0
 function add(i){data[pos++]=raw[3*i];data[pos++]=raw[3*i+1];data[pos++]=raw[3*i+2]}
 function copy(start,end){
  for(let f=start;f<end;f++)if(!skip[f]){
   if(splits.has(f)){splits.get(f).forEach(add);continue}
   add(ids[f*3]);add(ids[f*3+1+flip[f]]);add(ids[f*3+2-flip[f]])
  }
 }
 copy(0,innerStart);outerCaps.forEach(add)
 const offset=pos
 copy(innerStart,skip.length);innerCaps.forEach(add)
 const end=pos
 temp.forEach(add)
 return {raw:data.subarray(0,end),innerFaces:(end-offset)/9,caps:data.subarray(end),repair:{removed,fins,flips,welds,tolerance,patches,openings,splits:splits.size}}
}

export async function* repairs(raw,innerFaces=0,temporary=false,limit=1,weldLimit=.02){
 await MeshoptSimplifier.ready
 const ids=MeshoptSimplifier.generatePositionRemap(raw,3)
 yield* candidatesFor(raw,ids,innerFaces,temporary,limit,weldLimit,false)
 yield* candidatesFor(raw,ids,innerFaces,temporary,limit,weldLimit,true)
}
function* candidatesFor(raw,ids,innerFaces,temporary,limit,weldLimit,preserve){
 const base=topology(raw,ids,preserve)
 // First keep every vertex that can stay in place. Stitch narrow cracks
 // before treating the remaining contours as missing surface patches.
 const candidates=[base]
 if(base.boundary.length&&base.boundary.length<60000){
  let last=0
  for(const tolerance of [...new Set([.0005,.005,.02,weldLimit])]){
   if(tolerance>weldLimit||!tolerance)continue
   const weld=stitch(raw,ids,base.boundary,tolerance)
   if(!weld||weld.welds<=last)continue
   last=weld.welds
   const t=topology(raw,weld.ids,preserve)
   if(t.conflicts<=base.conflicts&&t.boundary.length<base.boundary.length)
    candidates.push({...t,welds:last,tolerance})
  }
 }
 candidates.sort((a,b)=>a.conflicts-b.conflicts||a.boundary.length-b.boundary.length)
 for(const t of candidates){
  const result=finish(raw,t,innerFaces,temporary,limit)
  if(result)yield result
 }
}
