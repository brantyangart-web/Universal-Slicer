const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-brand-'))
app.setPath('userData',dir)
const base=path.resolve('release',require('./package.json').version,'Universal Slicer')
const packaged=process.argv.includes('--release')
require(packaged?path.join(base,'resources/app'):'./dist/main.cjs')
app.whenReady().then(async()=>{
 const host=BrowserWindow.getAllWindows()[0],web=host.webContents
 web.setBackgroundThrottling(false)
 await new Promise(r=>web.once('did-finish-load',r))
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 for(const width of [1440,965]){
  host.setSize(width,850)
  await wait(420)
  const sizes=await web.executeJavaScript(`(()=>{
   const q=s=>document.querySelector(s)
   const rect=s=>q(s).getBoundingClientRect()
   return [innerWidth,rect('#export').right,q('.brand img').naturalWidth,rect('.brand').right,rect('#open').left]
  })()`)
  console.log(sizes)
  assert(sizes[2]===128&&sizes[3]<=sizes[4])
  const shot=await web.capturePage({x:0,y:0,width:sizes[0],height:64})
  fs.writeFileSync('.bench/header-'+width+'.png',shot.toPNG())
  assert(sizes[1]<=sizes[0])
 }
 if(packaged){
  const exe=path.join(base,'Universal Slicer.exe')
  for(const size of ['small','normal','large']){
   const icon=await app.getFileIcon(exe,{size})
   assert(!icon.isEmpty())
   fs.writeFileSync('.bench/win-'+size+'.png',icon.toPNG())
  }
 }
 app.exit(0)
}).catch(e=>{console.error(e.message);app.exit(1)})
setTimeout(()=>app.exit(1),20000)
