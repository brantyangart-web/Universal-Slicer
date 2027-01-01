// Exercise unmodified builds through the same gizmo and renderer as the editor.
const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-place-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/movement'),save=path.join(tmp,'test.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
const old=process.argv.includes('--old'),version=old?'0.6.11':process.argv.includes('--release')?'0.6.18':'dev'
require(version==='dev'?'./dist/main.cjs':'./release/'+version+'/Universal Slicer/resources/app')
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents,errors=[]
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error'){errors.push(e.message);console.log(e.message.slice(0,400))}})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<200;k++){if(await js(s))return;await wait(70)}
  throw Error(s+' · '+await js('document.querySelector("#notice").textContent'))}
 const pick=async sel=>{await js('document.querySelector('+JSON.stringify(sel)+').click()');await wait(160)}
 const shot=async name=>{await web.capturePage();await wait(200)
  fs.writeFileSync(path.join(folder,version+'-'+name+'.png'),(await web.capturePage()).resize({width:1100}).toPNG())}
 await new Promise(r=>web.once('did-finish-load',r))
 const T=await import('three'),{openProject,project,world}=await import('./geometry.mjs')
 const {initPlate,addModels,activate}=await import('./plate.mjs')
 const big=fs.readFileSync('resin-physics/Results/PullLab/Original angle.uslice')
 const seed=initPlate(openProject(new Uint8Array(big).buffer))
 async function load(bytes,name){
  await js('window.chunks=[];void 0')
  for(let i=0;i<bytes.length;i+=1500000)await js("chunks.push(Uint8Array.fromBase64('"+bytes.subarray(i,i+1500000).toString('base64')+"'))")
  await js("(()=>{const d=new DataTransfer();d.items.add(new File(chunks,['work.uslice']));window.chunks=[];document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()")
  await wait(200)
  if(await js('document.querySelector("#dialog").open'))await pick('#confirm')
  await until('document.querySelector("#busy").hidden && document.querySelector("#name").textContent.includes('+JSON.stringify(name)+')')
  await wait(420)
 }
 await js(`(()=>{
  const canvas=document.querySelector('#view canvas'),gl=canvas.getContext('webgl2')
  window.times={moves:[],up:[]}
  for(const [type,key] of [['pointermove','moves'],['pointerup','up']]){
   let t
   document.addEventListener(type,()=>t=performance.now(),true)
   document.addEventListener(type,()=>{if(!document.getElementById('coords').hidden||key==='up')times[key].push(performance.now()-t)})
  }
  const draw=gl.drawArrays
  gl.drawArrays=function(mode,start,count){
   if(count>1000){
    const program=gl.getParameter(gl.CURRENT_PROGRAM)
    const mat=name=>{const loc=gl.getUniformLocation(program,name);return loc&&Array.from(gl.getUniform(program,loc))}
    const view=mat('viewMatrix'),proj=mat('projectionMatrix')
    if(view&&proj)window.camera={view,proj}
   }
   return draw.call(this,mode,start,count)
  }
 })()`)
 await pick('[data-tab=prepare]');await load(big,seed.name)
 await shot('start')
 const rect=await js('document.querySelector("#view canvas").getBoundingClientRect().toJSON()')
 const cam=async()=>{
  // A hidden window may throttle RAF until Chromium is asked for a frame.
  await web.capturePage();await wait(110);await web.capturePage()
  return js('window.camera')
 }
 const before=await cam()
 assert(before?.view,'Missing camera uniforms')
 const transform=new T.Matrix4().fromArray(before.proj).multiply(new T.Matrix4().fromArray(before.view))
 const origin=new T.Box3().setFromArray(world(seed.raw,seed.pose)).getCenter(new T.Vector3())
 const send=(type,x,y)=>web.sendInputEvent({type,x:Math.round(x),y:Math.round(y),button:'left',clickCount:1,modifiers:type!=='mouseUp'?['leftButtonDown']:[]})
 async function drag(axis,dx,dy){
  const mark=origin.clone();mark[axis]+=.48*.86/(2*before.proj[5]);mark.applyMatrix4(transform)
  const x=rect.x+rect.width*(1+mark.x)/2,y=rect.y+rect.height*(1-mark.y)/2
  web.sendInputEvent({type:'mouseMove',x:Math.round(x),y:Math.round(y)});await wait(100)
  send('mouseDown',x,y);await wait(80)
  for(let i=1;i<=14;i++){send('mouseMove',x+i*dx/14,y+i*dy/14);await wait(32)}
  await shot(axis+'-during')
  const coords=await js('document.getElementById("coords").textContent')
  console.log(axis,'drag',coords);assert(coords.includes('mm'))
  send('mouseUp',x+dx,y+dy);await wait(500);await shot(axis+'-drop')
  if(!old)assert.deepEqual(await cam(),before,'Camera moved on release')
  await pick('#save');await until('document.querySelector("#busy").hidden')
  const result=openProject(new Uint8Array(fs.readFileSync(save)).buffer),offset=result.pose[axis==='x'?12:14]-seed.pose[axis==='x'?12:14]
  assert(Math.abs(offset)>.1);assert.equal(result.posts.length,seed.posts.length)
  for(const [i,p] of result.posts.entries()){
   const k=axis==='x'?0:2
   assert(Math.abs(p.tip[k]-seed.posts[i].tip[k]-offset)<.001)
   if(!p.parent&&!p.bridge)assert(Math.abs(p.root[2])<.0001)
  }
  await pick('#undo');await wait(400)
  if(!old)assert.deepEqual(await cam(),before,'Camera moved on undo')
 }
 await drag('x',55,0)
 if(old)await pick('#frame')
 await drag('z',0,-37)
 console.log('Timing',version,await js('times'))
 if(!old){
  await pick('#redo');await wait(300);assert.deepEqual(await cam(),before)
  await pick('[data-tab=support]');assert.deepEqual(await cam(),before)
  await pick('[data-tab=prepare]');await pick('[data-page=mesh]');await pick('#meshTab_hollow')
  await pick('#shellSlice');await wait(450);assert.deepEqual(await cam(),before)
  await pick('#slice');assert.deepEqual(await cam(),before)
  const multi=initPlate(openProject(new Uint8Array(fs.readFileSync('Examples/Scout.uslice')).buffer))
  addModels(multi,[{name:'Other',raw:multi.raw}]);activate(multi,0)
  await load(Buffer.from(project(multi)),multi.name)
  const start=await cam();console.log('Two models',start.view.slice(12))
  await pick('#scopeList label:nth-child(2) button');assert.deepEqual(await cam(),start)
  await pick('[data-tab=support]');assert.deepEqual(await cam(),start)
  await pick('[data-tab=review]');assert.deepEqual(await cam(),start)
  await pick('#frame');assert.notDeepEqual(await cam(),start)
  console.log('Camera retained on drag, undo/redo, workspace, hollow on layers, second model. Explicit Fit works.')
 }
 assert.deepEqual(errors,[])
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,850));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
