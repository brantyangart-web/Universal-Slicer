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
 await click('newPivot')
 const point=async(dx,dy)=>{
  const [x,y]=await js('(()=>{const b=document.querySelector("#pivotCanvas canvas").getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()')
  for(const type of ['mouseDown','mouseUp'])web.sendInputEvent({type,button:'left',x:x+dx,y:y+dy,clickCount:1})
  await wait(160)
 }
 await point(0,0)
 await shot('pivot-editor')
 assert(await js('document.getElementById("pivotHint").textContent.includes("Check")'))
 await click('confirm')
 const state=await saved()
 assert.deepEqual(state.pose,job.pose)
 assert.equal(state.parts[0].pivotName,'Pivot 1')
 await click('rotateModel');await shot('pivot-layout')
 // Find the blue rotation ring and drag it. The saved origin should stay fixed.
 const image=await web.capturePage(),pixels=image.toBitmap(),{width,height}=image.getSize()
 const scale=(await js('innerWidth'))/width
 let hit
 for(let y=Math.floor(height*.30);y<height*.70&&!hit;y++)for(let x=Math.floor(width*.24);x<width*.52;x++){
  const i=4*(y*width+x)
  if(pixels[i]>210&&pixels[i+1]<80&&pixels[i+2]<80){hit={x:Math.round(x*scale),y:Math.round(y*scale)};break}
 }
 assert(hit)
 web.sendInputEvent({...hit,type:'mouseMove'})
 await wait(100)
 web.sendInputEvent({...hit,type:'mouseDown',button:'left',clickCount:1})
 for(let k=1;k<=10;k++){
  web.sendInputEvent({type:'mouseMove',x:hit.x-4*k,y:hit.y+2*k,modifiers:['leftButtonDown']})
  await wait(25)
 }
 web.sendInputEvent({type:'mouseUp',button:'left',x:hit.x-40,y:hit.y+20,clickCount:1})
 await wait(300)
 const rotated=await saved()
 assert.notDeepEqual(rotated.pose,job.pose)
 const {pivotFrame}=await import('./pivot.mjs')
 const {Vector3}=await import('three')
 const origin=s=>new Vector3().setFromMatrixPosition(pivotFrame(s.parts[0]))
 assert(origin(rotated).distanceTo(origin(state))<1e-5)
 await click('undo')
 await click('alignPivot')
 assert.notDeepEqual((await saved()).pose,job.pose)
 await click('undo')
 assert.deepEqual((await saved()).pose,job.pose)
 await click('newPivot');await click('planePivot')
 await point(-20,0);assert(await js('document.getElementById("confirm").disabled'))
 await point(25,0);await point(0,22)
 assert(!await js('document.getElementById("confirm").disabled'))
 await click('turnPivot');await click('confirm')
 assert.equal((await saved()).parts[0].pivotProfiles.length,2)
 await click('editPivot');await click('flipPivot');await click('cancel')
 await click('removePivot')
 assert.equal((await saved()).parts[0].pivotProfiles.length,1)
 console.log('Pivot UI passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
