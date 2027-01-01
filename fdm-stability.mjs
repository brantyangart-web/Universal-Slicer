import {ray} from './geometry.mjs'
import {clearRows,fittedPads} from './fdm-clearance.mjs'
import {wallHeight,addWalls} from './fdm-walls.mjs'
import {printable} from './fdm-printable.mjs'

const xy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const planar=p=>[p[0],p[1]]
const radius=p=>.5*(p[3]+Math.hypot(p[4]||0,p[5]||0))
const vertical=p=>p.kind==='stem'&&p.rows.length===3&&p.rows[0][2]<.001&&xy(p.rows[0],p.rows[2])<.001
export const strategies=['anchors','braces','balanced','strong','selective','hybridWall','sturdy','automatic']

// The first point is the pivot. A second point makes a line. Measure how
// far a third contact extends across that line, in the build plate plane.
export function footprint(points){
 if(points.length<2)return {span:0,width:0}
 const a=points[0]
 let b=a,span=0,width=0
 for(const p of points)if(xy(p,a)>span){span=xy(p,a);b=p}
 if(span)for(const p of points)width=Math.max(width,Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/span)
 return {span,width}
}
const at=(a,b,z,i)=>a[i]+(b[i]-a[i])*(z-a[2])/(b[2]-a[2]||1)
// Minimum separation of two linearly moving section centers in common Z.
// Circumscribed radii protect the full capsule. Joining the feet is allowed.
function intersects(rows,other,margin=.055){
 for(let i=1;i<rows.length;i++)for(let j=1;j<other.length;j++){
  const a=rows[i-1],b=rows[i],c=other[j-1],d=other[j]
  const z=Math.max(.65,Math.min(a[2],b[2]),Math.min(c[2],d[2]))
  const h=Math.min(Math.max(a[2],b[2]),Math.max(c[2],d[2]))
  if(z>h)continue
  const delta=(z,i)=>at(a,b,z,i)-at(c,d,z,i)
  const x=delta(z,0),y=delta(z,1),u=delta(h,0)-x,v=delta(h,1)-y
  const t=Math.min(1,Math.max(0,-(x*u+y*v)/(u*u+v*v||1)))
  if(Math.hypot(x+u*t,y+v*t)<Math.max(radius(a),radius(b))+Math.max(radius(c),radius(d))+margin)return true
 }
 return false
}
function obstacles(f,posts,s){
 const blocks=f.parts.filter(p=>!['tie','raft','web'].includes(p.kind)).slice()
 for(const p of posts){
  const rows=[p.root,p.low,p.high,p.tip].filter(Boolean).map(q=>[...q.slice(0,3),p.FDMDiameter||s.shaft])
  if(rows.length>1)blocks.push({rows})
 }
 return blocks
}
// Test an estimate of the model footprint at the next layer's mid-plane.
// The local offline profile has a 0.2 mm first layer. Only the selective
// experiment uses this phase estimate. The final pad still seats on mesh.
function coversPad(g,end,s){
 const [x,y,z,d,w=0,h=0]=end
 const above=.2+(Math.floor((z-.2)/s.layer+.5)+.5)*s.layer
 const inside=(u,v)=>{
  const hit=ray(g,[x+u,y+v,.001],[0,0,1],above)
  return hit&&hit.point.z<=above-.001
 }
 if(!inside(0,0))return false
 const dx=.31*(d+w),dy=.31*(d+h)
 return [[dx,0],[-dx,0],[0,dy],[0,-dy]].filter(([u,v])=>inside(u,v)).length>=2
}
function addAnchors(g,f,s,blocks,posts,skipped,strong){
 const floor=g.boundingBox.min.z
 // A model resting directly on the bed already has a contact patch.
 if(floor<1.5||s.gap>0||!f.tips.length)return
 const ordered=f.tips.slice().sort((a,b)=>a.p[2]-b.p[2])
 const origin=ordered[0].p,range=strong?3:2
 // A fitted cluster already braces this point. Avoid a second ring of
 // general-purpose anchors when printing with a zero or embedded gap.
 if(ordered.filter(t=>t.early&&xy(t.p,origin)<2.6&&t.p[2]<=origin[2]+range).length>=2)return
 const selective=s.stability==='selective',sturdy=s.stability==='sturdy'||s.stability==='automatic'&&strong
 const unit=Math.max(.4,s.nozzle),pitch=selective||sturdy?Math.max(.19,unit*.5):Math.max(.28,.8*unit)
 const candidates=[],near=7,spread=strong?3.5:2.4
 const local=()=>f.tips.map(t=>t.p).filter(p=>p[2]<=floor+range+.0001&&xy(p,origin)<near+.01).sort((a,b)=>a[2]-b[2])
 function enough(ps){
  const {span,width}=footprint(ps)
  return ps.length>=(strong?4:3)&&span>=spread&&width>=(strong?1.5:1)
 }
 if(enough(local().filter(p=>p[2]<=floor+1)))return
 for(let i=-Math.floor(near/pitch);i<=near/pitch;i++)for(let k=-Math.floor(near/pitch);k<=near/pitch;k++){
  if(Math.hypot(i,k)*pitch>near)continue
  const x=origin[0]+i*pitch,y=origin[1]+k*pitch
  const hit=ray(g,[x,y,.001],[0,0,1],floor+range)
  if(!hit||Math.abs(hit.face.normal.z)<.27)continue
  const p=hit.point.toArray()
  if(posts.some(v=>xy(v.tip,p)<s.tip+.25&&Math.abs(v.tip[2]-p[2])<1)||
    skipped.some(q=>xy(p,q)<.4&&Math.abs(p[2]-q[2])<.4))continue
  p.slope=1-Math.abs(hit.face.normal.z)
  candidates.push(p)
 }
 const diameter=Math.max(2.5*s.nozzle,s.tip,s.minStem,Math.min(s.shaft,1.2))
 const minSpace=Math.max(s.tip+.35,diameter*(sturdy?.78:.95))
 let remaining=strong?5:3
 for(const cap of [1,range]){
  while(remaining&&f.tips.length<800){
   const ps=local().filter(p=>p[2]<=floor+cap+.0001)
   if(enough(ps))break
   let best,score=-Infinity
   for(const p of candidates){
    if(p.tried||p[2]>floor+cap+.0001)continue
    let nearest=Infinity
    for(const q of ps)nearest=Math.min(nearest,xy(q,p))
    if(nearest<minSpace)continue
    const {span,width}=footprint([...ps,p])
    const value=Math.min(width,2)*2+Math.min(span,4)*.65+Math.min(nearest,2.5)*.45-1.7*(p[2]-floor)-(selective||sturdy?p.slope*3:0)
    if(value>score){best=p;score=value}
   }
   if(!best)break
   best.tried=true
   const p=best.slice()
   const ends=fittedPads(g,p,s)
   // Prefer a broad next-layer landing, without forcing a larger end
   // into a steep surface. Preserve the requested gap and nozzle width.
   if(sturdy)ends.sort((a,b)=>Number(coversPad(g,b,s))-Number(coversPad(g,a,s))||
    (b[4]+b[5])-(a[4]+a[5])||b[2]-a[2])
   for(const end of ends){
    const [x,y,top]=end
    if(p[2]-top>Math.max(.12,s.layer*1.25)||top<1.8)continue
    if(selective&&!coversPad(g,end,s))continue
    const knee=[x,y,top-Math.min(1.4,(top-.7)*.6),diameter]
    const stem={kind:'stem',role:'anchor',exit:'Down',rows:[[x,y,0,diameter+1.55],[x,y,.64,diameter],knee]}
    const tip={kind:'tip',role:'anchor',exit:'Down',rows:[knee,[x,y,top-Math.max(.18,s.layer*1.4),...end.slice(3)],end]}
    if(!clearRows(g,stem.rows,s.side)||!clearRows(g,tip.rows))continue
    if(s.detail)printable(g,[tip],s)
    if(blocks.some(b=>intersects(tip.rows,b.rows)||
      (!(sturdy&&b.kind==='stem'&&b.exit==='Down')&&intersects(stem.rows,b.rows))))continue
    const other=f.parts.filter(vertical).sort((a,b)=>xy(a.rows[0],end)-xy(b.rows[0],end))[0]
    let strip
    if(s.raft){
     if(!other)continue
     const tie=other.exit!=='Down',h=Math.min(.6,.2+s.layer*(tie?1:2)),w=s.nozzle*(tie?3:5.5)
     if(wallHeight(g,knee,other.rows[2],s,w)<h)continue
     const row=q=>[...planar(q),h,w*1.42]
     strip={kind:tie?'tie':'raft',role:'base',exit:tie?'Cut':'Down',rows:[row(knee),row(other.rows[0])]}
     if(tie)f.ties++
    }else f.bases++
    const height=top-Math.min(0,s.gap)*s.layer
    if(height!==top)tip.rows[tip.rows.length-1]=[x,y,height,...end.slice(3)]
    f.tips.push({p,top:height,seat:top,exit:'Down',solo:true,pin:false,post:true,contact:true,anchor:true})
    f.parts.push(stem,tip)
    if(strip)f.parts.push(strip)
    blocks.push(stem,tip)
    f.roots++;remaining--
    break
   }
  }
 }
}

