import {Box3} from 'three'

// Kept in one place so batch tests and the UI use the same parameters.
export const wallPreset='slimchain_1.8_5'
export function addWalls(g,parts,s,style=wallPreset){
 const [mode,lines,reach,fraction]=style.split('_')
 const sheets=walls(g,parts,s,s.nozzle*Number(lines),Number(reach),mode,Number(fraction||1))
 parts.push(...sheets)
 return sheets
}

// A sheet between two upright shafts starts on the bed. That makes every
// layer printable without bridging. Cap the entire sheet below the first
// obstruction and below the shorter stem. The diagonal is covered by a
// chain of overlapping boxes, including both ends and the full thickness.
export function wallHeight(g,a,b,s,width){
 const length=Math.hypot(a[0]-b[0],a[1]-b[1])
 const margin=Math.max(s.side,.25*s.nozzle,Math.max(0,s.gap)*s.layer)
 const pad=width/2+margin,n=Math.max(1,Math.ceil(length/.3)),box=new Box3()
 let h=Math.min(a[2],b[2])-.02
 for(let i=0;i<n;i++){
  for(let k=0;k<2;k++){
   const p=a[k]+(b[k]-a[k])*i/n,q=a[k]+(b[k]-a[k])*(i+1)/n
   box.min.setComponent(k,Math.min(p,q)-pad)
   box.max.setComponent(k,Math.max(p,q)+pad)
  }
  box.min.z=-margin
  function hit(z){
   box.max.z=z+margin
   return g.boundsTree.shapecast({intersectsBounds:r=>box.intersectsBox(r),intersectsTriangle:t=>box.intersectsTriangle(t)})
  }
  if(hit(h)){
   let lo=0,hi=h
   for(let k=0;k<12;k++){
    const z=(lo+hi)/2
    if(hit(z))hi=z
    else lo=z
   }
   h=lo-.001
   if(h<=.64)return 0
  }
 }
 return h
}

// Join nearby shafts without enclosing the part in a loop. Short links
// spare travel at the lowest material cost. Limit each trunk's degree
// so sections remain accessible to flush cutters.
export function walls(g,parts,s,width=2.05*s.nozzle,span=6,mode='near',fraction=1){
 const shafts=parts.filter(p=>p.kind==='stem'&&p.rows[0][2]<.001)
 const stems=shafts.map(p=>p.rows[2])
 const slim=mode.startsWith('slim')
 if(slim)mode=mode.slice(4)||'near'
 const groups=stems.map((_,i)=>i),degree=stems.map(()=>0),edges=[],out=[]
 for(const [i,a] of stems.entries())for(let j=0;j<i;j++){
  const b=stems[j],l=Math.hypot(a[0]-b[0],a[1]-b[1])
  if(l<(a[3]+b[3])/2*.85||l>span)continue
  // Use longer links only where they brace a tall post for much of its
  // height. Keep the short, two-neighbour chain on compact parts.
  const extended=mode==='auto'&&l>5
  if(extended&&Math.max(a[2]/a[3],b[2]/b[3])<12)continue
  const h=wallHeight(g,a,b,s,width)*fraction
  if(extended&&h<Math.max(l*2.5,.5*Math.max(a[2],b[2])))continue
  if(h<Math.max(1.6,10*s.layer))continue
  if(mode==='lean'&&h<l)continue
  edges.push({i,j,a,b,h,cost:mode==='height'?l/h:l+3/h})
 }
 for(const {i,j,a,b,h} of edges.sort((a,b)=>a.cost-b.cost)){
  const limit=mode==='pair'?1:mode==='chain'||mode==='auto'?2:3
  if(groups[i]===groups[j]||degree[i]>=limit||degree[j]>=limit)continue
  const old=groups[i]
  groups.forEach((v,k)=>{if(v===old)groups[k]=groups[j]})
  degree[i]++;degree[j]++
  const row=p=>[p[0],p[1],h,width]
  // A connecting sheet braces a reinforced fine-nozzle trunk. It must
  // not replace its lower shaft with a thin ribbon during STL export.
  if(slim&&!s.trunkFloor){
   // Replace the lower tube wall by the continuous sheet, keeping both
   // the flared foot and a slope-limited return to the full branch width.
   for(const idx of [i,j]){
    const p=shafts[idx]
    if(p.tapered)continue
    if(mode==='auto'&&(p.role==='anchor'||p.role==='flared'||p.rows[2][2]-h>12*p.rows[2][3]))continue
    if(!p.sheet||p.sheet.height<h)p.sheet={height:h,w:Math.max(width,s.minStem,1.65*s.nozzle),tilt:s.angle}
   }
  }
  out.push({kind:'web',exit:'Cut',rows:[row(a),row(b)]})
 }
 return out
}
