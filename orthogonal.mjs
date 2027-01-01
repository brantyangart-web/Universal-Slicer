// Broken X scanlines have an unmatched winding at the far boundary.
// Resolve these rows using independent Y crossings of the same triangles.
// If both directions are broken retain the original fallback and warning.
export function fixRows(s,index,z,rows,out,role){
 const {raw,g:{x0,y0,w,h,pitch}}=s
 const {d,sum,lo,hi}=s.columns??={d:new Int32Array(w*h),sum:new Int32Array(w),lo:new Int32Array(w),hi:new Int32Array(w)}
 sum.fill(0);lo.fill(h);hi.fill(-1)
 for(const k of s.bins[index>>4]){
  const ab=raw[k+2]>z,bc=raw[k+5]>z,ca=raw[k+8]>z
  if(ab===bc&&bc===ca)continue
  const i=bc===ca?k:ab===ca?k+3:k+6
  const j=i===k+6?k:i+3,l=j===k+6?k:j+3
  const t=(z-raw[i+2])/(raw[j+2]-raw[i+2]),u=(z-raw[i+2])/(raw[l+2]-raw[i+2])
  const ax=(raw[i]+t*(raw[j]-raw[i])-x0)/pitch-.5,bx=(raw[i]+u*(raw[l]-raw[i])-x0)/pitch-.5
  const ay=(raw[i+1]+t*(raw[j+1]-raw[i+1])-y0)/pitch-.5,by=(raw[i+1]+u*(raw[l+1]-raw[i+1])-y0)/pitch-.5
  const left=Math.ceil(Math.min(ax,bx)-1e-7),right=Math.ceil(Math.max(ax,bx)-1e-7)
  if(left===right)continue
  const sign=(bx>ax?1:-1)*(raw[j+2]>z?-1:1),slope=(by-ay)/(bx-ax)
  for(let x=left;x<right;x++){
   const y=Math.ceil(ay+(x-ax)*slope-1e-7)
   d[x*h+y]+=sign;sum[x]+=sign
   lo[x]=Math.min(lo[x],y);hi[x]=Math.max(hi[x],y)
  }
 }
 for(let x=0;x<w;x++){
  const start=lo[x],end=hi[x],base=x*h
  if(!sum[x]){
   let count=0,i=start
   for(const y of rows){
    for(;i<=y&&i<=end;i++)count+=d[base+i]
    out[y*w+x]=count?role:0
   }
  }
  if(start<=end)d.fill(0,base+start,base+end+1)
 }
}
