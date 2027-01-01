export function applyDecimation(raw,indices){
 const out=new Float32Array(indices.length*3)
 for(let i=0;i<indices.length;i++){
  const a=3*indices[i],b=i*3
  out[b]=raw[a];out[b+1]=raw[a+1];out[b+2]=raw[a+2]
 }
 return out
}
