const {app,BrowserWindow,dialog,ipcMain,Menu,shell}=require('electron')
const path=require('node:path'),fs=require('node:fs/promises')
app.setName('Universal Slicer')
function filename(name){
 return path.basename(name).replace(/\.(stl|obj|uslice)$/i,'').replace(/[^\p{L}\d ._-]/gu,'_').slice(0,128).replace(/[ .]+$/,'')||'Print'
}
async function finishExport(w,zh,openFolder,dir,summary){
 if(openFolder===true){
  // Only open the directory chosen in the native save/folder dialog.
  let error
  try{error=await shell.openPath(dir)}catch(e){error=e.message}
  if(error)await dialog.showMessageBox(w,{type:'warning',message:zh?'STL 已保存，但无法打开文件夹。':'STL saved, but the folder could not be opened.',detail:dir+'\n'+error})
 }
 return summary
}
async function saveParts(w,zh,groups,files,overwrite,openFolder){
 if(!Array.isArray(groups)||!groups.length||groups.some(g=>!g||typeof g.name!=='string'||typeof g.pair!=='boolean'||g.number!==undefined&&(!Number.isSafeInteger(g.number)||g.number<1))||
  groups.reduce((n,g)=>n+(g.pair?2:1),0)!==files.length)throw Error('Invalid output')
 const {canceled,filePaths}=await dialog.showOpenDialog(w,{
  title:zh?'选择 STL 导出文件夹':'Choose a folder for the STL files',
  properties:['openDirectory','createDirectory']
 })
 if(canceled||!filePaths?.[0])return
 const dir=filePaths[0],used=new Set(overwrite?[]:(await fs.readdir(dir)).map(n=>n.toLowerCase()))
 const names=[]
 for(const [i,g] of groups.entries()){
  const prefix=String(g.number??i+1).padStart(Math.max(2,String(groups.length).length),'0')+'_'+filename(g.name)
  const ends=g.pair?['_model.stl','_supports.stl']:['.stl']
  let key=prefix,k=1
  while(ends.some(end=>used.has((key+end).toLowerCase())))key=prefix+'_'+(++k)
  for(const end of ends){names.push(key+end);used.add((key+end).toLowerCase())}
 }
 // Exclusive creates also protect files added after the directory listing.
 for(const [i,name] of names.entries())await fs.writeFile(path.join(dir,name),new Uint8Array(files[i]),{flag:overwrite?'w':'wx'})
 return finishExport(w,zh,openFolder,dir,names.length+' STL · '+dir)
}
app.whenReady().then(()=>{
 Menu.setApplicationMenu(null)
 const w=new BrowserWindow({icon:path.join(__dirname,'universal-slicer.png'),show:app.isPackaged||!process.argv.includes('--test-window'),width:1440,height:944,minWidth:965,minHeight:685,backgroundColor:'#121016',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.cjs')}})
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',e=>e.preventDefault())
 require('./live-bridge.cjs').install(w,ipcMain)
 let probe
 const {checkSlice}=require('./check-slice.cjs')
 ipcMain.handle('pathCheck',async(event,{file,layer})=>{
  if(event.sender!==w.webContents||probe)return {error:'Test slice unavailable.'}
  probe=new AbortController()
  try{
   const {bytes,warning}=await checkSlice(file,layer,probe.signal)
   return probe.signal.aborted?{error:'Cancelled'}:{bytes,warning}
  }catch(e){return {error:e.message}}
  finally{probe=null}
 })
 ipcMain.on('stopCheck',e=>{if(e.sender===w.webContents)probe?.abort()})
 w.on('closed',()=>probe?.abort())
 let zh=false
 ipcMain.on('language',(e,lang)=>{if(e.sender===w.webContents)zh=lang==='zh-CN'})
 w.webContents.on('will-prevent-unload',e=>{
  if(dialog.showMessageBoxSync(w,{message:zh?'不保存项目并关闭吗？':'Close without saving your project?',buttons:zh?['继续编辑','放弃更改']:['Keep working','Discard changes'],cancelId:0})===1)e.preventDefault()
 })
 // A small preference file shared by releases in this Windows account.
 // Complete the write before acknowledging a change, even on immediate exit.
 const prefs=path.join(app.getPath('userData'),'printer-defaults.json')
 const disk=require('node:fs')
 ipcMain.on('printer-defaults',(event,choice)=>{
  const fail=()=>{event.returnValue=null}
  if(event.sender!==w.webContents)return fail()
  let data={}
  try{
   const saved=JSON.parse(disk.readFileSync(prefs,'utf8'))
   if(saved&&typeof saved==='object'&&!Array.isArray(saved))data=saved
  }catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))return fail()}
  if(choice){
   const {mode,printer,customVolume,layer,nozzle,gap,tip,contactType,contactPresets}=choice
   if(!['Resin','FDM'].includes(mode)||typeof printer!=='string'||printer.length>150)return fail()
   data.mode=mode
   data[mode]={...data[mode],printer}
   if(customVolume!==undefined)data[mode].customVolume=customVolume
   if(layer!==undefined)Object.assign(data[mode],{layer,nozzle,gap,tip,contactType,contactPresets})
   const tmp=prefs+'.'+process.pid+'.tmp'
   try{
    disk.writeFileSync(tmp,JSON.stringify(data,null,2))
    disk.renameSync(tmp,prefs)
   }catch{
    try{disk.unlinkSync(tmp)}catch{}
    return fail()
   }
  }
  event.returnValue=data
 })
 let projectPath=''
 ipcMain.handle('project-file',(event,file)=>{
  if(event.sender!==w.webContents||file&&path.extname(file).toLowerCase()!=='.uslice')throw Error('Invalid project')
  projectPath=file
 })
 ipcMain.handle('save',async(event,{name,kind,files,groups,saveAs,openFolder,overwrite=true})=>{
  if(event.sender!==w.webContents||!['uslice','stl','3mf'].includes(kind)||!Array.isArray(files)||!files.length||!files.every(f=>f instanceof ArrayBuffer))throw Error('Invalid output')
  if(groups&&kind==='stl')return saveParts(w,zh,groups,files,overwrite,openFolder)
  if(files.length>(kind==='stl'?2:1))throw Error('Invalid output')
  const pair=files.length===2
  const stem=filename(name)
  const project=kind==='uslice'
  const {filePath}=project&&projectPath&&!saveAs?{filePath:projectPath}:await dialog.showSaveDialog(w,{title:zh?(project?'保存项目':'导出 '+kind.toUpperCase()):undefined,defaultPath:project&&projectPath?projectPath.replace(/\.uslice$/i,' copy.uslice'):stem+(pair?'_model':'')+'.'+kind,filters:[{name:kind.toUpperCase(),extensions:[kind]}]})
  if(!filePath)return
  if(path.extname(filePath).toLowerCase()!=='.'+kind)throw Error('Expected .'+kind)
  if(project){
   // Finish the copy before replacing a working project.
   const tmp=filePath+'.'+require('node:crypto').randomUUID()+'.tmp'
   try{
    await fs.writeFile(tmp,new Uint8Array(files[0]),{flag:'wx'})
    await fs.rename(tmp,filePath)
   }finally{await fs.unlink(tmp).catch(()=>{})}
   projectPath=filePath
   return path.basename(filePath)
  }
  let paths=[filePath]
  if(pair){
   paths.push(filePath.replace(/(_model)?\.stl$/i,'_supports.stl'))
   if(paths[1].toLowerCase()===filePath.toLowerCase())throw Error('Choose a model filename.')
  }
  if(!overwrite){
   const used=new Set((await fs.readdir(path.dirname(filePath))).map(n=>n.toLowerCase()))
   const original=paths
   for(let n=2;paths.some(p=>used.has(path.basename(p).toLowerCase()));n++)
    paths=original.map(p=>kind==='3mf'?p.slice(0,-4)+'_'+n+'.3mf':p.replace(/(_model|_supports)?\.stl$/i,(_,end)=>'_'+n+(end||'')+'.stl'))
  }
  for(let i=0;i<paths.length;i++)await fs.writeFile(paths[i],new Uint8Array(files[i]),{flag:overwrite?'w':'wx'})
  return finishExport(w,zh,openFolder,path.dirname(filePath),paths.map(p=>path.basename(p)).join(' + '))
 })
 w.loadFile(path.join(__dirname,'index.html'))
})
app.on('window-all-closed',()=>app.quit())