// On a point or narrow ridge the underside may only accept one fine pad.
// Spread the plate load there without enlarging the part contact.
function flare(g,f,s,blocks,strong){
 const first=f.tips.reduce((a,b)=>a.p[2]<=b.p[2]?a:b).p
 if(first[2]<1.5)return
 const ps=f.tips.filter(t=>t.p[2]<=first[2]+1&&xy(t.p,first)<7).map(t=>t.p)
 if(ps.length>=3&&footprint(ps).width>=1)return
 const host=f.parts.find(p=>vertical(p)&&!p.sheet&&xy(p.rows[2],first)<.55&&['Down','Cut'].includes(p.exit))
 if(!host)return
 const [foot,base,end]=host.rows
 for(const add of [strong?2.8:1.9,1]){
  const rows=[[...planar(foot),0,foot[3]+add],[...base.slice(0,3),base[3]+add*.23],end]
  if(!clearRows(g,rows,s.side)||blocks.some(b=>b!==host&&b.exit!==host.exit&&intersects(rows,b.rows)))continue
  host.rows=rows;host.role='flared'
  return
 }
}

function brace(g,f,s,blocks,strong){
 const hosts=f.parts.filter(p=>vertical(p)&&!p.sheet&&['Cut','Down'].includes(p.exit))
 const poles=hosts.map(p=>p.rows[2]),degree=poles.map(()=>0),highest=poles.map(()=>.64)
 const family=poles.map((_,i)=>i),edges=[]
 const width=Math.max(2.5*s.nozzle,s.minStem),slope=Math.tan(Math.min(s.angle,38)*Math.PI/180)
 const slender=strong?8:11,reach=strong?8:6
 for(const [i,a] of poles.entries())for(let j=0;j<i;j++){
  const b=poles[j],l=xy(a,b),h=Math.min(a[2],b[2])
  if(hosts[i].exit!==hosts[j].exit||l<Math.max(1.8,.5*(a[3]+b[3])+width*.5)||l>reach||
    h<Math.max(6,l/slope+1.6)||Math.max(a[2]/a[3],b[2]/b[3])<slender)continue
  edges.push({i,j,l,cost:l+18/h+Math.abs(a[2]-b[2])*.075})
 }
 const maxDegree=strong?2:1
 for(const {i,j,l} of edges.sort((a,b)=>a.cost-b.cost)){
  if(degree[i]>=maxDegree||degree[j]>=maxDegree||family[i]===family[j])continue
  const a=poles[i],b=poles[j],h=wallHeight(g,a,b,s,width)-.38
  const rise=Math.max(l/slope+.08,2.6),bottom=1.05
  if(h<Math.max(5.8,bottom+rise))continue
  const n=Math.max(1,Math.min(8,Math.floor((h-bottom)/rise),Math.ceil((h-bottom)/(strong?8:12))))
  const pitch=(h-bottom)/n
  let count=0
  // Short spans can be printed as a continuous two-line web with fewer
  // travel moves. Keep both tubes intact. Only join a single removal group.
  if(s.stability==='selective'&&l<=4.8&&h>=9){
   const w=1.9*s.nozzle,height=Math.min(h,Math.max(8,h-6))
   let free=true
   for(let i1=0;free&&i1<=Math.ceil(l/.35);i1++){
    const t=i1/Math.ceil(l/.35),x=a[0]+t*(b[0]-a[0]),y=a[1]+t*(b[1]-a[1])
    const rows=[[x,y,0,w+.35],[x,y,height,w+.35]]
    if(blocks.some(p=>p!==hosts[i]&&p!==hosts[j]&&intersects(rows,p.rows)))free=false
   }
   if(free){
    const row=p=>[...planar(p),height,w]
    f.parts.push({kind:'web',role:'gusset',exit:hosts[i].exit,rows:[row(a),row(b)]})
    highest[i]=highest[j]=height
    count++
   }
  }
  const web=count>0
  for(let k=0;!web&&k<n;k++){
   const flip=!!(k%2),from=flip?j:i,to=flip?i:j
   const high=bottom+(k+1)*pitch,low=high-Math.max(rise,pitch*.72)
   const rows=[[...planar(poles[from]),low,width],[...planar(poles[to]),high,width]]
   if(!clearRows(g,rows,s.side)||blocks.some(p=>p!==hosts[i]&&p!==hosts[j]&&intersects(rows,p.rows)))continue
   const link={kind:'branch',role:'brace',exit:hosts[i].exit,rows}
   f.parts.push(link);blocks.push(link)
   highest[from]=Math.max(highest[from],low);highest[to]=Math.max(highest[to],high)
   count++
  }
  if(count){
   degree[i]++;degree[j]++
   const old=family[i]
   family.forEach((v,k)=>{if(v===old)family[k]=family[j]})
  }
 }
 // For stems without a high enough neighbor, strengthen the lower section.
 // Keep the centerline and crown unchanged so linked ribs retain their seats.
 for(const [i,p] of hosts.entries()){
  const [foot,base,end]=p.rows
  const ratio=(end[2]-highest[i])/end[3]
  if(ratio<slender)continue
  const scale=Math.min(strong?1.65:1.35,1+.025*(ratio-slender)+.15)
  for(const factor of [scale,1.13]){
   const rows=[[...foot.slice(0,3),foot[3]+(factor-1)*base[3]+.45],[...base.slice(0,3),base[3]*factor],end]
   if(!clearRows(g,rows,s.side)||blocks.some(b=>b!==p&&b.exit!==p.exit&&intersects(rows,b.rows)))continue
   p.rows=rows;p.role='reinforced'
   break
  }
 }
}

