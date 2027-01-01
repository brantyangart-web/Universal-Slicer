import {MeshoptSimplifier as simplify} from 'meshoptimizer/simplifier'

// Index shared STL vertices once. The simplifier only removes vertices,
// so every preview triangle can refer to the exact source positions.
export async function prepareDecimation(raw,progress=()=>{}){
 await simplify.ready
 const faces=raw.length/9
 if(!Number.isInteger(faces)||faces<5)throw Error('Too few faces to decimate.')
 const indices=simplify.generatePositionRemap(raw,3)
 const [map,count]=simplify.compactMesh(indices)
 const vertices=new Float32Array(count*3),source=new Uint32Array(count)
 for(let i=0;i<map.length;i++){
  const k=map[i]
  if(k>=count)continue
  source[k]=i
  for(let a=0;a<3;a++)vertices[3*k+a]=raw[3*i+a]
 }
 const levels=[indices]
 const reduce=(from,n)=>simplify.simplify(from,vertices,3,n*3,Infinity,['LockBorder','PreserveFolds'])[0]
 progress(.15)
 // Fixed levels keep the result independent of slider history. Always
 // reduce from the nearest denser level, never from the last preview.
 for(const [i,ratio] of [.6,.3,.12,.05].entries()){
  const prev=levels.at(-1)
  if(prev.length<150000)break
  const out=reduce(prev,Math.round(faces*ratio))
  if(out.length===prev.length)break
  levels.push(out);progress(.25+.2*i)
 }
 progress(1)
 return {faces,vertices:count,levels:levels.length,preview(percent){
  if(!Number.isFinite(percent)||percent<.1||percent>100)throw Error('Keep 0.1 to 100 percent of triangles.')
  const target=Math.max(4,Math.round(faces*percent/100))
  if(target>=faces)return {indices:Uint32Array.from({length:indices.length},(_,i)=>i),target,faces,percent}
  let base=indices
  for(const level of levels)if(level.length>=target*3||Math.abs(level.length-target*3)<=Math.max(6,target*.0003))base=level
  const reduced=base.length>target*3?reduce(base,target):base
  const out=new Uint32Array(reduced.length)
  for(let i=0;i<out.length;i++)out[i]=source[reduced[i]]
  return {indices:out,target,faces:out.length/3,percent}
 }}
}
