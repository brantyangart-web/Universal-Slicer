const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-mesh-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/mesh'),save=path.join(tmp,'test.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')?'./release/'+require('./package.json').version+'/Universal Slicer/resources/app':'./dist/main.cjs')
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

 const job=initPlate(newJob('Pivot.stl',triangles(new BoxGeometry(20,18,16)),4))
 async function load(projectJob){
  const data=Buffer.from(project(projectJob)).toString('base64')
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Area.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
  await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("'+projectJob.name+'")')
  await pick('[data-tab=support]');await click('frame');await wait(350)
 }

 const {ConeGeometry}=await import('three')
 const raw=triangles(new ConeGeometry(6,12,32).rotateX(-Math.PI/2).translate(0,0,11))
 const bench=initPlate(newJob('Point.stl',raw,5))
 const {switchPlateProcess}=await import('./processes.mjs')
 switchPlateProcess(bench,'FDM')
 await load(bench)
 await pick('[data-tab=support]');await pick('[data-page=auto]')

 await click('auto')
 const f=await saved()
 assert(f.forest?.tips.length)
 await click('Resin');await click('auto')
 const r=await saved()
 assert(r.posts.length)
 assert.deepEqual(r.parts[0].other.config.forest,f.forest)
 await click('clear')
 const noResin=await saved()
 assert.equal(noResin.posts.length,0)
 assert.deepEqual(noResin.parts[0].other.config.forest,f.forest)
 await click('FDM')
 assert.deepEqual((await saved()).forest,f.forest)
 await click('Resin')
 await click('auto')
 const resin=(await saved()).posts
 await click('FDM');await click('clear')
 const noFdm=await saved()
 assert(!noFdm.forest)
 assert.deepEqual(noFdm.parts[0].other.posts,resin)
 await click('Resin')
 assert.deepEqual((await saved()).posts,resin)
 console.log('Clear either profile, switch back, save and reopen independent layouts passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
