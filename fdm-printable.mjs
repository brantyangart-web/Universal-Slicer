import {clearRows} from './fdm-clearance.mjs'

// Preserve all route vertices, including branch attachment points. A
// supported ribbon has a continuous lengthwise extrusion path. Round
// alternatives stay wide enough to carry two perimeters until the apex.
function adjust(rows,z,w,edge,round){
 const final=rows.at(-1)
 const below=[]
 const shape=row=>[row[0],row[1],row[2],round?Math.max(w,row[3]):w,...edge]
 for(let i=0;i<rows.length;i++){
  const q=rows[i]
  if(q[2]<z-.00001){below.push(shape(q));continue}
  if(!i)return
  const a=rows[i-1],t=(z-a[2])/(q[2]-a[2])
  const mid=shape(a.slice(0,4).map((value,k)=>value+t*(q[k]-value)))
  below.push(mid)
  for(const p of rows.slice(i)){
   if(p[2]<=z+.00001)continue
   const f=(p[2]-z)/(final[2]-z)
   below.push(p===final?final.slice():[...p.slice(0,3),...[3,4,5].map(k=>(mid[k]||0)*(1-f)+f*(final[k]||0))])
  }
  return below
 }
}
export function printable(g,parts,s){
 let total=0
 for(const part of parts){
  // Keep the outward-splayed taper and short vertical neck at sharp
  // starts. A full-length ribbon can remove most of the knee there.
  if(part.role==='early'||!['stick','tip'].includes(part.kind))continue
  const rows=part.rows,end=rows.at(-1)
  if(rows.length>14)continue
  const d=s.nozzle
  const edge=2.15*d
  const dir=(end[5]||0)>(end[4]||0)?[0,edge]:[edge,0]
  const round=[Math.max(end[3],2.5*d),[]]
  const trials=[round]
  // Preserve the routed section of long angled offshoots. The ribbon
  // fallback replaces the entire shaft, not just the end touching the part.
  const keepShaft=s.trunkFloor&&part.kind==='stick'&&end[2]-rows[0][2]>2
  if(s.fin&&!keepShaft)for(const k of [2.15,1.75,1.2]){
   const ribbon=dir.map(x=>x/edge*k*d)
   trials.push([1.2*d,ribbon],[1.2*d,ribbon.slice().reverse()])
  }
  outer:for(const n of [.55,1.5,2.5,4,6,8]){
   const z=end[2]-s.layer*n
   if(z<=rows[0][2]+.14)continue
   for(const [width,ext] of trials){
    const next=adjust(rows,z,width,ext,!ext.length)
    if(!next||!clearRows(g,next))continue
    if(ext.length||next[0][3]<=width)delete part.tapered
    part.rows=next
    total++
    break outer
   }
  }
 }
 return total
}
