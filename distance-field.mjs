// Squared Euclidean distance to the nearest exterior voxel. Three linear
// passes of the lower envelope of parabolas avoid a BVH query per voxel.
export function distances(field,n){
 const len=Math.max(...n),v=new Int32Array(len),cuts=new Float64Array(len+1),f=new Float32Array(len)
 const stride=[1,n[0],n[0]*n[1]]
 for(let axis=0;axis<(n[2]===1?2:3);axis++){
  const a=(axis+1)%3,b=(axis+2)%3,d=stride[axis],m=n[axis]
  for(let y=0;y<n[a];y++)for(let z=0;z<n[b];z++){
   const start=y*stride[a]+z*stride[b]
   let k=0
   v[0]=0;cuts[0]=-Infinity;cuts[1]=Infinity;f[0]=field[start]
   for(let q=1;q<m;q++){
    f[q]=field[start+q*d]
    let s
    while(true){
     const p=v[k]
     s=(f[q]-f[p]+q*q-p*p)/(2*(q-p))
     if(s>cuts[k])break
     k--
    }
    v[++k]=q;cuts[k]=s;cuts[k+1]=Infinity
   }
   k=0
   for(let q=0;q<m;q++){
    while(cuts[k+1]<q)k++
    field[start+d*q]=f[v[k]]+(q-v[k])**2
   }
  }
 }
}
