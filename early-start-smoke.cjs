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
 await val('nozzle',.2);await wait(150)
 assert(await js('document.getElementById("earlyStarts").checked'))
 await click('earlyStarts');await click('auto');await click('frame')
 assert.equal((await saved()).forest.tips.length,1)
 await shot('point-before')
 await click('earlyStarts');await click('auto');await click('frame')
 const j=await saved()
 const extras=j.forest.tips.filter(t=>t.early)
 assert(extras.length>=7)
 assert(extras.some(t=>t.p[2]>j.pose[14]+9))
 assert.equal(j.settings.FDM.gap,1)
 console.log(await js('document.getElementById("backupDelay").textContent'))
 await js('document.getElementById("backupDelay").scrollIntoView({block:"nearest"})')
 await shot('point-after')
 await click('language')
 assert(await js('document.getElementById("earlyCount").textContent.includes("尖端")'))
 await click('rebuildTrees')
 assert.equal((await saved()).forest.tips.filter(t=>t.early).length,extras.length)
 console.log('Automatic early support switch, backup delay, saved points, Chinese and rebuild passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
