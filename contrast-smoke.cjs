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
 const fdm=process.argv.includes('--fdm')
 if(fdm){
  const {switchPlateProcess}=await import('./processes.mjs')
  const {grow}=await import('./fdm-plan.mjs')
  const {world}=await import('./geometry.mjs')
  switchPlateProcess(j,'FDM')
  for(const i of [0,2,1]){
   activate(j,i)
   j.forest=grow(world(raw,j.pose),j,{action:'paint',contacts:[[j.pose[12],0,4]]})
   assert.equal(j.forest.tips.length,1)
  }
 }
 const encoded=Buffer.from(project(j)).toString('base64')
 await js(`window.q=s=>document.querySelector(s);(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${encoded}')],'Plate.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
 await until('q("#busy").hidden&&q("#name").textContent.includes("Middle")')


 await pick('[data-tab=prepare]')
 await click('frame')
 await pick('[data-layout=box]')
 fs.mkdirSync('.bench/mesh',{recursive:true})
 const capture=async name=>{
  await wait(250);await web.capturePage();await wait(350)
  const img=(await web.capturePage()).resize({width:1120})
  fs.writeFileSync('.bench/mesh/prepare-'+(fdm?'fdm-':'')+name+'.png',img.toPNG())
  if(!['single','multi','xray'].includes(name))return
  const bytes=img.toBitmap(),width=img.getSize().width
  const values=[[180,270],[390,300],[610,330]].map(([x,y])=>{
   const i=4*(y*width+x)
   return (bytes[i]+bytes[i+1]+bytes[i+2])/3
  })
  console.log(name,values.map(Math.round))
  assert(values[1]>values[2]*2)
  if(name==='single')assert(values[1]>values[0]*2)
  else assert(values[0]>values[2]*2)
 }
 await capture('single')
 await js('q("#parts button:first-child").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}))')
 await capture('multi')
 await click('xray')
 await capture('xray')
 await click('xray')
 await pick('[data-page=files]')
 await pick('#parts button:nth-child(2)')
 const {openProject}=await import('./geometry.mjs')
 const saved=async()=>{
  await click('save')
  const loaded=initPlate(openProject(new Uint8Array(fs.readFileSync(destination)).buffer))
  assert.deepEqual(loaded.raw,j.raw)
  return loaded.parts.map(p=>p.colorTag)
 }
 const send=async(x,y)=>{
  for(const type of ['mouseDown','mouseUp'])web.sendInputEvent({type,x:Math.round(x),y:Math.round(y),button:'right',clickCount:1})
  await wait(100)
  assert(await js('q("#settingMenu").matches(":popover-open")'))
 }
 const bounds=await js('q("#view canvas").getBoundingClientRect().toJSON()')
 await send(bounds.x+bounds.width*.23,bounds.y+bounds.height*.43)
 assert.equal(await js('q("#settingMenu strong").textContent.includes("First")'),true)
 await pick('[data-tag=green]')
 const color=async(i,key)=>{
  const b=await js('q("#parts button:nth-child('+i+')").getBoundingClientRect().toJSON()')
  await send(b.x+b.width*.45,b.y+b.height*.5)
  await pick('[data-tag='+key+']')
 }
 await color(2,'blue')
 await color(3,'orange')
 await capture('marked')
 await send(bounds.x+bounds.width*.5,bounds.y+bounds.height*.44)
 await capture('palette')
 await pick('[data-tag=blue]')
 assert.deepEqual(await saved(),['green','blue','orange'])
 assert.equal(await js('document.querySelectorAll("#scopeList .modelSwatch").length'),3)
 const ends=await js('[...document.querySelectorAll("#parts button .modelSwatch")].map(x=>x.getBoundingClientRect().right)')
 assert.equal(ends.length,3)
 assert(Math.max(...ends)-Math.min(...ends)<1)
 await color(1,'none')
 assert.deepEqual(await saved(),[undefined,'blue','orange'])
 await click('undo')
 assert.deepEqual(await saved(),['green','blue','orange'])
 await click('redo')
 assert.deepEqual(await saved(),[undefined,'blue','orange'])
 console.log('Color menu, viewport, swatches, project save, clear and undo/redo passed')
 await pick('#parts button:nth-child(2)')
 await js('q("#parts button:first-child").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}))')
 await send(bounds.x+bounds.width*.5,bounds.y+bounds.height*.44)
 assert(await js('q(".tagTitle").textContent.includes("(2)")'))
 await pick('[data-tag=green]')
 assert.deepEqual(await saved(),['green','green','orange'])
 await capture('group-colors')
 await color(3,'blue')
 assert.deepEqual(await saved(),['green','green','blue'])
 await color(1,'none')
 assert.deepEqual(await saved(),[undefined,undefined,'blue'])
 await click('undo')
 assert.deepEqual(await saved(),['green','green','blue'])
 console.log('Color selected models, single outsider, group clear and single undo passed')
 await pick('[data-tab=support]')
 await capture('support')
 console.log('Captured selections')
 app.exit(0)
}).catch(e=>{console.log(e.stack);app.exit(1)})
setTimeout(()=>app.exit(1),35000)
