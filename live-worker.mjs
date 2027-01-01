import {liveSession,compare} from './agent-pass.mjs'
let session
self.onmessage=({data:{start,name,input}})=>{
 try{
  if(start)session=liveSession(start.job,start.raw,start.info)
  let result,preview,original
  if(name==='inspect_supports')result=session.inspect(input)
  else if(name==='probe_surface')result=session.probe(input)
  else if(name==='capture_view'){
   preview=session.preview(input.candidate??0)
   result={candidate:input.candidate??0}
  }else{
   if(name==='propose_supports')result=session.propose(input)
   else if(name==='show_candidate'&&Number.isSafeInteger(input.candidate)&&input.candidate>0)result={candidate:input.candidate}
   else throw Error('Choose an evaluated proposal.')
   original=session.preview(0)
   preview=session.preview(result.candidate)
   result.vsOriginal=compare(original.score,preview.score)
   result.status='Preview only. The user must accept in Universal Slicer.'
  }
  postMessage({result,preview,original})
 }catch(e){postMessage({error:e.message})}
}
