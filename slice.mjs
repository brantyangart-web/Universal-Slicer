import {fixRows} from './orthogonal.mjs'
import {transient} from './specks.mjs'
// Vertical sweep with a reusable scanline buffer. No edge manifold requirement.
// Triangles contribute directed crossings. Overlapping shells fill by nonzero
// winding. Inconsistent rows fall back to complete pairs and boundary samples.
export function grid(arrays,layer,pitch=.085,pose=null){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(const a of arrays)for(let i=0;i<a.length;i+=3){
    x0=Math.min(x0,a[i]);y0=Math.min(y0,a[i+1]);z0=Math.min(z0,a[i+2])
    x1=Math.max(x1,a[i]);y1=Math.max(y1,a[i+1]);z1=Math.max(z1,a[i+2])
  }
  const n=Math.ceil(z1/layer)
  if(!(n>0&&n<=30000&&layer>=.01))throw Error('Check the scale and lift. Expected 1–30,000 layers above the plate.')
  pitch=Math.max(pitch,(x1-x0)/1800,(y1-y0)/1800)
  // Anchor XY samples to the source frame. Moving by a fraction of a pixel
  // or expanding a raft must not shift the sample sites across the model.
  const x=pose?.[12]||0,y=pose?.[13]||0
  x0=x+Math.floor((x0-x)/pitch)*pitch;y0=y+Math.floor((y0-y)/pitch)*pitch
  const w=Math.ceil((x1-x0)/pitch)+6,h=Math.ceil((y1-y0)/pitch)+6
  if(!(w*h<=3500000))throw Error('Print bounds are too large.')
  return {x0:x0-3*pitch,y0:y0-3*pitch,z0,x1,y1,z1,w,h,pitch,layer,n}
}

export class Slicer {
  constructor(raw,g,cross=false){
    this.cross=cross
    this.raw=raw;this.g=g
    const bins=this.bins=Array.from({length:Math.ceil(g.n/16)},()=>[])
    let refs=0
    for(let i=0;i<raw.length;i+=9){
      const a=raw[i+2],b=raw[i+5],c=raw[i+8]
      const lo=Math.max(0,Math.floor(Math.min(a,b,c)/(16*g.layer)))
      const hi=Math.min(bins.length-1,Math.floor(Math.max(a,b,c)/(16*g.layer)))
      if((refs+=Math.max(0,hi-lo+1))>36000000)throw Error('Too many triangle spans. Increase layer height.')
      for(let q=lo;q<=hi;q++)bins[q].push(i)
    }
    this.diff=new Int32Array(g.w*g.h)
    this.sum=new Int32Array(g.h)
    this.lo=new Int32Array(g.h)
    this.hi=new Int32Array(g.h)
  }
  paint(index,out,role,faces=this.bins[index>>4]){
    const {x0,y0,w,h,pitch,layer}=this.g
    const z=(index+.5)*layer,raw=this.raw,d=this.diff,sum=this.sum,lo=this.lo,hi=this.hi
    let min=h,max=-1,warning=0
    lo.fill(w);hi.fill(-1);sum.fill(0)
    for(const k of faces){
      const ab=raw[k+2]>z,bc=raw[k+5]>z,ca=raw[k+8]>z
      if(ab===bc&&bc===ca)continue
      // Take both edges from the unique side in cyclic order.
      const i=bc===ca?k:ab===ca?k+3:k+6
      const j=i===k+6?k:i+3,l=j===k+6?k:j+3
      const t=(z-raw[i+2])/(raw[j+2]-raw[i+2])
      const u=(z-raw[i+2])/(raw[l+2]-raw[i+2])
      const ax=(raw[i]+t*(raw[j]-raw[i])-x0)/pitch-.5
      const bx=(raw[i]+u*(raw[l]-raw[i])-x0)/pitch-.5
      const ay=(raw[i+1]+t*(raw[j+1]-raw[i+1])-y0)/pitch-.5
      const by=(raw[i+1]+u*(raw[l+1]-raw[i+1])-y0)/pitch-.5
      const y0i=Math.ceil(Math.min(ay,by)-1e-7),y1i=Math.ceil(Math.max(ay,by)-1e-7)
      if(y0i===y1i)continue
      const sign=(by>ay?1:-1)*(raw[i+2]>z?-1:1),slope=(bx-ax)/(by-ay)
      min=Math.min(min,y0i);max=Math.max(max,y1i-1)
      for(let y=y0i;y<y1i;y++){
        const x=Math.ceil(ax+(y-ay)*slope-1e-7)
        d[y*w+x]+=sign;sum[y]+=sign
        lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x)
      }
    }
    const brokenRows=[]
    for(let y=min;y<=max;y++){
      let count=0
      const broken=sum[y]!==0,base=y*w
      if(broken){warning++;if(this.cross)brokenRows.push(y)}
      for(let i=base+lo[y],end=base+hi[y];i<=end;i++){
        const jump=d[i];d[i]=0
        count+=jump
        if(!out[i]&&((broken?(count&1):count!==0)&&i<end||broken&&jump))out[i]=role
      }
    }
    if(brokenRows.length)fixRows(this,index,z,brokenRows,out,role)
    return warning
  }
}