// An isolated column can have no partner even after wall routing. A pair
// of tapered fins grows directly on its own foot and resists sway in two
// horizontal directions. Test each side independently and keep a clear exit.
function fins(g,f,s,blocks){
 const sturdy=s.stability==='sturdy'||s.stability==='automatic'
 for(const p of f.parts.slice()){
  if(!vertical(p)||p.sheet||!['Down','Cut'].includes(p.exit))continue
  const a=p.rows[2],h=a[2],d=a[3]
  if(h<(sturdy?10:14)*d||f.parts.some(q=>(q.role==='brace'||q.kind==='web'&&q.rows[0][2]>h*.55)&&q.rows.some(v=>xy(v,a)<.001)))continue
  const w=Math.max(2.2*s.nozzle,s.minStem),height=Math.min(38,h*.72)
  const L=Math.min(3.6,h*.125,height*Math.tan(s.angle*Math.PI/180)*.8)
  if(w>d||L<1.5)continue
  const made=[]
  for(let axis=0;axis<2;axis++)for(const dir of [1,-1]){
   const foot=[...planar(a),0,w,0,0]
   foot[axis]+=dir*L/2;foot[axis+4]=L
   const rows=[foot,[...planar(a),height,w,0,0]]
   if(!clearRows(g,rows,s.side)||blocks.some(b=>b!==p&&intersects(rows,b.rows)))continue
   const fin={kind:'branch',role:'fin',exit:p.exit,rows}
   made.push(fin);f.parts.push(fin)
   break
  }
  if(sturdy)blocks.push(...made)
 }
}

