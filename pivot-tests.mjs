import assert from 'node:assert/strict'
import {Matrix4,Vector3,BoxGeometry} from 'three'
import {newJob,triangles,project,openProject,world} from './geometry.mjs'
import {initPlate,addModels,source} from './plate.mjs'
import {scaleParts} from './scale.mjs'
import {alignedPose,profiles,localFrame,pivotFrame,threePoints} from './pivot.mjs'

const v=(...a)=>new Vector3(...a),m=a=>new Matrix4().fromArray(a)
const close=(a,b)=>assert(a.distanceTo(b)<1e-6)
const raw=triangles(new BoxGeometry(12,6,8))
const j=initPlate(newJob('a',raw,4))
addModels(j,[{name:'b',raw}])
const p=j.parts[j.active]
p.pose=j.pose=new Matrix4().makeRotationY(.73).setPosition(28,5,15).toArray()
const a=v(29,5,16),frame=threePoints(a,v(30,6,15),v(31,4,19))
assert.throws(()=>threePoints(a,a,a))
assert.throws(()=>threePoints(v(),v(1,0,0),v(3,0,0)))
assert(Math.abs(frame.determinant()-1)<1e-10)
p.pivotName='Face'
p.pivotProfiles=[{name:'Face',frame:localFrame(p.pose,frame)}]
const loaded=initPlate(openProject(project(j)))
assert.equal(profiles(loaded.parts[1]).length,1)
close(v().setFromMatrixPosition(pivotFrame(loaded.parts[1])),a)
const next=alignedPose(j,[0,1],frame)
const delta=m(next).multiply(m(p.pose).invert())
close(v(0,0,1).transformDirection(delta.clone().multiply(frame)),v(0,0,-1))
const low=d=>Math.min(...j.parts.map(q=>Math.min(...world(source(j,q),d.clone().multiply(m(q.pose)).toArray()).filter((_,i)=>i%3===2))))
assert(Math.abs(low(delta)-low(new Matrix4()))<1e-5)
const before=v().setFromMatrixPosition(m(p.pivotProfiles[0].frame))
scaleParts(j,[1],2)
close(v().setFromMatrixPosition(m(p.pivotProfiles[0].frame)),before.multiplyScalar(2))
console.log('Pivot frames, project persistence, assembly clearance and scaling passed')
