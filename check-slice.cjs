// The renderer can request one temporary, offline geometry slice. No
// command, output path, profile or printer address comes from the project.
const {execFile}=require('node:child_process')
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
const exe='C:\\Program Files\\Bambu Studio\\bambu-studio.exe'
async function checkSlice(file,layer,signal){
 if(!(file instanceof ArrayBuffer)||file.byteLength<134||file.byteLength>250000084||
   84+50*new DataView(file).getUint32(80,true)!==file.byteLength||![.08,.1].includes(layer))
  throw Error('Invalid test geometry or layer height.')
 await fs.access(exe).catch(()=>{throw Error('Bambu Studio was not found in Program Files.')})
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'slicer-check-'))
 try{
  await fs.writeFile(path.join(tmp,'plate.stl'),new Uint8Array(file))
  if(signal.aborted)throw Error('Cancelled')
  await new Promise((resolve,reject)=>{
   const child=execFile(exe,['--arrange','0','--orient','0','--slice','0','--layer-height',String(layer),'--outputdir','.','plate.stl'],
    {cwd:tmp,windowsHide:true,timeout:240000},error=>{
     if(!error)resolve()
     else reject(Error(signal.aborted?'Cancelled':'Bambu Studio could not slice the test plate.'))
    })
   const close=()=>child.kill()
   signal.addEventListener('abort',close,{once:true})
   child.once('close',()=>signal.removeEventListener('abort',close))
  }).catch(async e=>{
   if(!signal.aborted){
    const data=await fs.readFile(path.join(tmp,'result.json'),'utf8').then(JSON.parse).catch(()=>null)
    const empty=/empty layer between ([\d.]+) and (\d+(?:\.\d+)?)/i.exec(data?.sliced_plates?.[0]?.warning_message||'')
    if(empty)throw Error('Empty layer at '+empty[1]+'–'+empty[2]+' mm. Check thin details or try a different angle.')
   }
   throw e
  })
  const r=JSON.parse(await fs.readFile(path.join(tmp,'result.json'),'utf8'))
  const code=path.join(tmp,'plate_1.gcode')
  if(r.return_code!==0||Math.abs(r.layer_height-layer)>.00001||r.sliced_plates?.length!==1||(await fs.stat(code)).size>140000000)
   throw Error('Unsupported test slice.')
  return {result:r,bytes:new Uint8Array(await fs.readFile(code)),warning:!!r.sliced_plates[0].warning_message}
 }finally{
  await fs.rm(tmp,{force:true,recursive:true,maxRetries:3,retryDelay:150})
 }
}
module.exports={checkSlice}
