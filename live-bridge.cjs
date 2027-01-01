// Only the opted-in window advertises a random local pipe under this user's profile.
// Each connection handles one bounded request. No HTTP server or filesystem tools.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net')
const {randomUUID}=require('node:crypto')
const directory=path.join(os.homedir(),'.universal-slicer')
const filename=path.join(directory,'live.json')
function address(key){
 if(!/^[0-9a-f-]{36}$/.test(key))throw Error('Invalid slicer connection')
 return process.platform==='win32'?'\\\\.\\pipe\\UniversalSlicer-'+key:path.join(os.tmpdir(),'us-'+key)
}
function read(){
 try{return JSON.parse(fs.readFileSync(filename,'utf8'))}catch{return null}
}
function request(payload){
 const key=read()?.key
 if(!key)throw Error('Open Universal Slicer and enable MCP in the toolbar.')
 return new Promise((resolve,reject)=>{
  const sock=net.connect(address(key)).setEncoding('utf8')
  let data=''
  const fail=()=>{sock.destroy();reject(Error('Slicer disconnected. Enable MCP and inspect again.'))}
  sock.setTimeout(185000,fail)
  sock.on('error',fail)
  sock.on('connect',()=>sock.write(JSON.stringify({...payload,key})+'\n'))
  sock.on('data',s=>{
   data+=s
   if(data.length>16000000)return fail()
   if(!data.includes('\n'))return
   sock.end()
   try{
    const msg=JSON.parse(data)
    if(msg.error)reject(Error(msg.error))
    else resolve(msg.result)
   }catch{fail()}
  })
  sock.on('close',()=>{if(!data.includes('\n'))fail()})
 })
}
function install(w,ipcMain){
 let server,key,opening=false
 const waiting=new Map(),sockets=new Set()
 const local=e=>!w.isDestroyed()&&e.sender===w.webContents&&e.senderFrame===w.webContents.mainFrame
 function stop(){
  if(!server)return
  for(const sock of sockets)sock.destroy()
  server.close();server=null;waiting.clear()
  if(read()?.key===key)try{fs.unlinkSync(filename)}catch{}
 }
 function incoming(sock){
  if(sockets.size>6)return sock.destroy()
  sockets.add(sock)
  let data='',id
  sock.setTimeout(5000,()=>sock.destroy())
  sock.on('error',()=>sock.destroy())
  sock.on('close',()=>{sockets.delete(sock);waiting.delete(id)})
  sock.setEncoding('utf8').on('data',s=>{
   data+=s
   if(id||data.length>65536)return sock.destroy()
   if(!data.includes('\n'))return
   try{
    const m=JSON.parse(data)
    if(m.key!==key||!['inspect_supports','probe_surface','propose_supports','show_candidate','capture_view'].includes(m.name)||typeof m.client!=='string'||!m.input||typeof m.input!=='object'||Array.isArray(m.input))return sock.destroy()
    id=randomUUID()
    waiting.set(id,sock);sock.setTimeout(180000)
    w.webContents.send('agent-call',{id,name:m.name,input:m.input,client:m.client})
   }catch{sock.destroy()}
  })
 }
 ipcMain.on('agent-answer',(e,{id,result,error})=>{
  if(!local(e))return
  const sock=waiting.get(id)
  if(sock){waiting.delete(id);sock.end(JSON.stringify({result,error})+'\n')}
 })
 const installed=path.join(process.env.ProgramFiles||'','nodejs','node.exe')
 const command=path.isAbsolute(installed)&&fs.existsSync(installed)?installed:'node'
 const launcher=path.resolve(__dirname,'../../../Agent/slicer-live.cjs')
 ipcMain.handle('agent-info',e=>{
  if(local(e))return {command,launcher:fs.existsSync(launcher)?launcher:path.join(__dirname,'slicer-live.cjs'),enabled:!!server}
 })
 ipcMain.handle('agent-enable',async(e,on)=>{
  if(!local(e)||opening)return false
  if(!on){stop();return false}
  if(server)return true
  opening=true
  try{
   fs.mkdirSync(directory,{recursive:true,mode:0o700})
   const prior=read()
   if(prior){
    let running=true
    try{process.kill(prior.pid,0)}catch(err){running=err.code!=='ESRCH'}
    if(running&&prior.pid!==process.pid)throw Error('Disable MCP in the other slicer window first.')
    if(read()?.key===prior.key)fs.unlinkSync(filename)
   }
   key=randomUUID()
   server=net.createServer(incoming)
   await new Promise((resolve,reject)=>server.once('error',reject).listen(address(key),resolve))
   if(w.isDestroyed())throw Error('Window closed')
   fs.writeFileSync(filename,JSON.stringify({pid:process.pid,key}),{flag:'wx',mode:0o600})
   return true
  }catch(err){stop();throw err}finally{opening=false}
 })
 w.webContents.on('did-start-loading',stop)
 w.webContents.on('render-process-gone',stop)
 w.on('closed',stop)
}
module.exports={request,install}
