// Adapted from the local FDM Lab experiment.
import * as T from 'three'
import {validateContact,types} from './fdm-types.mjs'
import {checkGap} from './fdm-gap.mjs'
import {seatHeight} from './fdm-clearance.mjs'
import {triangles,join} from './geometry.mjs'
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
// Loft horizontal sections so branch slope never tilts a contact or base.
export function loft(rows,angle=0){
 const a=[],n=20
 let prev
 for(const row of rows){
  const [x,y,z,d,length=0,depth=0]=row
  const ring=Array.from({length:n},(_,i)=>{
   const t=(i+.5)*2*Math.PI/n
   const u=Math.cos(t)*d/2+Math.sign(Math.cos(t))*length/2,v=Math.sin(t)*d/2+Math.sign(Math.sin(t))*depth/2
   if(row.stretch){
    const [nx,ny,gain]=row.stretch,shift=gain*(u*nx+v*ny)
    return [x+u+shift*nx,y+v+shift*ny,z]
   }
   return [x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle),z]
  })
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   if(prev)a.push(...prev[i],...prev[j],...ring[j],...prev[i],...ring[j],...ring[i])
   else a.push(x,y,z,...ring[j],...ring[i])
   if(z===rows.at(-1)[2])a.push(x,y,z,...ring[i],...ring[j])
  }
  prev=ring
 }
 const raw=new Float32Array(a);raw.rows=rows;return raw
}
export function wall(a,b,w,h){
 const g=new T.BoxGeometry(dist(a,b),w,h)
 g.rotateZ(Math.atan2(b[1]-a[1],b[0]-a[0]))
 g.translate((a[0]+b[0])/2,(a[1]+b[1])/2,h/2)
 const raw=triangles(g);raw.rows=[[...a.slice(0,2),h,w*1.42],[...b.slice(0,2),h,w*1.42]];return raw
}

