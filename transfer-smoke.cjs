const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-mesh-'))
app.setPath('userData',tmp)
const destination=path.join(tmp,'transfer.uslice')
dialog.showSaveDialog=async()=>({filePath:destination})
dialog.showOpenDialog=async()=>({filePaths:[tmp]})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')?'./release/'+require('./package.json').version+'/Universal Slicer/resources/app':'./dist/main.cjs')
app.whenReady().then(async()=>{
 const host=BrowserWindow.getAllWindows()[0],web=host.webContents
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error'||e.level==='warning')console.log(e.message.slice(0,260))})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<80;k++){if(await js(s))return;await wait(90)}
  throw Error(s+' · '+await js('document.querySelector("#notice").textContent'))}
 const pick=async sel=>js('document.querySelector('+JSON.stringify(sel)+').click()')
 const click=async id=>{await pick('#'+id);await wait(75);await until('document.querySelector("#busy").hidden')}
 await new Promise(r=>web.once('did-finish-load',r))
 const {BoxGeometry}=await import('three')

 const {initPlate,addModels,activate,assembled}=await import('./plate.mjs')
 const {triangles,newJob,makePost,project,syncAutoRaft,index,relation,readMesh}=await import('./geometry.mjs')
 const raw=triangles(new BoxGeometry(6,7,8))
 const j=initPlate(newJob('First.stl',raw,4))
 addModels(j,[{name:'Middle.stl',raw},{name:'Last.stl',raw}])
 for(const i of [0,2,1]){
  activate(j,i)
  j.posts.push({...makePost(j,[j.pose[12],0,4]),owner:i})
  syncAutoRaft(j,index(assembled(j)),relation(j))
 }
 const encoded=Buffer.from(project(j)).toString('base64')
 await js(`window.q=s=>document.querySelector(s);(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${encoded}')],'Plate.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
 await until('q("#busy").hidden&&q("#name").textContent.includes("Middle")')

 const {openProject}=await import('./geometry.mjs')
 const {configFor}=await import('./models.mjs')
 const saved=async()=>{
  await click('save')
  return initPlate(openProject(new Uint8Array(fs.readFileSync(destination)).buffer))
 }
 const gaps=async()=>{
  const job=await saved()
  assert.equal(job.active,1)
  return job.parts.map((_,i)=>configFor(job,i).settings.FDM.gap)
 }
 const right=async sel=>{await js('q('+JSON.stringify(sel)+').dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:120,clientY:140}))');await wait(60)}
 const mouse=async(sel,button='right')=>{
  const b=await js('q('+JSON.stringify(sel)+').getBoundingClientRect().toJSON()')
  assert(b.width&&b.height,sel+' hidden')
  for(const type of ['mouseDown','mouseUp'])web.sendInputEvent({type,x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),button,clickCount:1})
  await wait(110)
 }
 const checkMode=async mode=>{
  const job=await saved()
  assert.equal(job.active,1)
  console.log('Expected',mode,job.parts.map((_,i)=>configFor(job,i).mode),await js('[q("#undo").disabled,q("#Resin").className,q("#notice").textContent]'))
  assert(job.parts.every((_,i)=>configFor(job,i).mode===mode))
  assert.equal(job.posts.length,mode==='Resin'?3:0)
  assert.equal(await js('q("header #'+mode+'").getAttribute("aria-pressed")'),'true')
 }
 const size=host.getContentSize()
 for(const w of [950,1051,1201,1321,1440]){
  host.setContentSize(w,size[1])
  await wait(140)
  const overflow=await js('q("#export").getBoundingClientRect().right-innerWidth')
  console.log('Header width',w,'overflow',overflow)
  assert(overflow<=0)
 }
 host.setContentSize(...size)
 await click('FDM')
 await checkMode('FDM')
 await wait(260)
 await web.capturePage();await wait(350)
 const bar=await web.capturePage({x:0,y:0,width:size[0],height:64})
 fs.writeFileSync('Project-mode-0.6.24.png',bar.toPNG())
 await click('undo')
 await checkMode('Resin')
 await click('redo')
 await checkMode('FDM')
 await click('Resin')
 await checkMode('Resin')
 await click('FDM')
 await click('gapEmbed')
 await mouse('#gap')
 assert.match(await js('q("#settingMenu").textContent'),/Contact gap.*-1.*Copy to others.*Copy value/)
 await mouse('#copySetting','left')
 await click('gapTouch')
 await click('chooseModel')
 await mouse('#scopeList label:last-child button')
 assert.match(await js('q("#settingMenu").textContent'),/Last.*Paste.*Contact gap.*-1/)
 await mouse('#pasteSetting','left')
 assert.deepEqual(await gaps(),[1,0,-1])
 await click('undo')
 assert.deepEqual(await gaps(),[1,0,1])
 await click('redo')
 assert.deepEqual(await gaps(),[1,0,-1])
 await click('gapSpace')
 await mouse('#gap')
 await click('copyOthers')
 assert.deepEqual(await gaps(),[1,1,1])
 await click('undo')
 assert.deepEqual(await gaps(),[1,1,-1])
 await pick('[data-tab=prepare]')
 await right('#parts button:first-child')
 await click('pasteSetting')
 assert.deepEqual(await gaps(),[-1,1,-1])
 await click('undo')
 await click('frame')
 await wait(300)
 const bounds=await js('q("#view canvas").getBoundingClientRect().toJSON()')
 const press=(type,x,y)=>web.sendInputEvent({type,x:Math.round(x),y:Math.round(y),button:'right',clickCount:1})
 let found=false
 for(const f of [.5,.35,.65,.23,.78]){
  const x=bounds.x+bounds.width*f,y=bounds.y+bounds.height*.5
  press('mouseDown',x,y);press('mouseUp',x,y);await wait(80)
  if(await js('q("#settingMenu").matches(":popover-open")')){found=true;break}
 }
 assert(found,'viewport paste menu')
 await click('pasteSetting')
 console.log('FDM copy, repeated paste, model picker, Prepare list and viewport, all-model undo/redo and saved project passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,780));app.exit(1)})
setTimeout(()=>app.exit(1),60000)
