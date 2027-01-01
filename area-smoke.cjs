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
 const slab=triangles(new BoxGeometry(26,6,1.5).translate(0,0,16.75))
 const occlusion=process.argv.includes('--depth-test')
 const walls=triangles(new BoxGeometry(26,1,15).translate(0,-3,9))
 const job=initPlate(newJob('Selection',occlusion?join([slab,walls]):slab,occlusion?1.5:16))
 job.bracing=job.autoRaft=false
 for(const x of [-9,-4.5,0,4.5,9])job.posts.push({...makePost(job,[x,0,16]),owner:0})
 addModels(job,[{name:'Second',raw:slab}])
 job.posts.push({...makePost(job,[job.pose[12],0,job.pose[14]+16]),owner:1})
 activate(job,0)
 async function load(projectJob){
  const data=Buffer.from(project(projectJob)).toString('base64')
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Area.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
  await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("'+projectJob.name+'")')
  await pick('[data-tab=support]');await click('frame');await wait(350)
 }
 const fdm=process.argv.includes('--tree-test'),mixed=process.argv.includes('--mixed-test')
 if(fdm){
  const {grow}=await import('./fdm-plan.mjs')
  if(process.argv.includes('--loops'))job.settings.FDM.stem=2.4
  job.mode='FDM';job.posts=job.posts.filter(p=>p.owner)
  job.forest=grow(slab,job,{action:'paint',contacts:[-9,-4.5,0,4.5,9].map(x=>[x,0,16])})
 }
 if(mixed){
  for(const x of [-6.75,6.75])job.posts.push({...makePost(job,[x,0,16],[x,0,4]),owner:0,anchorOwner:0,stick:true,ResinDiameter:.3})
 }
 const scout=process.argv.includes('--scout')?openProject(Uint8Array.from(fs.readFileSync('Examples/Scout.uslice')).buffer):null
 await load(scout||job)
 const layout=await js('(()=>["#info","#tools",".timeline"].map(sel=>document.querySelector(sel).getBoundingClientRect().toJSON()))()')
 assert(layout[0].bottom<=layout[1].top&&layout[1].bottom<=layout[2].top,'Toolbar overlaps the model readout or timeline')
 const rect=await js('document.querySelector("#view canvas").getBoundingClientRect().toJSON()')
 const {x,y,width:w,height:h}=rect
 const at=([u,v])=>({x:Math.round(x+w*.5+h*u),y:Math.round(y+h*v)})
 const input=async(type,pt,m=[],button='left')=>{
  web.sendInputEvent({type,...at(pt),modifiers:m,button,clickCount:1})
  await wait(100)
 }
 const key=async keyCode=>{
  for(const type of ['keyDown','keyUp'])web.sendInputEvent({type,keyCode})
  await wait(175)
 }
 const tool=id=>pick('[data-tool='+id+']')
 const selection=()=>js('document.querySelector("#selection .strengthTitle strong")?.innerText||document.querySelector("#selection h3")?.textContent||""')
 const check=async n=>assert.match(await selection(),new RegExp('^'+n+' selected'))
 const drag=async(points,mods=[],name,escape=false)=>{
  await input('mouseMove',points[0])
  await input('mouseDown',points[0],mods)
  for(const p of points.slice(1))await input('mouseMove',p,[...mods,'leftButtonDown'])
  if(name)await shot(name)
  if(escape)await key('Escape')
  await input('mouseUp',points.at(-1),mods)
  await wait(220)
  console.log('Selected',await selection())
 }
 const box=(left,right,top=.59,bottom=.72)=>[[left,top],[right,bottom]]
 const shape=[[-.192,.58],[-.104,.57],[-.032,.62],[-.027,.69],[-.084,.726],[-.177,.71],[-.192,.58]]
 if(scout){
  await tool('lasso')
  await drag([[-.138,.68],[-.088,.655],[-.025,.694],[-.007,.73],[-.047,.78],[-.133,.765],[-.15,.724],[-.138,.68]],[],'scout-lasso')
  await shot('scout-selected')
  await tool('box')
  await drag(box(.012,.156,.67,.762),['shift'],'scout-box')
  await shot('scout-combined')
  return app.exit(0)
 }
 if(process.argv.includes('--loops')){
  await click('slice')
  const layer=async z=>{
   const i=Math.round(z/job.settings[job.mode].layer)
   await js('(()=>{const el=document.getElementById("timelineLayer");el.value='+i+';el.dispatchEvent(new Event("input"))})()')
   await wait(350)
  }
  await layer(5)
  assert.equal(await js('document.getElementById("loopPreview").hidden'),!fdm)
  if(!fdm)return app.exit(0)
  await until('document.getElementById("status").textContent.includes("Estimated loops")')
  await click('faceLayer')
  await shot('loop-overview')
  for(let k=0;k<6;k++){
   web.sendInputEvent({type:'mouseWheel',...at([0,.5]),deltaY:440,deltaX:0,canScroll:true})
   await wait(100)
  }
  await shot('loop-zoom')
  await click('loopPreview');await until('!document.getElementById("status").textContent.includes("Estimated loops")')
  await shot('loop-plain')
  await click('loopPreview')
  await until('document.getElementById("status").textContent.includes("Estimated loops")')
  await layer(16.5)
  await shot('loop-slab')
  const pitch=async()=>{
   const buf=(await web.capturePage()).resize({width:1120}).toBitmap()
   const lines=[]
   let dark=false
   for(let y=222;y<=332;y++){
    const ink=buf[4*(y*1120+410)+1]<180
    if(ink&&!dark)lines.push(y)
    dark=ink
   }
   assert(lines.length>=3,JSON.stringify(lines))
   return (lines.at(-1)-lines[0])/(lines.length-1)
  }
  const narrow=await pitch()
  await val('nozzle',.8)
  await until('document.getElementById("status").textContent.includes("Estimated loops 0.8 mm")')
  await shot('loop-slab-08')
  const wide=await pitch()
  console.log('Screen spacing at 0.4 and 0.8 mm',narrow,wide)
  assert(Math.abs(wide/narrow-2)<.07)
  await val('nozzle',.4)
  await until('document.getElementById("status").textContent.includes("Estimated loops 0.4 mm")')
  await click('peel');await click('faceLayer');await layer(5)
  await shot('loop-bottom')
  await click('slice')
  assert(await js('document.getElementById("loopPreview").hidden'))
  console.log('FDM loops, toggle, face layer, bottom-up and exit passed')
  return app.exit(0)
 }
 if(fdm&&process.argv.includes('--taper')){
  assert(await js('document.getElementById("treeReinforce").checked'))
  for(const enabled of [false,true]){
   await click('treeReinforce')
   await click('rebuildTrees')
   const built=await saved()
   assert.equal(built.treeOptions.reinforce,enabled)
   assert.equal(JSON.parse(built.forest.signature).reinforce===true,enabled)
   assert.equal(built.forest.tips.length,5)
  }
  console.log('Reinforcement checkbox, rebuild, save and contact retention passed')
  return app.exit(0)
 }
 if(occlusion){
  await shot('depth-'+(fdm?'tree':'resin'))
  const point=[fdm?-.085:0,.59]
  for(const name of ['select','box','lasso']){
   await tool(name)
   await drag([point])
   assert.equal(await selection(),'')
  }
  await tool('box')
  await drag(box(-.074,.074,.51,.65))
  assert.equal(await selection(),fdm?'2 selected':'1 selected')
  const goldPixels=async()=>{
   const img=(await web.capturePage()).resize({width:1120})
   const buf=img.toBitmap()
   let count=0
   for(let y=285;y<407;y++)for(let x=310;x<482;x++){
    const i=4*(1120*y+x)
    if(buf[i+2]>buf[i]+45&&buf[i+1]>buf[i]+12)count++
   }
   return count
  }
  await shot('opaque-selected-'+(fdm?'tree':'post'))
  assert.equal(await goldPixels(),0,'Highlight leaked through the opaque wall')
  await click('xray')
  await drag([point])
  assert.match(await selection(),fdm?/^Selected tips \(1\)/:/^1 selected/)
  await drag(box(-.074,.074,.51,.65))
  assert.equal(await selection(),fdm?'2 selected':'1 selected')
  await shot('select-xray')
  assert(await goldPixels()>100,'X-ray did not expose the selected support')
  console.log('Select through opaque and X-ray models passed')
  return app.exit(0)
 }
 if(fdm){
  await tool('box');await click('xray')
  await drag(box(-.195,-.038,.44,.58),[],'tree-select');await shot('tree-group');await check(2)
  await js('document.querySelector("#selection [data-offset=X]").value=.25')
  await pick('#selection [data-offset-apply]')
  await until('document.querySelector("#busy").hidden')
  const offset=(await saved()).forest.tips.filter(t=>t.offset?.[0]===.25).map(t=>t.p[0])
  assert.deepEqual(offset.sort((a,b)=>a-b),[-9,-4.5])
  await click('undo')
  await drag(box(-.195,-.038,.44,.58));await check(2)
  await pick('#selection [data-delete-group]');await until('document.querySelector("#busy").hidden')
  const reduced=await saved()
  assert.deepEqual(reduced.forest.tips.map(t=>t.p[0]).sort((a,b)=>a-b),[0,4.5,9])
  await click('undo')
  assert.deepEqual((await saved()).forest.tips,job.forest.tips)
  console.log('Tree tip selection, offset, delete, reroute and undo passed')
  return app.exit(0)
 }
 if(mixed){
  await tool('box')
  await drag(box(-.195,-.038));await check(3)
  await pick('#selection [data-strength=Heavy]')
  assert.deepEqual((await saved()).posts.filter(p=>p.ResinDiameter===1.25).map(p=>p.id),[1,2])
  await js('(()=>{const t=document.querySelector("#selection [data-size=stickWidth]");t.value=.21;t.dispatchEvent(new Event("change"))})()')
  assert.deepEqual((await saved()).posts.filter(p=>p.stick).map(p=>p.ResinDiameter),[.21,.3])
  await click('undo');await click('undo')
  assert.deepEqual((await saved()).posts,job.posts)
  console.log('Mixed groups keep separate stick and trunk sizing')
  return app.exit(0)
 }
 await key('R')
 await drag(box(-.19,-.033),[],'select-box')
 await shot('group-box');await check(2)
 await key('Q')
 await drag([[-.03,.6],[.031,.586],[.097,.6],[.11,.72],[.027,.74],[-.026,.702],[-.03,.6]],['shift'],'select-lasso')
 await check(4)
 await drag(shape,['control'])
 await check(2)
 await drag(shape,[],null,true);await check(2)
 await input('mouseDown',[0,.65],[],'right');await input('mouseUp',[0,.65],[],'right')
 await until('!document.getElementById("strengthMenu").hidden')
 await pick('#strengthMenu [data-strength=Heavy]');await wait(220)
 const changed=await saved()
 assert.deepEqual(changed.posts.filter(p=>p.ResinDiameter===1.25).map(p=>p.id),[3,4])
 await click('undo');assert.deepEqual((await saved()).posts,job.posts)
 console.log('Region picking, modifier keys, Esc, popup strength and Undo passed')
 await tool('select')
 await drag(box(.188,.033));await check(2)
 await js('(()=>{const f=document.querySelector("#selection [data-size=shaft]");f.value=.68;f.dispatchEvent(new Event("change"))})()')
 assert.deepEqual((await saved()).posts.filter(p=>p.ResinDiameter===.68).map(p=>p.id),[4,5])
 await key('Delete')
 assert.deepEqual((await saved()).posts.map(p=>p.id),[1,2,3,6])
 await click('undo');await click('undo')
 await tool('lasso')
 await drag(shape,[],'select-loop');await check(2)
 await click('isolate');await tool('box');await drag(box(-.2,.2));await check(2)
 await click('isolate')
 await click('showPosts');await drag(box(-.2,.2));assert.equal(await selection(),'')
 await click('showPosts')
 await js('(()=>{const s=document.querySelector("#timelineLayer");s.value=60;s.dispatchEvent(new Event("input"))})()')
 await until('document.getElementById("slice").classList.contains("on")')
 await wait(300)
 await drag(box(-.2,.2,.56,.665),[],'select-clipped');assert.equal(await selection(),'')
 await drag(box(-.2,.2,.71,.83));await check(5)
 await click('slice');await click('language')
 await shot('select-cn')
 console.log('Quick box, resize, group delete, Undo, isolation, hidden posts, clips and active part passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
