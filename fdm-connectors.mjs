import {padDepth} from './fdm-gap.mjs'
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js'
import {Matrix4,Vector3,Ray,DoubleSide} from 'three'
import {clearRows} from './fdm-clearance.mjs'
import {inside,strut} from './solids.mjs'

// Model bridges and short sticks keep independent, editable endpoints.
// Keep horizontal contact rows for pads, clearance and straight sticks.
// A lower pad sits on its host. Only the upper model pad gets the air gap.
export function connector(p,d,config){
 const s=p.fdmPreset?{...config.settings.FDM,...p.fdmPreset}:config.settings.FDM,tip=d.tip
 const a=p.root.slice(),b=p.tip.slice()
 if(!p.tipLink)b[2]-=Math.max(0,s.gap)*s.layer
 const h=b[2]-a[2],w=Math.max(d.trunk,tip)
 if(h<=.001)return []
 const line=tip<s.nozzle||config.treeOptions?.line===false?0:(p.compact?(p.wideRib?.85:.4):p.rib?1.35:1.25)*s.nozzle
 const ext=Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])?[0,line]:[line,0]
 if(p.rib&&p.reverse)ext.reverse()
 const mid=a.map((x,i)=>(x+b[i])/2)
 const sections=p.stick?[a,mid,b]:[a,p.low,p.high,b]
 const parts=[]
 for(let i=1;i<sections.length;i++){
  const from=sections[i-1],to=sections[i]
  if(to[2]<=from[2])return []
  const lower=i===1&&!p.rootLink,upper=i===sections.length-1&&!p.tipLink
  const kind=p.stick?'Stick':lower?'Lower taper':upper?'Upper taper':'Shaft'
  const shape=strut(kind,new Vector3(...from),new Vector3(...to),(lower?tip:w)/2,(upper?tip:w)/2)
  if(!shape)return []
  parts.push(shape)
 }
 const rows=[]
 function pad(q,r,linked,upper){
  if(linked){rows.push([...q,w]);return}
  const t=Math.min(.36,Math.max(2*s.layer,.24)/Math.abs(r[2]-q[2]))
  const shoulder=q.map((x,i)=>i===2?x+t*(r[i]-x):x)
  const pair=[[...q,tip,...ext],[...shoulder,tip,...ext]]
  rows.push(...(upper?pair.reverse():pair))
 }
 if(p.stick&&!p.rib){
  // The shoulders stay a fixed distance from their respective contacts.
  // A horizontal cut through a tilted cylinder is an ellipse. Stretch only
  // along the projected axis, keeping the breakaway pads horizontal.
  const dx=b[0]-a[0],dy=b[1]-a[1],run=Math.hypot(dx,dy),length=Math.hypot(run,h)
  const extra=Math.min(length/h-1,run/w)
  const stretch=run?[dx/run,dy/run,extra]:null
  function end(q,other,linked,upper){
   const pad=linked?0:Math.min(.18,Math.max(2*s.layer,.24)/h)
   const neck=linked?0:Math.min(.24,pad+Math.max(.35,w)/length)
   const at=t=>q.map((x,i)=>x+t*(other[i]-x))
   const shoulder=[...at(neck),w]
   if(stretch)shoulder.stretch=stretch
   const rings=linked?[shoulder]:[[...q,tip,...ext],[...at(pad),tip,...ext],shoulder]
   rows.push(...(upper?rings.reverse():rings))
   if(!linked&&tip<w)parts[upper?1:0].shoulder=upper?1-2*neck:2*neck
  }
  end(a,b,p.rootLink,false)
  end(b,a,p.tipLink,true)
 }else if(p.rib){
  rows.push([...a,tip,...ext],[...mid,w,...ext],[...b,tip,...ext])
 }else{
 pad(a,sections[1],p.rootLink,false)
 for(const c of sections.slice(1,-1))rows.push([...c,w])
 pad(b,sections.at(-2),p.tipLink,true)
 }
 // Extend only the upper model pad. The lower host and both joints
 // keep their zero-gap positions, even for diagonal sticks.
 if(!p.tipLink&&s.gap<0){
  const end=rows.at(-1).slice()
  end[2]+=padDepth(s)
  rows.push(end)
 }
 if(!p.stick&&!p.rib){
  parts.push({kind:'Elbow',a:parts[1].a,radius:w/2},{kind:'Elbow',a:parts[1].b,radius:w/2})
  parts[0].padRows=[p.rootLink?null:rows.slice(0,2),p.tipLink?null:rows.slice(s.gap<0?-3:-2)]
 }
 parts[0].rows=rows
 return parts
}

