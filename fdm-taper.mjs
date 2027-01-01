import {loft} from './fdm-mesh.mjs'

// Widen only load-bearing sections. Keep row indices, centers and contact
// caps fixed so offsets, tree attachments and contact overrides still fit.
const key=p=>p.slice(0,3).map(x=>Math.round(x*10000)).join(',')
const clamp=x=>Math.max(0,Math.min(1,x))
export function reinforce(parts,s,clear){
 // A smaller nozzle should not also halve the reinforcement budget.
 // Use the same physical taper allowance as a 0.4 mm nozzle for these
 // trunks. Actual nozzle width still determines layer overlap risk.
 const unit=s.trunkFloor ? .4 : s.nozzle
 const stems=parts.filter(p=>p.kind==='stem')
 const branches=parts.filter(p=>p.kind==='branch')
 const loads=new Map(),joints=new Map()
 // Propagate the longest unsupported path down to its foot, including
 // segmented elbows. More sideways travel per layer needs more overlap.
 const sorted=branches.sort((a,b)=>b.raw.rows[0][2]-a.raw.rows[0][2])
 const risks=new Map()
 for(const p of sorted){
  const rows=p.raw.rows,a=rows[0],b=rows.at(-1),above=loads.get(key(b))
  let length=0,lean=0
  for(let i=1;i<rows.length;i++){
   const u=rows[i-1],v=rows[i],dz=v[2]-u[2]
   const run=Math.hypot(v[0]-u[0],v[1]-u[1])
   length+=Math.hypot(run,dz)
   lean=Math.max(lean,run/Math.max(.001,dz))
  }
  length+=above?.length||0
  const risk=clamp((length/a[3]-3)/9)*clamp(.35+lean*.45+lean*s.layer/s.nozzle)
  risks.set(p,risk)
  const prev=loads.get(key(a))
  loads.set(key(a),{length:Math.max(length,prev?.length||0),risk:Math.max(risk,above?.risk||0,prev?.risk||0)})
 }
 function fit(p,extra,limit=Infinity){
  if(Math.max(...extra)<.025)return
  for(const fraction of [1,.65,.35]){
   const rows=p.raw.rows.map((row,i)=>{
    const out=row.slice()
    out[3]+=extra[i]*fraction
    return out
   })
   // For sticks only the first segment changes. The contact end has
   // its own (smaller) clearance and must remain exactly as fitted.
   if(!clear(p.kind==='stick'?rows.slice(0,2):rows))continue
   if(p.kind==='stem'&&rows[1][3]>limit)continue
   p.raw=loft(rows)
   if(p.link)p.link.rows=rows
   p.tapered=true
   return
  }
 }
 for(const p of parts)if(p.kind==='stick'&&p.raw.rows.length>=4){
  const [a,b]=p.raw.rows,run=Math.hypot(a[0]-b[0],a[1]-b[1]),rise=b[2]-a[2]
  if(rise<=0||run<.5)continue
  const risk=clamp((Math.hypot(run,rise)/a[3]-3)/6)*clamp(.4+run/rise*(.5+s.layer/s.nozzle))
  const gain=Math.min(.8*unit,.4*a[3])*risk
  fit(p,p.raw.rows.map((_,i)=>i?0:gain))
 }
 for(const p of stems){
  const [,base,end]=p.raw.rows,d=base[3],load=loads.get(key(end))
  const risk=load?.risk||0
  const slender=clamp(((end[2]-base[2]+(load?.length||0))/d-11)/28)
  const amount=Math.min(.85*d,2.6*unit)*clamp(slender+.48*risk)
  if(amount>=.025){
   // Keep independent shafts apart above their intentionally joined feet.
   let limit=Infinity
   for(const q of stems)if(q!==p){
    const other=q.raw.rows[1]
    limit=Math.min(limit,2*Math.hypot(base[0]-other[0],base[1]-other[1])-other[3]-.24)
   }
   const crown=Math.min(amount,unit*1.25*Math.max(risk,s.trunkFloor ? .65*slender : 0))
   fit(p,[amount,amount,crown],limit)
   if(!p.tapered&&crown)fit(p,[amount,amount,0],limit)
  }
  joints.set(key(end),p.raw.rows.at(-1)[3])
 }
 for(const p of sorted.reverse()){
  const rows=p.raw.rows,a=rows[0],b=rows.at(-1)
  const gain=Math.min(1.25*unit,.55*a[3])*risks.get(p)
  // Never start an unsupported lip wider than the parent at the fork.
  const allowance=Math.max(0,(joints.get(key(a))??a[3])-a[3])
  const lower=Math.min(gain,allowance)
  const upper=Math.min(gain,loads.has(key(b))?gain:.55*gain)
  const rise=b[2]-a[2]
  if(rise>0)fit(p,rows.map(r=>lower+(Math.min(upper,lower+.3*rise)-lower)*(r[2]-a[2])/rise))
  joints.set(key(b),p.raw.rows.at(-1)[3])
 }
}
