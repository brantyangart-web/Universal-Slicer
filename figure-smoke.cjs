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
 const box=(d,x)=>triangles(new BoxGeometry(d,d,d).translate(x,0,10))
 const original=fs.readFileSync(path.join(folder,'figure.uslice'))
 const b64=original.toString('base64')
 for(let i=0;i<b64.length;i+=600000)await js("window.chunks=(window.chunks||[]);window.chunks.push(Uint8Array.fromBase64('"+b64.slice(i,i+600000)+"'));void 0")
 await js("(()=>{const d=new DataTransfer();d.items.add(new File(window.chunks,'Warrior.uslice'));delete window.chunks;document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()")
 await until('document.querySelector("#busy").hidden&&document.querySelector("#name").innerText.includes("Warrior")')
 await pick('[data-tab=prepare]');await pick('[data-page=mesh]');await click('meshTab_hollow');await click('slice')
 await until('document.querySelector("#status").textContent.includes("2D")')
 await wait(220)
 const max=+await js('document.querySelector("#timelineLayer").max')
 async function scrub(n){
  await js('(()=>{const el=document.querySelector("#timelineLayer");el.value='+n+';el.dispatchEvent(new Event("input"))})()')
  await wait(260)
 }
 for(const f of [.3,.45,.55,.65]){
  await scrub(Math.floor(max*f))
  console.log(f,await js('document.querySelector("#status").textContent'))
  await shot('warrior-'+f)
 }
 const stats=await js(`(async()=>{
 const el=document.querySelector('#timelineLayer'),status=document.querySelector('#status'),times=[]
 for(let i=0;i<20;i++){
  const start=performance.now()
  await new Promise(resolve=>{
   const observer=new MutationObserver(()=>{observer.disconnect();resolve()})
   observer.observe(status,{childList:true})
   el.value=Math.round(el.max*.44)+i;el.dispatchEvent(new Event('input'))
  })
  times.push(performance.now()-start)
 }
 return times.sort((a,b)=>a-b)
 })()`)
 console.log('20 visible layer results, median',stats[10],'ms, max',stats[19],'ms')
 await click('shellSlice')
 await pick('[data-tab=support]')
 const surfaceBtn=await js('document.querySelector("[data-tool=surface]").getBoundingClientRect().toJSON()')
 web.sendInputEvent({type:'mouseMove',x:Math.round(surfaceBtn.x+12),y:Math.round(surfaceBtn.y+10)})
 await until('!document.querySelector("#toolDemo").hidden')
 await wait(2420);await shot('warrior-tools')
 web.sendInputEvent({type:'mouseMove',x:210,y:230})
 await pick('[data-page=trace]');await click('traceNow')
 await until('document.getElementById("traceCount").getAttribute("aria-busy")==="false"')
 console.log('Warrior rim and fill',await js('document.querySelector("#traceCount").innerText'))
 await shot('warrior-overhangs')
 await click('traceCancel')
 await pick('[data-tab=prepare]');await pick('[data-page=layout]')
 await click('frame')
 await shot('warrior-prepare')
 console.log('Finished figure')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,780));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},180000)
