// Original calibration miniature, built entirely in source coordinates (mm).
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {clean,triangles,join,newJob,makePost,raftFit,ray,index,world,arr} from './geometry.mjs'
export function rover(revised=false){
  const parts=[]
  function piece(g,x,y,z,rot=[0,0,0]){
    g.rotateX(rot[0]);g.rotateY(rot[1]);g.rotateZ(rot[2]);g.translate(x,y,z)
    parts.push(triangles(g))
  }
  function box(x,y,z,w,d,h,r=.5,rot){
    piece(new RoundedBoxGeometry(w,d,h,2,r),x,y,z,rot)
  }
  function ball(x,y,z,w,d,h){piece(new T.SphereGeometry(1,44,28).scale(w,d,h),x,y,z)}
  function tube(x,y,z,r,h,rot=[0,0,0],top=r){
    piece(new T.CylinderGeometry(top,r,h,36).rotateX(Math.PI/2),x,y,z,rot)
  }
  function ring(x,y,z,r,w,rot=[0,0,0]){
    piece(new T.TorusGeometry(r,w,10,48),x,y,z,rot)
  }
  const front=[Math.PI/2,0,0],side=[0,Math.PI/2,0]
  // Helmet, pressure seals and two recessed optics.
  box(0,.2,30,19.5,15,15.5,5.8)
  box(0,-4.15,30.3,18.6,8.8,11.9,4.2)
  box(0,-5.4,30.3,17.4,7.4,10.7,3.7)
  box(0,-6.9,30.3,16.3,5.2,9.2,2.55)
  for(const k of [-1,1]){
    tube(k*4.1,-9.38,30.7,2.55,.48,front)
    ring(k*4.1,-9.75,30.7,2.28,.36,front)
    tube(k*4.1,-9.87,30.7,1.47,.45,front)
    ball(k*4.1,-10.05,30.7,1.16,.5,1.16)
    tube(k*9.38,0,30,4.7,2.1,side)
    tube(k*10.52,0,30,3.85,.72,side)
    ring(k*11,0,30,2.8,.35,side)
    tube(k*11,0,30,1.72,.7,side)
    for(let i=-1;i<2;i++)box(k*6.3,i*1.44,36.95,.9,.65,1,.24)
  }
  box(0,-8.4,26.2,6,2.5,2.6,.8)
  for(let i=-2;i<=2;i++)box(i,-9.76,26.2,.48,.42,1.3,.18)
  tube(-7,2,36,1.15,3)
  tube(-7,2,39,.45,5)
  ball(-7,2,41.6,1,1,1)
  if(revised){box(1,0,38,6,4,1.7,.7);tube(6,2,38,.6,6)}
  // Pack, collar, chest faceplate and fasteners.
  box(0,5,17,14,7,14,2)
  box(0,0,17,14.5,11.5,13.2,3)
  for(let i=0;i<3;i++)tube(0,0,22+i*.84,6.4,.68)
  box(0,-5.4,17.6,10,2.3,7.8,1)
  box(0,-6.3,18,8,1.5,4.9,.7)
  for(let i=-1;i<=1;i++)box(-1.6,-7.08,18+i*1.05,3.3,.43,.48,.15)
  tube(2,-7.1,18,1.37,.48,front)
  tube(2,-7.47,18,.87,.44,front)
  box(0,-.2,12.2,15.5,11,3.2,.75)
  for(let k of [-1,1]){
    for(let l of [-1,1])tube(4*k,-6.54,17.6+l*3,.32,.32,front)
    box(k*5.35,-5.46,12.3,3.8,2.5,3.9,.58)
    ball(k*8.5,0,19,3.3,3.3,3.3)
    box(k*10,.15,18.6,6,9,6.9,2,[0,-k*.2,0])
    tube(k*12.7,0,19.2,2.17,1.25,side)
    for(let i=0;i<4;i++)tube(k*(10.6+i*.18),0,15.35-i*.88,2.98,.66,[0,-k*.2,0])
    box(k*11.6,-.4,11.7,6.1,7.4,5.1,1.6)
    box(k*11.6,-4,11.7,4.1,1.1,3,.55)
    box(k*11.6,-1,8.8,5.5,6,4.4,1.65)
    for(let h=-1;h<=1;h++)box(k*11.6+1.55*h,-3.55,8.8,1.38,1.64,3, .57)
    box(k*9.5,-2.7,9,2.4,3.2,3,1)
    const x=k*4.45
    tube(x,0,8.8,3.35,5.6)
    for(let n=0;n<3;n++)tube(x,0,9+n,3.7,.6)
    box(x,-2.9,6.85,5,3.4,4.65,1.13)
    box(x,-.8,4.1,7.5,9.1,5.7,1.7)
    box(x,-2.7,2.9,7.8,11,4.5,1.5)
    box(x,-2.5,revised&&k===1?1.2:.85,8.2,11.9,1.7,.5)
    for(let n=-1;n<=1;n++)box(x+n*1.7,-8,2.15,.72,.52,1.5,.22)
  }
  return clean(join(parts))
}
export function example(){
  const j=newJob('Scout • 42 mm',rover(),7)
  const sites=[]
  for(const k of [-1,1]){
    for(const x of [2,6.9])for(const y of [-7,-2.5,2.2])sites.push([k*x,y,7])
    for(const y of [-2.3,1.1])sites.push([11.65*k,y,13.6])
    sites.push([k*5.5,6,19.5])
    sites.push([k*4.1,-9.55,32.7])
  }
  const g=index(world(j.raw,j.pose))
  for(const pt of sites){
    const hit=ray(g,[pt[0],pt[1],0],[0,0,1])
    if(hit){
      const p=makePost(j,arr(hit.point),null,false)
      // Stand the eye supports off the visor with angled elbow joints.
      if(pt[1]===-9.55)for(const k of ['root','low','high'])p[k][1]-=.5
      j.posts.push(p)
    }
  }
  g.dispose()
  j.raft=raftFit(j)
  return j
}