// Permit a short embedded rim on a sloping surface. Interpolate the
// actual extrusion footprint at the boundary and check every section
// through the center. This never changes the selected upper gap.
function exposed(rows,s,p){
 const lo=rows[0],hi=rows.at(-1)
 const allowance=Math.min(.65*s.nozzle,3*s.layer,(hi[2]-lo[2])*.38)
 const z0=lo[2]+(p.rootLink?0:allowance),z1=hi[2]-(p.tipLink||s.gap>0?0:allowance)
 function cut(z){
  const i=rows.findIndex(r=>r[2]>=z)
  if(!i)return lo
  const a=rows[i-1],b=rows[i],t=(z-a[2])/(b[2]-a[2])
  return [0,1,2,3,4,5].map(k=>(a[k]||0)*(1-t)+(b[k]||0)*t)
 }
 const core=[cut(z0),...rows.filter(v=>v[2]>z0&&v[2]<z1),cut(z1)]
 if(!p.relief)return core
 // The last two to three layers can graze the flanks of a slope.
 // Taper the clearance envelope there, retaining the full central body.
 function trim(row){
  const d=Math.min(row[2]-lo[2]+(p.rootLink?allowance:0),hi[2]-row[2]+(s.gap>0||p.tipLink?2*allowance:0))
  const factor=Math.min(1,.45+.55*Math.max(0,d-allowance)/allowance)
  return row.map((x,i)=>i<3?x:x*factor)
 }
 for(const z of [z0+allowance,z1-allowance])if(z>z0&&z<z1)core.push(cut(z))
 return core.sort((a,b)=>a[2]-b[2]).map(trim)
}
// Fast rejection for search only. Every orientation of a line pad contains
// this round cross section. Test the smallest admissible radius once and
// still run the full normal audit before committing any printable post.
export function possibleRib(g,root,tip,linked,s,relief,slope){
 const a=root.slice(),b=tip.slice()
 b[2]-=Math.max(0,s.gap)*s.layer
 const h=b[2]-a[2],w=s.nozzle
 if(h<=.001||Math.hypot(b[0]-a[0],b[1]-a[1])>slope*h+.0001)return false
 if(linked||s.gap>0){
  const dir=new Vector3(...b).sub(new Vector3(...a)),length=dir.length()
  dir.normalize()
  if(g.boundsTree.raycastFirst(new Ray(new Vector3(...a).addScaledVector(dir,.001),dir),DoubleSide,0,length-.002))return false
 }
 const mid=a.map((v,k)=>(v+b[k])*.5)
 const rows=[[...a,w],[...mid,w],[...b,w]]
 return clearRows(g,relief?exposed(rows,s,{rootLink:linked,relief:true}):rows)
}
export function connectorIssue(g,p,shapes,config){
 const rows=shapes[0]?.rows
 if(!rows)return 'Too little height for the FDM gap'
 const type=p.stick?'Stick':'Shaft'
 const body=!p.tipLink&&(p.fdmPreset?.gap??config.settings.FDM.gap)<0?rows.slice(0,-1):rows
 if(p.rib){
  // Check the entire centerline including both contact zones.
  const a=body[0],b=body.at(-1),dir=new Vector3(...b.slice(0,3)).sub(new Vector3(...a.slice(0,3)))
  const length=dir.length()
  dir.normalize()
  const start=new Vector3(...a.slice(0,3)).addScaledVector(dir,.001)
  if(g.boundsTree.raycastFirst(new Ray(start,dir),DoubleSide,0,length-.002))return type+' intersects model'
 }
 if(!clearRows(g,p.rib?exposed(body,config.settings.FDM,p):body))return type+' intersects model'
 if(shapes[0].padRows){
  const identity=new Matrix4()
  for(const segment of bridgeBody(shapes)){
   if(g.boundsTree.intersectsGeometry(segment,identity))return type+' intersects model'
  }
 }
 if(inside(g,shapes[0].b))return type+' inside model'
 const slope=Math.tan((config.treeOptions?.tilt??35)*Math.PI/180)
 if(shapes.some(v=>v.axis&&Math.hypot(v.axis.x,v.axis.y)>v.axis.z*slope+.00001))return 'Exceeds maximum branch tilt'
}

// The convex hull of equal balls is a round-ended cylinder in any direction.
// Bound the balls at the pad shoulders so even a very short bridge respects
// the layer gap. Each span is closed and overlaps its neighbor at the joint.
const circle=Array.from({length:20},(_,i)=>{
 const t=(i+.5)*Math.PI/10
 return [Math.cos(t),Math.sin(t)]
})
export function bridgeBody(parts){
 const shaft=parts[1],r=shaft.r0
 const [bottom,top]=parts[0].padRows
 const min=bottom?bottom[1][2]:-Infinity,max=top?top[0][2]:Infinity
 function ball(c){
  const points=[]
  for(let i=0;i<=12;i++){
   const z=Math.max(min,Math.min(max,c.z+r*Math.cos(i*Math.PI/12)))
   const radius=Math.sqrt(Math.max(0,r*r-(z-c.z)**2))
   for(const [x,y] of circle)points.push(new Vector3(c.x+x*radius,c.y+y*radius,z))
  }
  return points
 }
 const low=ball(shaft.a),high=ball(shaft.b)
 function arm(c,joint,pad,end){
  if(!pad)return new ConvexGeometry([...joint,...ball(end)])
  const [a,b]=pad===bottom?pad:[pad[1],pad[0]]
  // Overlap the horizontal pad by half its depth.
  const center=new Vector3(...a).lerp(new Vector3(...b),.5)
  const points=circle.map(([x,y])=>new Vector3(
   center.x+(x*a[3]+Math.sign(x)*a[4])/2,
   center.y+(y*a[3]+Math.sign(y)*a[5])/2,center.z))
  const length=center.distanceTo(c),neck=Math.max(1.4,2*r)
  if(length>neck)points.push(...ball(center.clone().lerp(c,neck/length)))
  return new ConvexGeometry([...joint,...points])
 }
 return [arm(shaft.a,low,bottom,parts[0].a),new ConvexGeometry([...low,...high]),arm(shaft.b,high,top,parts[2].b)]
}
