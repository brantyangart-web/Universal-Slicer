// Exercise the actual Electron renderer on a folder of binary STLs, without changing those files.
const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=process.argv[2],version=process.argv[3]||'dev',baseline=version==='0.6.16'
const files=fs.readdirSync(dir).filter(n=>/\.stl$/i.test(n)).map(n=>path.join(dir,n)).sort((a,b)=>fs.statSync(b).size-fs.statSync(a).size)
const out=path.resolve('.bench','plate-'+version)
fs.mkdirSync(out,{recursive:true})
process.argv.push('--test-window')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-layout-')))
const target=path.join(out,'all.stl')
dialog.showSaveDialog=async()=>({filePath:target})
dialog.showMessageBoxSync=()=>1
require(version==='dev'?'./dist/main.cjs':version==='direct'?'./.bench/direct/main.cjs':'./release/'+version+'/Universal Slicer/resources/app')
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents,errors=[]
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error'){errors.push(e.message);console.log(e.message.slice(0,300))}})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<600;k++){if(await js(s))return;await wait(80)}
  throw Error(s+' · '+await js('q("#notice").textContent'))}
 const click=sel=>js('q('+JSON.stringify(sel)+').click()')
 const shot=async name=>{await web.capturePage();await wait(200)
  fs.writeFileSync(path.join(out,name+'.png'),(await web.capturePage()).resize({width:1100}).toPNG())}
 await new Promise(r=>web.once('did-finish-load',r))
 const host=BrowserWindow.fromWebContents(web)
 host.setOpacity(0);host.showInactive()
 const dbg=web.debugger
 dbg.attach('1.3')
 await js(`window.q=s=>document.querySelector(s);window.$all=s=>[...document.querySelectorAll(s)]
 q('#picker').multiple=true
 q('#picker').onchange=e=>document.ondrop({preventDefault(){},dataTransfer:e.target})
 window.stats=[]
 const context=q('#view canvas').getContext('webgl2'),orig=context.drawArrays
 const idx=context.drawElements
 window.measure=[]
 window.uploads=[]
 const upload=context.bufferData
 context.bufferData=function(...args){
  if(args[1]?.byteLength>5000)uploads.push(args[1].byteLength)
  return upload.apply(this,args)
 }
 context.drawElements=function(...args){sample(args[1]);return idx.apply(this,args)}
 function sample(count){
  if(count>5000)measure.push(count)
  if(count>8000&&window.capture){
   const prog=context.getParameter(context.CURRENT_PROGRAM)
   const mat=name=>{const loc=context.getUniformLocation(prog,name);return loc&&Array.from(context.getUniform(prog,loc))}
   const view=mat('viewMatrix'),proj=mat('projectionMatrix')
   if(view&&proj){window.camera={view,proj};window.capture=false}
  }
 }
 context.drawArrays=function(mode,start,count){
  sample(count);return orig.call(this,mode,start,count)
 }
 window.capture=true`)
 await click('[data-tab=prepare]')
 const {root}=await dbg.sendCommand('DOM.getDocument')
 const {nodeId}=await dbg.sendCommand('DOM.querySelector',{nodeId:root.nodeId,selector:'#picker'})
 const t=Date.now()
 await dbg.sendCommand('DOM.setFileInputFiles',{nodeId,files})
 await until('q("#busy").hidden && $all("#parts button").length==='+files.length)
 console.log(version,'import ms',Date.now()-t)
 await shot('plate')
 const choose=async i=>{const ms=await js('(()=>{const t=performance.now();$all("#parts button")['+i+'].click();return performance.now()-t})()');await wait(180);return ms}
 await js('window.capture=true')
 console.log('switch ms',await choose(0),await choose(1),await choose(0))
 await shot('active')
 const T=await import('three'),{readMesh,newJob,world}=await import('./geometry.mjs')
 const raw=readMesh(new Uint8Array(fs.readFileSync(files[0])).buffer,files[0])
 const origin=new T.Box3().setFromArray(world(raw,newJob(files[0],raw).pose)).getCenter(new T.Vector3())
 const {view,proj}=await js('camera'),rect=await js('q("#view canvas").getBoundingClientRect().toJSON()')
 const transform=new T.Matrix4().fromArray(proj).multiply(new T.Matrix4().fromArray(view))
 const mark=origin.clone();mark.x+=.48*.86/(2*proj[5]);mark.applyMatrix4(transform)
 const x=rect.x+rect.width*(1+mark.x)/2,y=rect.y+rect.height*(1-mark.y)/2
 const send=(type,x,y)=>web.sendInputEvent({type,x:Math.round(x),y:Math.round(y),button:'left',clickCount:1,modifiers:type!=='mouseUp'?['leftButtonDown']:[]})
 await js(`document.addEventListener('pointerup',()=>window.up=performance.now(),true)
 document.addEventListener('pointerup',()=>window.dropMs=performance.now()-up)
 window.frameTimes=[];window.loop=()=>{frameTimes.push(performance.now());requestAnimationFrame(loop)};void 0`)
 console.log('drag',x,y)
 send('mouseDown',x,y);await wait(90)
 await js('measure=[];void 0')
 await js('loop()')
 for(let i=1;i<=65;i++){send('mouseMove',x+i,y);await wait(15)}
 const coords=await js('q("#coords").textContent'),times=await js('frameTimes.slice()')
 const intervals=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b)
 console.log('p95 frame interval',intervals[Math.floor(intervals.length*.95)],'buffer uploads MB',await js('uploads.reduce((a,b)=>a+b,0)/1e6'))
 console.log('drag frames',times.length,'elapsed ms',times.at(-1)-times[0],coords)
 console.log('drag triangles',await js('measure.reduce((a,b)=>a+b,0)/3'),await js('measure.slice(0,12)'))
 send('mouseUp',x+65,y);await wait(250)
 console.log('release ms',await js('window.dropMs'))
 await shot('moved')
 assert(coords.includes('mm'))
 if(process.argv.includes('--perf'))return app.exit(0)
 await click('#undo');await wait(200)
 // Group selection and combined STL regression.
 if(!baseline){
  const key=async (key,ctrlKey=false)=>{await js('window.onkeydown.bind(window);document.body.dispatchEvent(new KeyboardEvent("keydown",{bubbles:true,key:'+JSON.stringify(key)+',ctrlKey:'+ctrlKey+'}))');await wait(160)}
  const count=()=>js('$all("#parts button.on").length')
  const selectBox=async (left,top,right,bottom)=>{
   send('mouseDown',left,top);await wait(65)
   send('mouseMove',right,bottom);await wait(90);send('mouseUp',right,bottom);await wait(180)
  }
  await click('[data-layout=box]')
  await selectBox(rect.x+100,rect.y+100,rect.right-80,rect.bottom-90)
  assert.equal(await count(),files.length)
  await shot('selected')
  await key('s')
  assert(await js('q("[data-layout=scale]").classList.contains("on")'))
  await js('q("#layoutPercent").value=80')
  await click('#applyLayoutScale')
  await wait(220)
  assert.equal(await count(),files.length)
  assert.match(await js('q("#origin").textContent'),/80.00%/)
  await click('#undo');await wait(300)
  await key('g')
  await choose(0)
  await js('$all("#parts button")[2].dispatchEvent(new MouseEvent("click",{shiftKey:true}))')
  assert.equal(await count(),2)
  const firstX=await js('Number(q("#posx").value)')
  await js('q("#posx").value=Number(q("#posx").value)+10')
  await click('#place');await wait(160)
  assert(Math.abs(await js('+q("#posx").value')-firstX-10)<.01)
  await key('Delete')
  assert.equal(await js('$all("#parts button").length'),files.length-2)
  await click('#undo');await wait(260)
  await choose(0)
  assert(Math.abs(await js('+q("#posx").value')-origin.x-10)<.01)
  await key('a',true);await key('Delete')
  assert(await js('document.body.classList.contains("emptyPlate") && q("#export").disabled'))
  await click('#undo');await wait(200)
  await click('#undo');await wait(300)
  console.log('Box, scale, group translation, Delete and undo passed')
  await click('#export');if(await js('!!q("#exportAll")'))await click('#exportAll');await click('#allModels')
  console.log('Export',await js('q("#included").textContent'))
  await click('#confirm');await until('q("#busy").hidden')
  console.log(await js('q("#notice").textContent'))
  const header=Buffer.alloc(84),fd=fs.openSync(target,'r')
  fs.readSync(fd,header);fs.closeSync(fd)
  const triangles=header.readUInt32LE(80)
  const expected=files.reduce((n,f)=>n+readMesh(new Uint8Array(fs.readFileSync(f)).buffer,f).length/9,0)
  assert.equal(triangles,expected)
  assert.equal(fs.statSync(target).size,84+50*expected)
  console.log('Whole plate triangles',triangles)
 }
 assert.deepEqual(errors,[])
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,950));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},190000)
