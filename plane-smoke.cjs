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

 const {makePost}=await import('./geometry.mjs')
 const {addModels,activate}=await import('./plate.mjs')
 const {SphereGeometry,TorusGeometry}=await import('three')
 const large=triangles(new SphereGeometry(10,40,20).translate(-6,0,14))
 const ring=triangles(new TorusGeometry(4,1.3,10,30).rotateX(Math.PI/2).translate(11,0,14))
 const job=initPlate(newJob('SplitTest.stl',join([large,ring]),4))
 job.parts[0].colorTag='blue'
 job.posts.push({...makePost(job,[-6,0,4]),owner:0})
 async function load(projectJob){
  const data=Buffer.from(project(projectJob)).toString('base64')
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Area.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
  await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("'+projectJob.name+'")')
  await pick('[data-tab=support]');await click('frame');await wait(350)
 }

 await load(job)
 await pick('[data-tab=prepare]');await pick('[data-page=mesh]');await click('frame')
 await click('meshTab_split')
 await click('wireframe');await shot('wireframe')
 await click('xray');await shot('wire-xray');await click('xray')
 await click('processMesh')
 await until('!!document.getElementById("splitDistance")')

 const drag=async(mode)=>{
  await click('cut_'+mode)
  await wait(300);await web.capturePage();await wait(400)
  const image=await web.capturePage(),pixels=image.toBitmap(),{width,height}=image.getSize()
  const scale=(await js('innerWidth'))/width
  const [cx,cy]=await js('(()=>{const b=document.getElementById("splitCanvas").getBoundingClientRect();return [(b.x+b.width/2),(b.y+b.height/2)]})()')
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
  const before=await js('document.getElementById("splitHint").textContent+" "+document.getElementById("cutWidth").value')
  web.sendInputEvent({...hit,type:'mouseMove'});await wait(100)
  web.sendInputEvent({...hit,type:'mouseDown',button:'left',clickCount:1})
  for(let k=1;k<=10;k++){
   web.sendInputEvent({type:'mouseMove',x:hit.x-3*k,y:hit.y+2*k,modifiers:['leftButtonDown']})
   await wait(25)
  }
  web.sendInputEvent({type:'mouseUp',button:'left',x:hit.x-30,y:hit.y+20,clickCount:1})
  await wait(250)
  const after=await js('document.getElementById("splitHint").textContent+" "+document.getElementById("cutWidth").value')
  console.log(mode,hit,before,after)
  await shot('plane-'+mode)
  if(mode!=='translate')assert.notEqual(before,after)
 }
 await drag('scale');await drag('translate');await drag('rotate')
 await click('cutFit');await click('confirm')
 await wait(650)
 assert.equal((await saved()).parts.length,2)
 const {Shape,ExtrudeGeometry,Box3}=await import('three')
 const shape=new Shape()
 ;[[-12,0],[12,0],[12,14],[8,14],[8,3],[2,3],[2,14],[-2,14],[-2,3],[-8,3],[-8,14],[-12,14]].forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x,z))
 const fork=triangles(new ExtrudeGeometry(shape,{depth:6,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,3,0))
 await load(initPlate(newJob('Three posts.stl',fork,4)))
 await pick('[data-tab=prepare]');await pick('[data-page=mesh]')
 if(!await js('!!document.getElementById("processMesh")'))await click('meshTab_split')
 await click('processMesh')
 await js('(()=>{const el=document.getElementById("cutWidth");el.value=6;el.dispatchEvent(new Event("input"))})()')
 await shot('local-plane')
 await click('confirm');await wait(500)
 const cut=await saved()
 assert.equal(cut.parts.length,2)
 const {source}=await import('./plate.mjs')
 const top=new Box3().setFromArray(source(cut,cut.parts[1]))
 assert.equal(top.min.x,-2);assert.equal(top.max.x,2)
 assert.equal(top.min.z,7)
 console.log('Plane handle and limited three-post cut passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
