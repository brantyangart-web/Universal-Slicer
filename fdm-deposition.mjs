import {starts} from './fdm-paths.mjs'
// Evaluate the same deposited layers in the desktop and offline batch.
export function deposition(bytes,offset,forest,layer,low){
 const c=Math.cos(forest.yaw||0),s=Math.sin(forest.yaw||0)
 const points=forest.parts.filter(p=>p.kind==='tip'||p.kind==='stick').map((p,i)=>({q:p.rows.at(-1),p:forest.tips[i].p,anchor:p.role==='anchor'||!!forest.tips[i].anchor,stack:0,checks:0,overlap:0})).filter(r=>r.anchor||r.p[2]<low+2.01)
 const struts=forest.parts.filter(p=>p.role==='brace').map(p=>({a:p.rows[0],b:p.rows.at(-1),n:0,missing:0}))
 // Compare the deposited cross section on consecutive layers at a nominal
 // interface. An XY overlap is evidence of material only, never bond strength.
 function probe(z,mask,prev,active,scale,w){
  function at(x,y,r,overlap=false){
   const u=Math.round((x+offset[0])*scale)+40,v=Math.round((y+offset[1])*scale)+40
   const m=Math.round(r*scale)
   for(let i=-m;i<=m;i++)for(let k=-m;k<=m;k++){
    if(i*i+k*k>m*m)continue
    const idx=(v+k)*w+u+i
    if(mask[idx]&&(!overlap||prev[idx]))return true
   }
   return false
  }
  const center=z-layer*.5
  for(const pt of points){
   const [x,y,h,d]=pt.q
   if(center<h-.000001&&center>=h-3*layer-.000001){
    pt.checks++;if(at(x,y,d/2))pt.stack++
   }
   if(center>=h-.000001&&center<h+layer-.000001){
    pt.overlap=+at(x,y,d/2,true)
    pt.pad=pt.overlap
    for(let n=-5;n<=5&&!pt.pad;n++){
     const u=n*(pt.q[4]||0)/10,v=n*(pt.q[5]||0)/10
     pt.pad=+at(x+c*u-s*v,y+s*u+c*v,d/2,true)
    }
   }
  }
  for(const r of struts){
   const {a,b}=r
   if(center<=a[2]||center>=b[2])continue
   const t=(center-a[2])/(b[2]-a[2])
   r.n++
   if(!at(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[3]*.35))r.missing++
  }
 }
 const result=starts(bytes,offset,probe)
 const count=ps=>({n:ps.length,continuous:ps.filter(p=>p.stack===p.checks&&p.checks>=2&&p.overlap).length,pad:ps.filter(p=>p.stack===p.checks&&p.checks>=2&&p.pad).length})
 return {...result,points,struts,first:count(points.filter(p=>p.p[2]<low+1.01)),
  early:count(points.filter(p=>p.p[2]<low+2.01)),anchors:count(points.filter(p=>p.anchor)),
  incomplete:struts.filter(p=>p.missing||!p.n).length}
}
