import {Box3,BufferAttribute,BufferGeometry,Sphere} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {source} from './plate.mjs'

// World buffers stay exact for analysis and export. Build an index only on
// the first spatial query and refit it on demand, even across model switches.
function geometry(positions){
 const g=new BufferGeometry(),attr=new BufferAttribute(positions,3)
 g.setAttribute('position',attr)
 g.boundingBox=new Box3()
 g.boundingSphere=new Sphere()
 let tree,revision
 Object.defineProperty(g,'boundsTree',{get(){
  if(!tree)tree=new MeshBVH(g,{indirect:true,maxLeafTris:12})
  else if(revision!==attr.version)tree.refit()
  revision=attr.version
  return tree
 }})
 return g
}
function update(g){
 g.boundingBox.getBoundingSphere(g.boundingSphere)
 g.attributes.position.needsUpdate=true
 g.userData.normalsDirty=true
}
// Fuse transform and bounds, keeping the same float rounding as BufferAttribute.
function transformRange(src,out,m,box){
 let l=Infinity,b=l,d=l,r=-l,t=r,h=r
 for(let i=0;i<src.length;i+=3){
  const x=src[i],y=src[i+1],z=src[i+2]
  const w=1/(m[3]*x+m[7]*y+m[11]*z+m[15])
  out[i]=(m[0]*x+m[4]*y+m[8]*z+m[12])*w
  out[i+1]=(m[1]*x+m[5]*y+m[9]*z+m[13])*w
  out[i+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])*w
  l=Math.min(l,out[i]);r=Math.max(r,out[i])
  b=Math.min(b,out[i+1]);t=Math.max(t,out[i+1])
  d=Math.min(d,out[i+2]);h=Math.max(h,out[i+2])
 }
 box.min.set(l,b,d);box.max.set(r,t,h)
}
export function placementIndex(){
 let original,layout,raw,plateGeometry
 return j=>{
  if(original!==j.raw||layout.length!==j.parts.length||
     j.parts.some((p,i)=>layout[i].length!==p.length||layout[i].offset!==p.offset)){
   original=j.raw
   raw=new Float32Array(original.length)
   plateGeometry=geometry(raw)
   layout=j.parts.map((p,i)=>{
    const partRaw=source({raw},p),g=j.parts.length===1?plateGeometry:geometry(partRaw)
    g.userData.part=i
    return {offset:p.offset,length:p.length,g,partRaw}
   })
   plateGeometry.userData.boxes=layout.map(a=>a.g.boundingBox)
  }
  let changed=false
  for(const [id,p] of j.parts.entries()){
   const rec=layout[id]
   if(rec.pose&&p.pose.every((v,i)=>v===rec.pose[i]))continue
   transformRange(source(j,p),rec.partRaw,p.pose,rec.g.boundingBox)
   update(rec.g)
   rec.pose=p.pose.slice();changed=true
  }
  if(changed&&layout.length>1){
   plateGeometry.boundingBox.makeEmpty()
   for(const rec of layout)plateGeometry.boundingBox.union(rec.g.boundingBox)
   update(plateGeometry)
  }
  const {g,partRaw}=layout[j.active]
  return {raw,plateGeometry,g,partRaw}
 }
}
