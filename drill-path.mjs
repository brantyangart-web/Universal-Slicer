import {Ray,Vector3,DoubleSide,Matrix4,Quaternion} from 'three'

// Sample the full bore in the same frame for hover, placed guides and the
// boolean. Positive distances start at the pick, not at the air-side lead.
export function drillPath(g,hole,inside){
 const {point,normal,diameter,depth}=hole
 if(!(Number.isFinite(diameter)&&diameter>=.2&&diameter<=100&&Number.isFinite(depth)&&depth>=0&&depth<=1000))throw Error('Value outside the supported range.')
 const axis=new Vector3().fromArray(normal).normalize().negate(),center=new Vector3().fromArray(point)
 if(!Number.isFinite(center.length())||!(axis.length()>.99))throw Error('Pick a valid model face.')
 const rotation=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),axis)
 const u=hole.tangent?new Vector3().fromArray(hole.tangent):new Vector3(1,0,0).applyQuaternion(rotation)
 const v=axis.clone().cross(u).normalize()
 if(!(v.length()>.99))throw Error('Invalid drill direction.')
 u.crossVectors(v,axis)
 const lead=Math.max(.4,diameter*.6),start=center.clone().addScaledVector(axis,-lead)
 const transform=new Matrix4().makeBasis(u,v,axis).setPosition(start)
 const ray=new Ray(new Vector3(),axis)
 function sample(r,a){
  ray.origin.copy(start).addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a))
  const hits=g.boundsTree.raycast(ray,DoubleSide).sort((a,b)=>a.distance-b.distance)
  // Ignore duplicate edge hits, and never extend automatically beyond
  // the first wall into another part of the same miniature.
  const exit=hits.find(h=>h.distance>lead+.0001&&h.face.normal.dot(axis)>.0001)
  if(!exit)return null
  const next=hits.find(h=>h.distance>exit.distance+.0001&&h.face.normal.dot(axis)<-.0001)
  return {end:exit.distance-lead,far:next?next.distance-lead:Infinity,inner:inside?inside(exit.faceIndex):false}
 }
 const mid=sample(0,0)
 if(!depth&&!mid)throw Error('No exit found. Choose another face or set a drilling depth.')
 const probes=[mid]
 for(const [k,n] of [[.5,12],[.999,48]])for(let i=0;i<n;i++)probes.push(sample(diameter*.5*k,2*Math.PI*i/n))
 const wall=probes.filter(Boolean)
 const far=Math.min(...wall.map(p=>p.far))
 const required=Math.max(0,...wall.filter(p=>!inside||p.inner).map(p=>p.end))
 const thickness=mid?.end
 const goal=Math.max(required,thickness||0)
 const margin=Math.min(.35,Math.max(.03,(far-goal)*.4))
 // If there is no shared depth, back off the far surface and flag the
 // partial opening. Manual depth always means the exact requested reach.
 const reach=depth||Math.max(.001,Math.min(goal+margin,far-.01))
 const through=p=>p&&reach>p.end+.00001&&reach<p.far
 const intoGap=!!through(mid)&&(inside?mid.inner:Number.isFinite(mid.far))
 const clear=probes.filter(p=>through(p)&&(!inside||p.inner)).length
 const status=reach>=far?'far':!through(mid)?'blind':
  !intoGap?(inside?'outside':Number.isFinite(mid.far)?'unknown':'through'):
  clear<probes.length?'partial':inside?'open':'unknown'
 return {transform:transform.toArray(),length:lead+reach,reach,thickness,intoGap,status,clear,samples:probes.length,
  diameter,depth,lead,centerFar:Number.isFinite(mid?.far)?mid.far:null,far:Number.isFinite(far)?far:null,required,tangent:u.toArray()}
}