function sheetStem(rows,{height,w,tilt}){
 const [foot,base,end]=rows
 const slope=Math.tan(tilt*Math.PI/180)
 const rise=Math.max(.4,(base[3]-w)/2/slope)
 const top=Math.min(end[2]-.01,height)
 if(w>=base[3]||top-rise<=base[2]+.01)return rows
 const x=base[0],y=base[1]
 return [foot,[x,y,base[2],w],[x,y,top-rise,w],[x,y,top,base[3]],end]
}
// Store the fitted sections, never a second copy of every STL triangle.
const cache=new WeakMap(),tipsByForest=new WeakMap(),routes=new WeakMap()
export function selectionParts(forest){
 if(!forest)return []
 forestMesh(forest)
 return routes.get(forest)
}
// Each loft runs from its lower joint to the next fork or contact.
// Index by endpoint rather than relying on the order of branches.
function contactRoutes(parts,slices){
 const key=r=>r.slice(0,3).map(n=>Math.round(n*10000)).join(',')
 const parents=new Map(),items=[]
 let tip=0
 for(const [i,p] of parts.entries()){
  const end=p.kind==='tip'||p.kind==='stick'
  if(!end&&(!['branch','stem'].includes(p.kind)||['brace','fin'].includes(p.role)))continue
  const item={vertices:slices[i],ids:end?[-(++tip)]:[],contact:end,start:key(p.rows[0])}
  items.push(item)
  if(!end)parents.set(key(p.rows.at(-1)),item)
 }
 for(const item of items)if(item.contact){
  const id=item.ids[0]
  for(let parent=parents.get(item.start);parent;parent=parents.get(parent.start)){
   if(parent.ids.at(-1)===id)break
   parent.ids.push(id)
  }
 }
 return items.filter(item=>item.ids.length)
}
// Each editable tree contact has one tip or stick loft in routing order.
// A shared trunk never implicitly selects its other contacts.
export function tipSlices(forest){
 if(!forest)return []
 forestMesh(forest)
 return tipsByForest.get(forest)
}
export function forestMesh(forest){
 if(!forest)return new Float32Array()
 if(!cache.has(forest)){
  const all=forest.parts.map(({rows,kind,sheet})=>{
   if(kind==='stem'&&sheet)return loft(sheetStem(rows,sheet),forest.yaw||0)
   if(kind==='web')return wall(rows[0],rows[1],rows[0][3],rows[0][2])
   if(kind==='tie'||kind==='raft')return wall(rows[0],rows[1],rows[0][3]/1.42,rows[0][2])
   return loft(rows,forest.yaw||0)
  })
  const merged=join(all),tips=[],slices=[]
  let offset=0
  for(const [i,a] of all.entries()){
   const {kind}=forest.parts[i]
   const slice=merged.subarray(offset,offset+a.length)
   slices.push(slice)
   if(kind==='tip'||kind==='stick')tips.push(slice)
   offset+=a.length
  }
  routes.set(forest,contactRoutes(forest.parts,slices))
  tipsByForest.set(forest,tips.length===forest.tips?.length?tips:[])
  cache.set(forest,merged)
 }
 return cache.get(forest)
}
export function validateForest(f){
 if(!f)return
 for(const t of f.tips||[])if(t.override){
  if(!types.includes(t.override.name))throw Error('Invalid tree support type.')
  validateContact(t.override)
 }
 const arr=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&a.every(Number.isFinite)
 if(f.yaw!==undefined&&!Number.isFinite(f.yaw)||!Array.isArray(f.tips)||!f.tips.length||f.tips.length>1000||f.tips.some(t=>!arr(t.p,3,3)||!Number.isFinite(t.top)||t.seat!==undefined&&!Number.isFinite(t.seat)||!['Down','+X','-X','+Y','-Y','Cut'].includes(t.exit)||t.offset&&!arr(t.offset,2,2))||
   !Array.isArray(f.parts)||f.parts.length>40000||!f.parts.every(({kind,rows,sheet})=>
    (!sheet||kind==='stem'&&rows.length===3&&[sheet.w,sheet.tilt,sheet.height].every(Number.isFinite)&&sheet.w>0&&sheet.tilt>=10&&sheet.tilt<=60&&sheet.height>0)&&
    (kind!=='web'||rows.length===2&&rows[0][2]>.64&&rows[0][2]===rows[1][2])&&
    ['stem','branch','stick','tip','tie','raft','web'].includes(kind)&&Array.isArray(rows)&&rows.length>=2&&rows.length<=16&&
    rows.every(row=>arr(row,4,6)&&row[3]>0&&row[3]<1000))||
   !Number.isInteger(f.ties)||f.ties<0||typeof f.signature!=='string'||
   !Number.isInteger(f.roots)||!Number.isInteger(f.bases)||!Number.isInteger(f.blocked))throw Error('Invalid FDM tree layout.')
}
// Only for first activation. Never replace an existing profile.
export function applyDetailDefaults(j){
 const s=j.settings.FDM
 if(!s.contactType&&s.layer===.16&&s.tip===s.nozzle){
  s.layer=.1;s.tip=Number((1.5*s.nozzle).toFixed(4))
 }
}
// Keep the structural diameter independent of the contact profile. Six
// 0.2 mm line widths match the nominal trunk used on a 0.4 mm printer.
export const smallNozzleFloor=nozzle=>nozzle<=.3?1.2:0
export const defaultTrunk=nozzle=>Math.max(3*nozzle,smallNozzleFloor(nozzle))
export const treeDefaults={earlyStarts:true,reinforce:true,detail:true,ribs:true,relief:true,walls:false,longWalls:false,plateOnly:false,hybrid:true,tilt:35,limit:6,side:.36,sticks:true,line:true,retry:true,connected:true}
export function automaticOptions(j){
 return {...treeDefaults,...j.treeOptions,walls:false,longWalls:false,stability:'automatic'}
}
export function treeSettings(j){
 // Stored layouts keep their original signature until an explicit regeneration.
 const s=j.settings.FDM,o={...treeDefaults,...j.treeOptions}
 if(o.stability===undefined&&!o.walls&&j.forest?.stability?.mode==='automatic')o.stability='automatic'
 const trunkFloor=o.reinforce?smallNozzleFloor(s.nozzle):0
 return {...(trunkFloor?{trunkFloor}:{}),...(o.reinforce?{reinforce:true}:{}),...(o.detail?{detail:true}:{}),...(o.walls&&!o.plateOnly?{walls:true,longWalls:!!o.longWalls}:{}),...(o.stability&&!o.plateOnly?{stability:o.stability}:{}),...(o.stability==='automatic'&&o.noWalls&&!o.plateOnly?{noWalls:true}:{}),mode:'Organic',plateOnly:!!o.plateOnly,hybrid:o.hybrid!==false||!!o.plateOnly,minStem:s.minStem,layer:s.layer,gap:s.gap,nozzle:s.nozzle,tip:s.tip,
  shaft:Math.max(s.stem,s.minStem,2*s.nozzle,trunkFloor),angle:o.tilt,reach:s.joinDistance,threshold:Math.sin(s.angle*Math.PI/180),
  spacing:s.spacing,limit:o.limit,side:o.side,sticks:o.sticks,fin:s.tip>=s.nozzle&&o.line,fine:true,retry:o.retry,raft:o.connected}
}
export function needsRebuild(j){
 return !!j.forest&&(j.forest.stale||j.forest.signature!==JSON.stringify(treeSettings(j)))
}
// Contacts are emitted in the same order as tip and stick parts. Keep
// their fitted heights so gap edits never accumulate and saved roots,
// elbows, branches and the intended model points remain fixed.
export function withContactGap(f,g,gap,layer){
 if(!f||f.stale)return f
 const settings=JSON.parse(f.signature)
 checkGap(gap)
 const tips=[]
 const parts=f.parts.map(part=>{
  if(part.kind!=='tip'&&part.kind!=='stick')return part
  const t=f.tips[tips.length],rows=part.rows.slice(),end=rows.at(-1)
  if(!t||Math.abs(end[2]-t.top)>.00001)throw Error('Rebuild trees before adjusting contact gap.')
  const seat=t.seat??(settings.gap===0&&t.contact?t.top:seatHeight(g,end,t.p[2],f.yaw))
  const localGap=t.override?.gap??gap
  const top=seat-localGap*layer
  // A fitted end can have an extra, collinear ring at its old air gap.
  // Remove only redundant rings. Deeper gaps can require a new taper.
  while(rows.length>2&&rows.at(-2)[2]>=top-.00001&&
    rows.slice(-3).every(r=>[0,1,3,4,5].every(k=>(r[k]||0)===(end[k]||0))))rows.pop()
  if(top<=rows.at(-2)[2]+.00001){tips.push(t);return null}
  rows[rows.length-1]=[end[0],end[1],top,...end.slice(3)]
  tips.push({...t,top,seat,contact:localGap<=0})
  return {...part,rows}
 })
 if(tips.length!==f.tips.length)throw Error('Rebuild trees before adjusting contact gap.')
 if(parts.includes(null))return f
 return {...f,tips,parts,signature:JSON.stringify({...settings,gap})}
}
// For a pure translation preserve every shared joint. Only the upright stems
// stretch. Feet and the two kinds of base strips stay on Z zero.
export function shiftForest(f,dx,dy,dz,angle=0){
 if(!f)return
 const c=Math.cos(angle),s=Math.sin(angle)
 const rotate=([x,y])=>[x*c-y*s,x*s+y*c]
 const move=(p,z)=>{const [x,y]=rotate(p);return [x+dx,y+dy,p[2]+z,...p.slice(3)]}
 const parts=f.parts.map(part=>({...part,...(part.sheet?{sheet:{...part.sheet,height:part.sheet.height+dz}}:{}),rows:part.rows.map((p,i)=>move(p,
  part.kind==='raft'||part.kind==='tie'||part.kind==='stem'&&i<2||part.role==='fin'&&!i?0:dz))}))
 if(parts.some(p=>p.role==='fin'&&p.rows[1][2]<=.64))throw Error('Rebuild the tapered fins at this lower height.')
 if(parts.some(p=>p.kind==='web'&&p.rows[0][2]<=.64))throw Error('Too low for the tree base. Raise the model or clear its FDM trees.')
 if(parts.some(p=>p.role==='brace'&&p.rows[0][2]<=.64))throw Error('The brace would move into the foot. Rebuild the supports at this height.')
 if(parts.some(p=>p.kind==='stem'&&p.rows[2][2]<=p.rows[1][2]+.01))throw Error('Too low for the tree base. Raise the model or clear its FDM trees.')
 return {...f,parts,yaw:(f.yaw||0)+angle,tips:f.tips.map(t=>({...t,offset:t.offset&&rotate(t.offset),p:move(t.p,dz),top:t.top+dz,...(t.seat!==undefined?{seat:t.seat+dz}:{})}))}
}
