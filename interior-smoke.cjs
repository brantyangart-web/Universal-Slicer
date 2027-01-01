const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-mesh-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/mesh'),save=path.join(tmp,'test.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')?'./release/Universal Slicer/resources/app':'./dist/main.cjs')
app.whenReady().then(async()=>{
 const host=BrowserWindow.getAllWindows()[0],web=host.webContents
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error'||e.level==='warning')console.log(e.message.slice(0,260))})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<500;k++){if(await js(s))return;await wait(90)}
  throw Error(s+' · '+await js('document.querySelector("#notice").textContent'))}
 const pick=async sel=>js('document.querySelector('+JSON.stringify(sel)+').click()')
 const click=async id=>{await pick('#'+id);await wait(75);await until('document.querySelector("#busy").hidden')}
 const shot=async name=>{await wait(300);await web.capturePage();await wait(320)
  fs.writeFileSync(path.join(folder,name+'.png'),(await web.capturePage()).resize({width:1120}).toPNG())}
 const val=(id,value)=>js(`(()=>{const el=document.getElementById('${id}');el.value=${value};el.dispatchEvent(new Event('change'));})()`)
 await new Promise(r=>web.once('did-finish-load',r))
 const {BoxGeometry}=await import('three')
 const {initPlate}=await import('./plate.mjs')
 const {triangles,newJob,join,openProject,project}=await import('./geometry.mjs')
 const saved=async()=>{await click('save');return openProject(new Uint8Array(fs.readFileSync(save)).buffer)}

 const {ray,makePost,index}=await import('./geometry.mjs')
 const {processMesh}=await import('./mesh-process.mjs')
 const raw=triangles(new BoxGeometry(12,12,12).translate(0,0,10))
 const shell=await processMesh(raw,'hollow',{wall:1,pitch:.25,chamber:0})
 const hole={point:[0,0,4],normal:[0,0,-1],diameter:2,depth:0}
 const model=await processMesh(shell.raw,'holes',{innerFaces:shell.innerFaces,holes:[hole]})
 const g=index(model.raw),j=initPlate(newJob('Drain test',model.raw,4))
 j.parts[0].shellInfo={wall:1,sealed:0,innerFaces:model.innerFaces}
 for(const x of [3,-3]){
  const anchor=z=>ray(g,[x,0,10],[0,0,z]).point.toArray()
  const p=makePost(j,anchor(1),anchor(-1))
  p.high[0]=p.low[0]=x>0?4.95:-6
  p.owner=0
  j.posts.push(p)
 }
 const data=Buffer.from(project(j)).toString('base64')
 await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Drain.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
 await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("Drain test")')
 await pick('[data-tab=review]');await pick('[data-page=repair]')
 await js('(()=>{const e=document.getElementById("timelineLayer");e.value=200;e.dispatchEvent(new Event("input"))})()')
 await until('document.getElementById("slice").classList.contains("on")')
 const count=()=>js('document.getElementById("removeHits").textContent')
 console.log(await count())
 assert.match(await count(),/\(1\)/)
 await shot('interior-check')
 await click('removeHits')
 assert.match(await count(),/\(0\)/)
 assert.deepEqual((await saved()).posts.map(p=>p.id),[1])
 assert(await js('document.querySelector("[data-tab=review]").classList.contains("on")'))
 await click('undo')
 assert.match(await count(),/\(1\)/)
 console.log('Review kept interior contact, removed only the exterior collision and restored it with Undo')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,700));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},90000)
