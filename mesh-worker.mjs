import {splitMesh} from './split.mjs'
import {analyzeThin} from './thin.mjs'
import {processMesh,prepareHollow} from './mesh-process.mjs'
import wasm from 'manifold-3d/manifold.wasm'
import {prepareDecimation} from './decimate.mjs'
let hollow,decimator
self.onmessage=async({data:{raw,op,options}})=>{
 try{
  const progress=progress=>postMessage({progress})
  let result
  if(op==='split'){
   result=await splitMesh(raw,options,progress,wasm)
   postMessage({result},result.flatMap(p=>[p.raw.buffer,...(p.alternateRaw?[p.alternateRaw.buffer]:[])]))
   return
  }
  if(op==='thin'){
   result=await analyzeThin(raw,options,progress)
   postMessage({result},Object.values(result).filter(ArrayBuffer.isView).map(a=>a.buffer))
   return
  }
  if(op==='decimate'){
   if(raw)decimator=await prepareDecimation(raw,progress)
   result=decimator.preview(options.percent)
   postMessage({result},[result.indices.buffer])
   return
  }
  if(op==='chambers'){
   hollow=await prepareHollow(raw,options,progress,wasm)
   result=hollow.preview()
  }else if(op==='applyChambers'){
   try{result=hollow.apply(options)}finally{hollow.dispose();hollow=null}
  }else result=await processMesh(raw,op,options,progress,wasm)
  postMessage({result},[result.raw,result.removed,result.plan?.raw].filter(Boolean).map(a=>a.buffer))
 }catch(e){postMessage({error:e.message||'Mesh processing failed.'})}
}