// Flood only components with new pixels, testing overlap with the previous slice.
export class Regions {
  constructor(g){
    this.g=g;this.seen=new Uint8Array(g.w*g.h);this.queue=new Int32Array(g.w*g.h)
  }
  find(mask,prev,paint=false,record=null){
    const {queue:q,seen,g:{w}}=this
    seen.fill(0)
    const found=[]
    for(let i=0;i<mask.length;i++){
      if(!mask[i]||seen[i]||prev[i])continue
      let head=0,tail=1,grounded=false
      q[0]=i;seen[i]=1
      while(head<tail){
        const k=q[head++]
        if(prev[k])grounded=true
        if(mask[k+1]&&!seen[k+1]){q[tail++]=k+1;seen[k+1]=1}
        if(mask[k-1]&&!seen[k-1]){q[tail++]=k-1;seen[k-1]=1}
        if(mask[k+w]&&!seen[k+w]){q[tail++]=k+w;seen[k+w]=1}
        if(mask[k-w]&&!seen[k-w]){q[tail++]=k-w;seen[k-w]=1}
      }
      if(!grounded){
        let sx=0,sy=0
        for(let j=0;j<tail;j++){sx+=q[j]%w;sy+=Math.floor(q[j]/w)}
        let best=Infinity,point=i
        sx/=tail;sy/=tail
        for(let j=0;j<tail;j++){
          const dist=(q[j]%w-sx)**2+(Math.floor(q[j]/w)-sy)**2
          if(dist<best){point=q[j];best=dist}
          if(paint)mask[q[j]]=3
        }
        if(record)record(point,q.subarray(0,tail))
        found.push(point)
      }
    }
    return found
  }
}
export function engine(arrays,g,supported=null,limit=0,cross=false){
  const parts=arrays.map((a,i)=>new Slicer(a,g,cross&&i===0)),regions=new Regions(g)
  const buffers=[new Uint8Array(g.w*g.h),new Uint8Array(g.w*g.h)]
  function section(i){
    const mask=buffers[i&1]
    mask.fill(0)
    let warnings=0
    if(i>=0&&i<g.n)for(let j=0;j<parts.length;j++)warnings+=parts[j].paint(i,mask,j+1)
    return {mask,warnings}
  }
  function position(i,k){
    return [g.x0+(k%g.w+.5)*g.pitch,g.y0+(Math.floor(k/g.w)+.5)*g.pitch,(i+.5)*g.layer]
  }
  function preview(i){
    const prev=section(i-1).mask,{mask,warnings}=section(i)
    // Keep material identity for picking, including the edge and island colors.
    const roles=mask.slice()
    let count=0,ignored=0
    if(i)regions.find(mask,prev,false,(point,cells)=>{
      if(supported&&roles[point]===1&&supported(position(i,point),area(point,cells).runs,g.pitch,g.layer))return
      if(roles[point]===1&&transient(parts[0],i,cells,point,limit)){ignored++;return}
      count++
      for(const k of cells)mask[k]=3
    })
    const colors=[0,0xfffafafa,0xffecd999,0xff5248ff,0xff6dff54]
    const buf=new Uint32Array(mask.length)
    for(let k=0;k<mask.length;k++){
      if(mask[k])buf[k]=colors[mask[k]!==3&&(!mask[k-1]||!mask[k+1]||!mask[k-g.w]||!mask[k+g.w])?4:mask[k]]
    }
    return {pixels:new Uint8Array(buf.buffer),roles,warnings,count,ignored}
  }
  // Retain the actual footprint, not just a distance from its centroid.
  // Store horizontal runs in pixels relative to the representative point.
  function area(point,cells){
    const runs=[],extent=[-1,-1,-1,-1,-1,-1,-1,-1],edge=[]
    const cx=point%g.w,cy=Math.floor(point/g.w)
    let last=-2
    cells.sort()
    for(const k of cells){
      const x=k%g.w-cx,y=Math.floor(k/g.w)-cy
      if(k===last+1)runs[runs.length-1]=x
      else runs.push(y,x,x)
      last=k
      const scores=[x,-x,y,-y,x+y,x-y,y-x,-x-y]
      for(let i=0;i<8;i++)if(scores[i]>extent[i]){extent[i]=scores[i];edge[i]=k}
    }
    const samples=[...new Set(edge)].filter(k=>k!==point).map(k=>[k%g.w-cx,Math.floor(k/g.w)-cy])
    return {runs,samples}
  }
  function scan(progress=()=>{},inspect=null,onIgnore=null,measure=null){
    let ignored=0
    let previous=section(0),warnings=previous.warnings,items=[],areas=[],total=0
    measure?.(0,previous.mask)
    for(let i=1;i<g.n;i++){
      const cur=section(i)
      measure?.(i,cur.mask)
      warnings+=cur.warnings
      if(cur.mask.indexOf(1)>=0||cur.mask.indexOf(2)>=0){
        regions.find(cur.mask,previous.mask,false,(pt,cells)=>{
          if(cur.mask[pt]===1&&transient(parts[0],i,cells,pt,limit)){
            ignored++
            if(onIgnore)onIgnore(i,cells)
            return
          }
          total++
          if(items.length<3000){
            items.push(position(i,pt));areas.push(area(pt,cells))
          }
        })
        if(inspect)inspect(i,cur.mask,previous.mask,position)
      }
      previous=cur
      if(i%25===0)progress(i/g.n)
    }
    return {items,areas,pitch:g.pitch,total,warnings,ignored}
  }
  return {scan,preview,section}
}
