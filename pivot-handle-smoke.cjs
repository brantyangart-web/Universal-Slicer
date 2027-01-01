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
 const drag=async(mode,fine=false)=>{
  await click('pivot_'+mode)
  await wait(300);await web.capturePage();await wait(400)
  const image=await web.capturePage(),pixels=image.toBitmap(),{width,height}=image.getSize()
  const scale=(await js('innerWidth'))/width
  const [cx,cy]=await js('(()=>{const b=document.getElementById("pivotCanvas").getBoundingClientRect();return [(b.x+b.width/2),(b.y+b.height/2)]})()')
  let hit,dist=-200
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=4*(y*width+x),dx=x*scale-cx,dy=y*scale-cy
   if(Math.abs(dx)>125||Math.abs(dy)>115)continue
   if(pixels[i]<110&&pixels[i+1]<120&&pixels[i+2]>200&&(mode==='rotate'?-Math.abs(dy):dx)>dist){
    hit={x:Math.round(x*scale),y:Math.round(y*scale)};dist=mode==='rotate'?-Math.abs(dy):dx
   }
  }
  if(!hit)await shot('handle')
  assert(hit)
  if(mode!=='rotate')hit.x-=3
  const before=await js('document.getElementById("pivotReadout").textContent')
  web.sendInputEvent({...hit,type:'mouseMove'});await wait(100)
  web.sendInputEvent({...hit,type:'mouseDown',button:'left',clickCount:1})
  for(let k=1;k<=10;k++){
   web.sendInputEvent({type:'mouseMove',x:hit.x-3*k,y:hit.y+2*k,modifiers:fine?['leftButtonDown','shift']:['leftButtonDown']})
   await wait(25)
  }
  web.sendInputEvent({type:'mouseUp',button:'left',x:hit.x-30,y:hit.y+20,clickCount:1})
  await wait(250)
  const after=await js('document.getElementById("pivotReadout").textContent')
  console.log(mode,hit,before,after)
  await shot('editor-'+mode)
  assert.notEqual(before,after);return parseFloat(after.split(' ').filter(Boolean)[1])
 }

 await click('pointPivot')
 const move=await drag('translate')
 assert(Math.abs(move)>.01)
 await click('confirm')
 const moved=await saved()
 assert.deepEqual(moved.pose,job.pose)
 const frame=j=>j.parts[0].pivotProfiles[0].frame
 assert(Math.abs(frame(moved)[12]-move)<.002)
 assert.deepEqual(frame(moved).slice(0,12),job.pose.slice(0,12))
 await click('editPivot');await click('pointPivot')
 const rotation=await drag('rotate')
 await click('cancel')
 assert.deepEqual(frame(await saved()),frame(moved))
 await click('editPivot');await click('pointPivot')
 const fine=await drag('rotate',true)
 assert(Math.abs(rotation/10-fine)<.03)
 await click('confirm')
 const rotated=await saved()
 assert.deepEqual(rotated.pose,job.pose)
 assert.deepEqual(frame(rotated).slice(12),frame(moved).slice(12))
 assert.notDeepEqual(frame(rotated).slice(0,12),frame(moved).slice(0,12))
 const {Matrix4}=await import('three')
 const expected=new Matrix4().fromArray(frame(moved)).multiply(new Matrix4().makeRotationX(fine*Math.PI/180))
 assert(expected.elements.every((x,i)=>Math.abs(frame(rotated)[i]-x)<.0001))
 await click('editPivot')
 await val('pivotAngle',-12.5);await click('turnPivot');await click('confirm')
 const numeric=await saved()
 expected.multiply(new Matrix4().makeRotationZ(-12.5*Math.PI/180))
 assert(expected.elements.every((x,i)=>Math.abs(frame(numeric)[i]-x)<.0001))
 console.log('Draggable pivot, fine rotation, cancel, numeric angle and saved frames passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
