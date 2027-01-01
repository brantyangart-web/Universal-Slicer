// Analyze deposited lines in the local Bambu Studio test profile. No
// hardware access, machine code execution or modification of source files.
import {join,stl,supports,meshGeometry,vec} from './geometry.mjs'

export function pathInput(raw,j){
 const piece=join([raw,supports(j)])
 const box=meshGeometry(piece).boundingBox
 const center=box.getCenter(vec([0,0,0]))
 if(box.max.x-box.min.x>184||box.max.y-box.min.y>184||box.min.z<-.001||box.min.z>.001)
  throw Error('The test plate needs a grounded layout within 184 × 184 mm.')
 const axis=(k)=>box.min[k]>=-92&&box.max[k]<=92?100:100-center[k]
 const offset=[axis('x'),axis('y')]
 for(let i=0;i<piece.length;i+=3){piece[i]+=offset[0];piece[i+1]+=offset[1]}
 return {file:stl(piece),offset}
}

// Quantize each deposited capsule at 50 microns. Keep an active pixel
// list so small models do not scan the 200 mm plate at every layer.
export function starts(bytes,offset=[100,100],probe=null){
 const code=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes)
 if(!code.includes('use_relative_e_distances = 1')||/^G0?[23] /m.test(code)||/^M82\b/m.test(code)||!code.includes('; CHANGE_LAYER'))
  throw Error('Unsupported toolpath format.')
 const scale=20,w=4096,neighbors=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
 let prev=new Uint8Array(w*w),mask=new Uint8Array(w*w)
 let active=[],prior=[]
 const spots=[],queue=[]
 let x=0,y=0,z=0,feature='',width=.4,layers=0,retractions=0,area=0,started=false
 function finish(){
  if(!started)return
  if(!z)throw Error('Missing layer height.')
  if(layers)for(const k of active){
   if(mask[k]!==1)continue
   let grounded=false,sx=0,sy=0
   queue.length=0;queue.push(k);mask[k]=2
   for(let i=0;i<queue.length;i++){
    const q=queue[i]
    if(prev[q])grounded=true
    sx+=q%w;sy+=q>>>12
    for(const v of neighbors)if(mask[q+v]===1){mask[q+v]=2;queue.push(q+v)}
   }
   if(!grounded){
    const n=queue.length,a=n/(scale*scale)
    const xx=(sx/n-40)/scale-offset[0],yy=(sy/n-40)/scale-offset[1]
    spots.push([z,xx,yy,a]);area+=a
   }
  }
  if(probe)probe(z,mask,prev,active,scale,w)
  layers++
  for(const k of prior)prev[k]=0
  const swap=prev;prev=mask;mask=swap
  const t=prior;prior=active;active=t;active.length=0
 }
 function stroke(x1,y1,x2,y2,d){
  const x0=Math.round(x1*scale)+40,y0=Math.round(y1*scale)+40
  const a=Math.round(x2*scale)+40,b=Math.round(y2*scale)+40
  const dx=a-x0,dy=b-y0,den=dx*dx+dy*dy
  const r=Math.max(1,Math.round((d*scale-1)/2))
  const u0=Math.min(x0,a)-r,u1=Math.max(x0,a)+r,v0=Math.min(y0,b)-r,v1=Math.max(y0,b)+r
  if(!(u0>0&&u1<w-1&&v0>0&&v1<w-1))throw Error('The toolpath is outside the test plate.')
  for(let v=v0;v<=v1;v++){
   // Bound long diagonal runs to a band around their actual centerline.
   const mid=dy?x0+(v-y0)*dx/dy:0,reach=dy?r*(1+Math.abs(dx/dy))+1:w
   const low=Math.max(u0,Math.floor(mid-reach)),high=Math.min(u1,Math.ceil(mid+reach))
   for(let u=low;u<=high;u++){
    const k=v*w+u
    if(mask[k])continue
    const t=den?Math.max(0,Math.min(1,((u-x0)*dx+(v-y0)*dy)/den)):0
    if((u-x0-dx*t)**2+(v-y0-dy*t)**2>r*r+1e-6)continue
    mask[k]=1;active.push(k)
   }
  }
 }
 for(let i=0;i<code.length;){
  let end=code.indexOf('\n',i)
  if(end<0)end=code.length
  const l=code.slice(i,end).trimEnd()
  i=end+1
  if(l.startsWith('; CHANGE_LAYER')){finish();started=true;z=0;continue}
  if(!started)continue
  if(l.startsWith('; Z_HEIGHT:'))z=parseFloat(l.slice(11))
  else if(l.startsWith('; FEATURE:'))feature=l.slice(10).trim()
  else if(l.startsWith('; LINE_WIDTH:'))width=parseFloat(l.slice(13))
  else if(l.startsWith('G0 ')||l.startsWith('G1 ')){
   let a=x,b=y,e=0
   for(const token of l.split(' ')){
    if(token[0]===';')break
    if(token[0]==='X')a=parseFloat(token.slice(1))
    if(token[0]==='Y')b=parseFloat(token.slice(1))
    if(token[0]==='E')e=parseFloat(token.slice(1))
   }
   if(e<0)retractions++
   if(e>0&&feature!=='Skirt'&&(x!==a||y!==b))stroke(x,y,a,b,width>0&&width<=2?width:.4)
   x=a;y=b
  }
 }
 finish()
 if(!layers||!prior.length)throw Error('The test slice contains no usable layers.')
 return {spots,area,layers,retractions}
}
