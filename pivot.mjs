import {Matrix4,Vector3} from 'three'
import {source} from './plate.mjs'

const matrix=a=>new Matrix4().fromArray(a)
export function profiles(part){
 if(!Array.isArray(part.pivotProfiles))return []
 return part.pivotProfiles.filter(p=>{
  const a=p?.frame
  if(typeof p?.name!=='string'||!p.name||!Array.isArray(a)||a.length!==16||!a.every(Number.isFinite)||a[3]||a[7]||a[11]||a[15]!==1)return false
  const m=matrix(a)
  return Math.abs(m.determinant()-1)<1e-7&&[0,1,2].every(i=>Math.abs(new Vector3().setFromMatrixColumn(m,i).lengthSq()-1)<1e-7)
 })
}
export function pivotFrame(part,center){
 const profile=profiles(part).find(p=>p.name===part.pivotName)
 if(profile)return matrix(part.pose).multiply(matrix(profile.frame))
 return (part.pivotLocal?matrix(part.pose):new Matrix4()).setPosition(center)
}
export function localFrame(pose,frame){
 const a=matrix(pose).invert().multiply(frame).toArray()
 a[3]=a[7]=a[11]=0;a[15]=1
 return a
}
export function planeFrame(origin,normal,along){
 const z=normal.clone().normalize(),x=along.clone().projectOnPlane(z)
 if(!z.lengthSq()||x.lengthSq()<1e-12)throw Error('Choose distinct points away from the same line.')
 x.normalize()
 return new Matrix4().makeBasis(x,new Vector3().crossVectors(z,x),z).setPosition(origin)
}
export function threePoints(a,b,c){
 const x=b.clone().sub(a),y=c.clone().sub(a)
 const z=new Vector3().crossVectors(x,y)
 if(z.length()<1e-6*x.length()*y.length())throw Error('Pick the third point farther from the X axis.')
 return planeFrame(a,z,x)
}
function minZ(raw,m){
 let lo=Infinity
 for(let i=0;i<raw.length;i+=3)lo=Math.min(lo,m[2]*raw[i]+m[6]*raw[i+1]+m[10]*raw[i+2]+m[14])
 return lo
}
// Match the chosen normal to plate down with the shortest rotation.
// Preserve the assembly's clearance, even if the picked face is recessed.
export function alignedPose(j,ids,frame){
 const z=new Vector3().setFromMatrixColumn(frame,2).normalize()
 const axis=new Vector3(-z.y,z.x,0)
 const turn=new Matrix4().makeRotationAxis(axis.lengthSq()<1e-20?new Vector3(1,0,0):axis.normalize(),Math.acos(Math.max(-1,Math.min(1,-z.z))))
 const at=new Vector3().setFromMatrixPosition(frame)
 turn.setPosition(at.clone().sub(at.applyMatrix4(turn)))
 let before=Infinity,after=Infinity
 for(const i of ids){
  const p=j.parts[i],raw=source(j,p)
  before=Math.min(before,minZ(raw,p.pose))
  after=Math.min(after,minZ(raw,turn.clone().multiply(matrix(p.pose)).toArray()))
 }
 turn.elements[14]+=before-after
 return turn.multiply(matrix(j.pose)).toArray()
}
