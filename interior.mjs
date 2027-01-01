import {Vector3,Ray,DoubleSide} from 'three'
import {obstruction} from './solids.mjs'

// An imported hollow STL or an older project can have no saved face groups.
// Verify closed, inward-wound components once per geometry. Pair exact reverse
// edges, so a reversed patch on an open surface isn't mistaken for a cavity.
const recovered=new WeakMap()
export function closedVoids(g,start,end){
 let cache=recovered.get(g)
 if(!cache)recovered.set(g,cache=new Map())
 if(cache.has(start))return cache.get(start)
 const a=g.attributes.position.array,n=end-start
 if(!(a instanceof Float32Array))return ()=>false
 const bits=new Uint32Array(a.buffer,a.byteOffset,a.length)
 const parent=new Int32Array(n).fill(-1),buckets=new Int32Array(2*n+1).fill(-1),next=new Int32Array(3*n)
 const hash=i=>Math.imul(a[i]?bits[i]:0,73856093)^Math.imul(a[i+1]?bits[i+1]:0,19349663)^Math.imul(a[i+2]?bits[i+2]:0,83492791)
 const same=(i,j)=>a[i]===a[j]&&a[i+1]===a[j+1]&&a[i+2]===a[j+2]
 const coord=i=>start*9+i*3,following=i=>coord(i%3===2?i-2:i+1)
 function root(i){
  while(parent[i]>=0){
   if(parent[parent[i]]>=0)parent[i]=parent[parent[i]]
   i=parent[i]
  }
  return i
 }
 for(let edge=0;edge<3*n;edge++){
  const x=coord(edge),y=following(edge)
  const slot=((hash(x)^Math.imul(hash(y),31))>>>0)%buckets.length
  next[edge]=buckets[slot];buckets[slot]=edge
 }
 for(let edge=0;edge<3*n;edge++){
  const x=coord(edge),y=following(edge)
  const slot=((hash(y)^Math.imul(hash(x),31))>>>0)%buckets.length
  let match=-1
  for(let k=buckets[slot];k>=0;k=next[k])if(same(x,following(k))&&same(y,coord(k))){
   if(match>=0){match=-1;break}
   match=k
  }
  if(match<0){parent[root((edge/3)|0)]=-2;continue}
  const p=root((edge/3)|0),q=root((match/3)|0)
  if(p!==q){parent[q]=Math.min(parent[p],parent[q]);parent[p]=q}
 }
 const volumes=new Float64Array(n),mask=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const p=start*9+i*9
  volumes[root(i)]+=a[p]*(a[p+4]*a[p+8]-a[p+5]*a[p+7])+a[p+1]*(a[p+5]*a[p+6]-a[p+3]*a[p+8])+a[p+2]*(a[p+3]*a[p+7]-a[p+4]*a[p+6])
 }
 let positive=false
 for(let i=0;i<n;i++){
  const r=root(i)
  if(parent[r]!==-1)continue
  if(volumes[r]>1e-7)positive=true
  if(volumes[r]<-1e-7)mask[i]=1
 }
 const test=positive?i=>!!mask[i-start]:()=>false
 cache.set(start,test)
 return test
}

// Cheap rejection before indexing an unlabelled mesh. An enclosed void has
// walls on all sides. Ordinary exterior bridges usually have an open side.
function enclosed(g,h){
 const a=g.attributes.position,k=h.faceIndex*3
 const v=i=>new Vector3().fromBufferAttribute(a,k+i)
 const normal=v(1).sub(v(0)).cross(v(2).sub(v(0))).normalize()
 const ray=new Ray(h.point.clone().addScaledVector(normal,.001),normal)
 for(const d of [normal,[1,.013,.021],[-1,.013,.021],[.021,1,.013],[.021,-1,.013],[.013,.021,1],[.013,.021,-1]]){
  if(d!==normal)ray.direction.fromArray(d).normalize()
  if(!g.boundsTree.raycastFirst(ray,DoubleSide))return false
 }
 return true
}

// Require both anchors (including their linked hosts) inside this part.
// Never exempt plate roots, another model, a bore wall, or the outer skin.
export function innerWalls(j,g,p,links){
 const owner=p.owner??j.active??0,part=j.parts?.[owner]
 if((part?.config?.mode||j.mode)!=='Resin'||(!p.bridge&&!p.parent))return
 const count=g.attributes.position.count/3
 const start=part&&part.length!==count*9?part.offset/9:0,end=part?start+part.length/9:count
 if(!(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start&&end<=count))return
 const inner=part?.shellInfo?.innerFaces
 let match=Number.isSafeInteger(inner)&&inner>0&&inner<end-start?i=>i>=end-inner&&i<end:null
 const visited=new Set()
 function anchor(pt){
  const hit=g.boundsTree.closestPointToPoint(new Vector3(...pt),{},0,.055)
  if(!hit||hit.distance>.055||hit.faceIndex<start||hit.faceIndex>=end)return false
  if(!match){
   if(!enclosed(g,hit))return false
   match=closedVoids(g,start,end)
  }
  return match(hit.faceIndex)
 }
 function internal(q){
  if(!q||visited.has(q)||visited.size>64||(q.owner??owner)!==owner)return false
  visited.add(q)
  const ok=(q.tipLink?internal(links.byId.get(q.tipLink.id)):anchor(q.tip))&&
   (q.parent?internal(links.byId.get(q.parent)):q.bridge&&(q.rootLink?internal(links.byId.get(q.rootLink.id)):anchor(q.root)))
  visited.delete(q)
  return ok
 }
 return internal(p)?match:undefined
}
export function supportObstruction(j,g,p,links,shapes,collisionsOnly=false){
 const issue=obstruction(g,shapes,collisionsOnly)
 if(!issue||!/(intersects|inside) model$/.test(issue))return issue
 const inner=innerWalls(j,g,p,links)
 return inner?obstruction(g,shapes,collisionsOnly,inner):issue
}
