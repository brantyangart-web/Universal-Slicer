const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-mesh-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/mesh'),save=path.join(tmp,'test.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')?'./release/0.6.18/Universal Slicer/resources/app':'./dist/main.cjs')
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

 const piece=(x,w,h)=>triangles(new BoxGeometry(w,h,h).translate(x,0,10))
 const seed=initPlate(newJob('Pocket',join([piece(0,12,12),piece(8,6,3),piece(13,6,6)]),4))
 const data=Buffer.from(project(seed)).toString('base64')
 const tab=async name=>assert.equal(await js('document.querySelector("[data-tab].on").dataset.tab'),name)
 const input=async(id,n)=>js('(()=>{let e=document.getElementById("'+id+'");e.value='+n+';e.dispatchEvent(new Event("input"))})()')
 await pick('[data-tab=prepare]')
 await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Pocket.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
 await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("Pocket")')
 await tab('prepare')
 for(const name of ['prepare','review','support']){
  await pick('[data-tab='+name+']')
  await input('timelineLayer',200)
  await until('document.getElementById("slice").classList.contains("on")')
  for(const op of ['next','prev','peel','slice']){await click(op);await tab(name)}
 }
 console.log('Load and layer scrub, step, reverse, close preserve the chosen workspace')
 await pick('[data-tab=prepare]');await pick('[data-page=mesh]')
 await click('meshTab_holes');await click('startBore');await input('timelineLayer',151)
 await until('document.getElementById("slice").classList.contains("on")')
 await tab('prepare');await click('slice');await click('cancelBore')
 await click('meshTab_hollow');await val('mesh_wall',1);await click('editChambers')
 const opened='document.getElementById("dialog").open'
 await until(opened);await shot('pocket-before')
 const rect=await js('document.querySelector("#cavityView canvas").getBoundingClientRect().toJSON()')
 const text=id=>js('document.getElementById("'+id+'").textContent')
 const original=await text('cavityTotals')
 console.log(rect,original)
 await js(`window.trimCount=0;const send=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(m,...rest){if(['trimChambers','applyChambers'].includes(m.op)||m.options?.cuts?.length)window.trimCount++;return send.call(this,m,...rest)};void 0`)
 const drag=async (points,discard=false)=>{
  if(!await js('document.querySelector("#cavityLasso").getAttribute("aria-pressed")==="true"'))await click('cavityLasso')
  const before=await text('cavityTotals'),count=await js('window.trimCount')
  for(const [i,[u,v]] of points.entries()){
   const x=Math.round(rect.x+u*rect.width),y=Math.round(rect.y+v*rect.height)
   if(!i){web.sendInputEvent({type:"mouseMove",x,y});await wait(65)}
   web.sendInputEvent({type:!i?'mouseDown':i===points.length-1?'mouseUp':'mouseMove',x,y,button:'left',clickCount:1,modifiers:i?['leftButtonDown']:[]})
   await wait(145);await web.capturePage();await wait(60)

   if(discard&&i===0){
    const sample=await js(`(()=>{
     const c=document.querySelector('#cavityView canvas')
     const loop=document.querySelector('.chamberLasso polygon')
     const mutations=new MutationObserver(()=>{});mutations.observe(loop,{attributes:true})
     const ev=new PointerEvent('pointermove',{pointerId:1,clientX:${x},clientY:${y}})
     const samples=Array.from({length:900},(_,n)=>({clientX:${x}+50*Math.sin(.05*n),clientY:${y}+45*Math.cos(.05*n)}))
     Object.defineProperty(ev,'getCoalescedEvents',{value:()=>samples})
     const t=performance.now();c.dispatchEvent(ev)
     const result={ms:performance.now()-t,writes:mutations.takeRecords().length}
     mutations.disconnect();return result
    })()`)
    assert.equal(sample.writes,0)
    await shot('pocket-dense')
    assert(await js('document.querySelector(".chamberLasso polygon").points.length>800'))
    console.log('900 coalesced samples before the next frame',sample)
   }
   if(i===3)await shot('pocket-lasso')
  }
  await until('document.querySelector("#cavityTotals").textContent.includes("red mark")')
  assert(await js('document.querySelector(".chamberLasso polygon").points.length===0 && !document.querySelector("#confirm").disabled && document.querySelector("#cavityLasso").getAttribute("aria-pressed")==="true"'))
  assert.equal(await js('window.trimCount'),count)
  if(discard){
   for(const type of ['keyDown','keyUp'])web.sendInputEvent({type,keyCode:'Z',modifiers:['control']})
   await until('document.querySelector("#clearMarks").disabled')
   assert.equal(await text('cavityTotals'),before)
  }
 }
 const red=async name=>{
  await shot(name)
  const pic=await web.capturePage({x:Math.ceil(rect.x+rect.width*.25),y:Math.ceil(rect.y+rect.height*.24),width:Math.floor(rect.width*.6),height:Math.floor(rect.height*.52)})
  const a=pic.toBitmap()
  let pixels=0
  for(let k=0;k<a.length;k+=4)if(a[k+2]>210&&a[k+1]<70&&a[k]<85)pixels++
  console.log(name,pixels,'red pixels')
  assert(pixels>40)
 }
 const loop=[[.60,.29],[.63,.29],[.63,.66],[.60,.66],[.60,.29]]
 await drag(loop,true)
 await drag(loop);await red('pocket-marked')
 const cut=await text('cavityTotals')
 assert.match(cut,/1 kept.*1 red mark/)
 await drag(loop.slice().reverse())
 assert.match(await text('cavityTotals'),/2 red marks/)
 await click('undoCavity')
 assert.equal(await text('cavityTotals'),cut)
 await click('clearMarks')
 assert.equal(await text('cavityTotals'),original)
 await click('undoCavity')
 assert.equal(await text('cavityTotals'),cut)
 const mid=(type,t)=>web.sendInputEvent({type,x:Math.round(rect.x+rect.width*(.49+t)),y:Math.round(rect.y+rect.height*.44),button:'middle',clickCount:1,modifiers:type==='mouseMove'&&t?['middleButtonDown']:[]})
 mid('mouseMove',0);mid('mouseDown',0)
 for(let k=1;k<5;k++){await wait(60);mid('mouseMove',k*.003)}
 mid('mouseUp',.012)
 await red('pocket-orbit')
 assert.equal(await text('cavityTotals'),cut)
 await click('seeCut');await input('meshSection',200);await red('pocket-section')
 await click('cancel');await tab('prepare')
 await input('timelineLayer',200);await wait(540)
 assert.match(await text('measureInfo'),/1 lasso mark/)
 assert.match(await text('status'),/Marked /)
 assert.deepEqual((await saved()).raw,seed.raw)
 await click('processMesh');await until(opened)
 assert.equal(await text('cavityTotals'),cut)
 assert.equal(await js('window.trimCount'),0)
 await click('confirm');await until('!document.getElementById("dialog").open&&document.querySelector("#busy").hidden')
 await tab('prepare')
 assert.equal(await js('window.trimCount'),1)
 const after=await saved()
 assert.equal(after.parts[0].shellInfo.sealed,1)
 assert(after.parts[0].shellInfo.innerFaces>0)
 await click('undo');await tab('prepare');assert.deepEqual((await saved()).raw,seed.raw)
 console.log('Lasso, reverse direction, Undo, cutaway, return to layers, reopen/apply, project and global undo passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,760));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