// Append geometry after routing. Original tree indices, pinned points, rescue
// links and offsets stay in place. Changing a user-edited layout never
// silently restores deleted contacts. Only Auto can request new anchors.
export function stabilize(g,forest,s,{posts=[],skipped=[],auto=true}={}){
 const mode=s.stability
 if(!forest||s.plateOnly||s.walls||!strategies.includes(mode))return forest
 const f={...forest,tips:forest.tips.slice(),parts:forest.parts.map(p=>({...p}))}
 const automatic=mode==='automatic'
 const blocks=obstacles(f,posts,s)
 const first=f.tips.reduce((a,b)=>a.p[2]<b.p[2]?a:b).p
 const weak=automatic&&f.tips.filter(t=>t.contact&&t.p[2]<=g.boundingBox.min.z+1&&xy(t.p,first)<=7).length<2
 const strong=mode==='strong'||mode==='sturdy'||weak
 if(mode!=='braces'){
  if(auto)addAnchors(g,f,s,blocks,posts,skipped,strong)
  flare(g,f,s,blocks,strong)
 }
 if(automatic){
  if(!s.noWalls)addWalls(g,f.parts,s,'slimauto_1.8_7')
  fins(g,f,s,blocks)
 }else if(mode==='hybridWall'||mode==='sturdy'){
  if(mode==='sturdy'){
   // Heavy preset keeps every shaft at full diameter. Pick tall joints
   // before short ones and leave the tip dimensions untouched.
   for(const p of f.parts)if(vertical(p)&&!p.sheet){
    const [foot,base,end]=p.rows
    const rows=[[...foot.slice(0,3),Math.max(foot[3],base[3]+2.5)],base,end]
    if(clearRows(g,rows,s.side))p.rows=rows
   }
   addWalls(g,f.parts,s,'height_2.7_7')
  }else addWalls(g,f.parts,s)
  fins(g,f,s,blocks)
 }else if(mode!=='anchors')brace(g,f,s,blocks,strong)
 f.stability={mode,anchors:f.tips.filter(t=>t.anchor).length,braces:f.parts.filter(p=>p.role==='brace').length,
  reinforced:f.parts.filter(p=>p.role==='reinforced').length,flared:f.parts.filter(p=>p.role==='flared').length,
  gussets:f.parts.filter(p=>p.role==='gusset').length,fins:f.parts.filter(p=>p.role==='fin').length}
 return f
}
