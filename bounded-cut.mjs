import {Vector3} from 'three'
import {join} from './geometry.mjs'
import {openCut} from './plane-cut.mjs'

const partial=()=>{throw Error('Plane edge crosses the model. Resize or move the plane around a complete section.')}
const blocked=()=>{throw Error('This cut does not separate the model. Include the other connections or move the plane.')}

// Surface connectivity, not a box subtraction. Only edges piercing the
// rectangle are severed. Follow the other edges around bends and behind
// the plane to assign whole uncut regions to the appropriate piece.
export function boundedCut(raw,o,M){
 const {normal,center,u,v,width,height}=o
 const n=new Vector3(...normal),x=new Vector3(...u),y=new Vector3(...v),c=new Vector3(...center)
 if(![...u,...v,...center,width,height].every(Number.isFinite)||!(width>0&&height>0)||
    Math.abs(x.length()-1)>1e-6||Math.abs(y.length()-1)>1e-6||Math.abs(x.clone().cross(y).dot(n)-1)>1e-6||
    Math.abs(n.dot(c)-o.offset)>1e-5)throw Error('Invalid cutting plane.')
 const count=raw.length/3,d=new Float64Array(count),p=new Vector3()
 let full=true,nearest=Infinity
 for(let i=0;i<count;i++){
  p.fromArray(raw,i*3)
  d[i]=p.dot(n)-o.offset
  nearest=Math.min(nearest,Math.abs(d[i]))
  p.sub(c)
  if(Math.abs(p.dot(x))>width/2||Math.abs(p.dot(y))>height/2)full=false
 }
 if(full)return null
 // A plane through an existing row of vertices needs a consistent side
 // for each shared edge. Bias the cut by less than a micron if needed.
 let offset=o.offset
 if(nearest<1e-7){
  offset+=.000073
  for(let i=0;i<count;i++)d[i]=p.fromArray(raw,i*3).dot(n)-offset
 }
 const ids=new Uint32Array(count),parent=new Uint32Array(count),keys=new Map()
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 const hit=[],rest=[]
 for(let i=0;i<count;i+=3){
  const segment=[]
  for(let k=0;k<3;k++){
   const a=i+k,b=i+(k+1)%3
   const key=raw[3*a]+','+raw[3*a+1]+','+raw[3*a+2]
   if(!keys.has(key)){keys.set(key,a);parent[a]=a}
   ids[a]=keys.get(key)
   if((d[a]<0)===(d[b]<0))continue
   p.fromArray(raw,3*a).lerp(new Vector3().fromArray(raw,3*b),d[a]/(d[a]-d[b])).sub(c)
   segment.push([2*p.dot(x)/width,2*p.dot(y)/height])
  }
  let cut=false
  if(segment.length){
   const [a,b]=segment
   let enter=0,exit=1
   for(let k=0;k<2;k++){
    const step=b[k]-a[k]
    if(!step){if(Math.abs(a[k])>1)exit=-1;continue}
    const t=(-1-a[k])/step,s=(1-a[k])/step
    enter=Math.max(enter,Math.min(t,s));exit=Math.min(exit,Math.max(t,s))
   }
   if(enter<=exit){
    if(enter>1e-8||exit<1-1e-8)partial()
    cut=true
   }
  }
  for(let k=0;k<3;k++){
   const a=i+k,b=i+(k+1)%3
   if(!cut||(d[a]<0)===(d[b]<0))parent[root(ids[a])]=root(ids[b])
  }
  ;(cut?hit:rest).push(i)
 }
 if(!hit.length)throw Error('The rectangle misses the section. Move it onto the model.')
 const side=new Int8Array(count)
 for(const i of hit)for(let k=i;k<i+3;k++){
  const r=root(ids[k]),s=d[k]<0?-1:1
  if(side[r]&&side[r]!==s)blocked()
  side[r]=s
 }
 const copy=indices=>{
  const data=new Float32Array(indices.length*9)
  indices.forEach((i,j)=>data.set(raw.subarray(i*3,i*3+9),9*j))
  return data
 }
 const innerStart=count-3*(o.innerFaces||0)
 const pieces=openCut(copy(hit),{normal,offset,innerFaces:hit.filter(k=>k>=innerStart).length},M)
 const groups=[[],[]]
 for(const i of rest)groups[side[root(ids[i])]>0?1:0].push(i)
 pieces.forEach((piece,i)=>{
  const [a,b]=piece.innerRange||[0,0]
  const inside=groups[i].filter(k=>k>=innerStart)
  const outside=inside.length?groups[i].filter(k=>k<innerStart):groups[i]
  piece.raw=join([copy(outside),piece.raw.subarray(0,a),piece.raw.subarray(b),copy(inside),piece.raw.subarray(a,b)])
  delete piece.innerRange
  if(o.wall||o.innerFaces)piece.shellInfo={innerFaces:inside.length+(b-a)/9,...(o.wall?{wall:o.wall}:{})}
 })
 return pieces
}
