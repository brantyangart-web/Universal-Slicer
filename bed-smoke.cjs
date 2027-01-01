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

 await load(job)
 await pick('[data-tab=prepare]');await pick('[data-page=layout]');await click('frame')
 await click('FDM')
 await click('bedFace')
 const point=async(dx,dy)=>{
  const [x,y]=await js('(()=>{const b=document.querySelector("#splitCanvas canvas").getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()')
  for(const type of ['mouseDown','mouseUp'])web.sendInputEvent({type,button:'left',x:x+dx,y:y+dy,clickCount:1})
  await wait(160)
 }
 await point(0,0)

 await shot('bed-face')
 assert(!await js('document.getElementById("confirm").disabled'))
 await click('confirm')
 const {Box3,Shape,ExtrudeGeometry}=await import('three')
 const {world}=await import('./geometry.mjs')
 const low=s=>new Box3().setFromArray(world(s.raw,s.pose)).min.z
 const flat=await saved()
 assert(Math.abs(low(flat))<1e-5)
 assert(!flat.keepHeight)
 await click('undo')
 assert.equal(low(await saved()),4)
 const shape=new Shape()
 ;[[-5,0],[5,0],[5,2],[2,2],[2,14],[13,14],[13,17],[-13,17],[-13,14],[-2,14],[-2,2],[-5,2]].forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x,z))
 const table=triangles(new ExtrudeGeometry(shape,{depth:6,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,3,0))
 const bench=initPlate(newJob('Table.stl',table,4))
 const {switchPlateProcess}=await import('./processes.mjs')
 switchPlateProcess(bench,'FDM')
 await load(bench)
 await pick('[data-tab=prepare]');await pick('[data-page=layout]')
 await click('bedDrop')
 assert.equal(low(await saved()),0)
 await pick('[data-tab=support]');await pick('[data-page=auto]')
 await click('keepHeight')
 assert((await saved()).keepHeight)
 await click('auto');await click('frame')
 const supported=await saved()
 assert(supported.forest?.roots>0)
 assert.equal(low(supported),0)
 await shot('bed-supports')
 await pick('[data-tab=review]');await wait(150)
 console.log(await js('document.querySelector(".scroll").innerText.slice(-620)'))
 console.log('Face selection, drop, keep height and automatic FDM routing passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
