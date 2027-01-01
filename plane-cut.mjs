import {clean,join} from './geometry.mjs'
import {Vector3} from 'three'

const failed=()=>{throw Error('Cut outline is open or ambiguous. Move the plane, try Make manifold or uncheck Seal cut faces.')}

// A defect elsewhere on the surface does not necessarily reach this plane.
// Accept only closed directed contours. Verify that every added cap edge
// cancels the cut boundary or an internal edge in the triangulation.
function capRings(M,n,edges){
 const next=new Map(),points=new Map()
 for(const [a,b] of edges){
  const u=a.join(),v=b.join()
  if(u===v)continue
  if(next.has(u))failed()
  next.set(u,v);points.set(u,a)
 }
 if(!next.size)return
 const normal=new Vector3(...n)
 const u=new Vector3(...(Math.abs(n[0])<.8?[1,0,0]:[0,1,0])).cross(normal).normalize()
 const v=normal.clone().cross(u),all=[],paths=[],balance=new Map()
 function edge(a,b){
  const k=Math.min(a,b)*2**26+Math.max(a,b)
  const sum=(balance.get(k)||0)+(a<b?1:-1)
  if(sum)balance.set(k,sum)
  else balance.delete(k)
 }
 while(next.size){
  const start=next.keys().next().value,first=all.length,loop=[]
  let k=start
  do{
   if(!next.has(k))failed()
   const p=points.get(k),point=new Vector3(...p)
   loop.push([u.dot(point),v.dot(point)])
   all.push(p)
   const last=k;k=next.get(k);next.delete(last)
  }while(k!==start)
  if(loop.length<3)failed()
  for(let j=first;j<all.length;j++)edge(j===first?all.length-1:j-1,j)
  paths.push(loop)
 }
 const faces=M.triangulate(paths,0,false),cap=new Float32Array(faces.length*9)
 let i=0
 for(const [a,b,c] of faces){
  const x=new Vector3(...all[b]).sub(new Vector3(...all[a]))
  const y=new Vector3(...all[c]).sub(new Vector3(...all[a]))
  if(!(x.cross(y).dot(normal)>0))failed()
  edge(b,a);edge(c,b);edge(a,c)
  for(const k of [a,b,c]){cap.set(all[k],i);i+=3}
 }
 if(balance.size)failed()
 return cap
}
// Clip against both half spaces without requiring closed inputs. Interpolate
// crossing edges in a consistent order so adjacent triangles agree exactly.
export function openCut(raw,{normal:n,offset,innerFaces=0},M){
 const innerStart=raw.length-innerFaces*9,splitAt=[0,0]
 const edges=[]
 // Most faces lie entirely on one side. Count first so a large STL
 // needs just the two output buffers, without growing JS number arrays.
 const counts=[0,0],at=[0,0]
 const distance=i=>raw[i]*n[0]+raw[i+1]*n[1]+raw[i+2]*n[2]-offset
 for(let i=0;i<raw.length;i+=9){
  const a=distance(i),b=distance(i+3),c=distance(i+6)
  if(Math.max(a,b,c)<=0)counts[0]+=9
  else if(Math.min(a,b,c)>=0)counts[1]+=9
  else {counts[0]+=18;counts[1]+=18}
 }
 const out=counts.map(n=>new Float32Array(n))
 const dot=p=>p[0]*n[0]+p[1]*n[1]+p[2]*n[2]-offset
 for(let i=0;i<raw.length;i+=9){
  if(i===innerStart){splitAt[0]=at[0];splitAt[1]=at[1]}
  const p=[0,3,6].map(k=>raw.subarray(i+k,i+k+3)),ds=p.map(dot)
  const lo=Math.min(...ds),hi=Math.max(...ds)
  if(M&&ds.filter(d=>d===0).length>=2)failed()
  if(lo>=0||hi<=0){
   const h=hi<=0?0:1
   out[h].set(raw.subarray(i,i+9),at[h]);at[h]+=9
   continue
  }
  const sides=[[],[]],rim=new Set()
  for(let k=0;k<3;k++){
   const j=(k+1)%3
   if(M&&ds[k]===0)rim.add(p[k])
   if(ds[k]<=0)sides[0].push(p[k])
   if(ds[k]>=0)sides[1].push(p[k])
   if(ds[k]*ds[j]<0){
    const [a,b]=ds[k]<0?[k,j]:[j,k],t=ds[a]/(ds[a]-ds[b])
    const q=p[a].map((x,h)=>x+t*(p[b][h]-x))
    if(M)rim.add(q)
    sides[0].push(q);sides[1].push(q)
   }
  }
  if(M){
   const side=sides[0]
   for(let k=0;k<side.length;k++){
    const a=side[k],b=side[(k+1)%side.length]
    if(rim.has(a)&&rim.has(b))edges.push([b,a])
   }
  }
  sides.forEach((v,h)=>{
   for(let k=2;k<v.length;k++)for(const q of [v[0],v[k-1],v[k]]){
    out[h].set(q,at[h]);at[h]+=3
   }
  })
 }
 if(out.some(a=>!a.length))throw Error('Choose a cut inside the model.')
 const pieces=out.map((a,h)=>({raw:clean(a.subarray(0,at[h]))}))
 if(innerFaces)pieces.forEach((piece,i)=>piece.innerRange=[splitAt[i],piece.raw.length])
 if(M){
  const cap=capRings(M,n,edges)
  if(cap){
   pieces[0].raw=join([pieces[0].raw,cap])
   for(let i=0;i<cap.length;i+=9)for(let j=i;j<i+3;j++){
    const v=cap[j];cap[j]=cap[j+3];cap[j+3]=v
   }
   pieces[1].raw=join([pieces[1].raw,cap])
  }
  for(const p of pieces)p.localSeal=true
 }
 return pieces
}
