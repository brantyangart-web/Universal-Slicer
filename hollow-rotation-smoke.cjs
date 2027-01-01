// Compare the actual vertex binding used to draw the model with the position
// array sent to the slicer. CPU-only tests cannot catch a stale GPU buffer.
const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-rotate-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/rotation'),save=path.join(tmp,'saved.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
const version=process.argv.includes('--old')?'0.6.12':process.argv.includes('--release')?'0.6.18':'dev'
require(version==='dev'?'./dist/main.cjs':'./release/'+version+'/Universal Slicer/resources/app')
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents,errors=[]
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error'){errors.push(e.message);console.log(e.message.slice(0,400))}})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<200;k++){if(await js(s))return;await wait(70)}
  throw Error(s+' · '+await js('document.querySelector("#notice").textContent'))}
 const pick=async sel=>{await js('document.querySelector('+JSON.stringify(sel)+').click()');await wait(140)}
 const shot=async name=>{await web.capturePage();await wait(200)
  fs.writeFileSync(path.join(folder,prefix+'-'+name+'.png'),(await web.capturePage()).resize({width:1050}).toPNG())}
 await new Promise(r=>web.once('did-finish-load',r))
 const T=await import('three'),{newJob,triangles,project,world,openProject,readMesh}=await import('./geometry.mjs')
 const {initPlate}=await import('./plate.mjs')
 const shape=new T.Shape()
 shape.moveTo(-17,-10);shape.lineTo(17,-10);shape.lineTo(17,-1);shape.lineTo(-5,-1);shape.lineTo(-5,10);shape.lineTo(-17,10);shape.closePath()
 const file=process.argv.find(x=>/\.stl$/i.test(x))
 const raw=file?readMesh(new Uint8Array(fs.readFileSync(file)).buffer,file):triangles(new T.ExtrudeGeometry(shape,{depth:18,bevelSegments:5,bevelSize:.8,bevelThickness:.8}))
 const seed=initPlate(newJob(file?path.basename(file):'L test',raw))
 const data=Buffer.from(project(seed))
 const prefix=version+(file?'-mini':'')
 console.log(seed.name,raw.length/9,'faces')
 function hash(a){
  let n=0
  for(const x of new Uint32Array(a.buffer,a.byteOffset,a.length))n=Math.imul(n^x,31)
  return n
 }
 await js(`(()=>{
  const gl=document.querySelector('#view canvas').getContext('webgl2'),buffers=new WeakMap()
  const hash=${hash}
  window.sample={}
  const send=Worker.prototype.postMessage
  Worker.prototype.postMessage=function(m,...args){
   if(m.op==='prepare')sample.slice=hash(m.arrays[0])
   // Hold the measurement until we have inspected the initial 2D estimate.
   if(m.op==='chambers'&&window.pauseMeasure){
    window.measure=()=>send.call(this,m,...args);return
   }
   if(m.op==='preview')sample.measured=!!m.hollow?.measured
   return send.call(this,m,...args)
  }
  for(const fn of ['bufferData','bufferSubData']){
   const original=gl[fn]
   gl[fn]=function(...args){
    const a=args[fn==='bufferData'?1:2]
    if(args[0]===gl.ARRAY_BUFFER&&a instanceof Float32Array&&a.length===${seed.raw.length})
     buffers.set(gl.getParameter(gl.ARRAY_BUFFER_BINDING),hash(a))
    return original.apply(this,args)
   }
  }
  const draw=gl.drawArrays
  gl.drawArrays=function(mode,start,count){
   if(count===${seed.raw.length/3}&&mode===gl.TRIANGLES){
    const program=gl.getParameter(gl.CURRENT_PROGRAM)
    const matrix=name=>Array.from(gl.getUniform(program,gl.getUniformLocation(program,name)))
    window.camera={view:matrix('viewMatrix'),projection:matrix('projectionMatrix')}
    const pos=gl.getAttribLocation(program,'position')
    const vertex=gl.getVertexAttrib(pos,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)
    sample.draw=buffers.get(vertex)??'missing'
   }
   return draw.call(this,mode,start,count)
  }
 })()`)
 await js('window.chunks=[];void 0')
 for(let i=0;i<data.length;i+=1500000)await js("chunks.push(Uint8Array.fromBase64('"+data.subarray(i,i+1500000).toString('base64')+"'))")
 await js("(()=>{const d=new DataTransfer();d.items.add(new File(chunks,'L.uslice'));window.chunks=[];document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()")
 await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes('+JSON.stringify(seed.name)+')')
 await shot('initial')
 console.log('Original model',await js('sample'),hash(world(seed.raw,seed.pose)))
 await pick('[data-tab=prepare]');await shot('placement')
 async function orient(x,y,z){
  await pick('[data-page=layout]');await pick('#rotateModel')
  await js(`(()=>{for(const [k,v] of Object.entries({rotx:${x},roty:${y},rotz:${z}}))document.getElementById(k).value=v})()`)
  await pick('#place');await shot('placed-'+z)
  await pick('#save');await until('document.querySelector("#busy").hidden')
  const job=openProject(new Uint8Array(fs.readFileSync(save)).buffer)
  console.log('Placed',await js('sample'),hash(world(job.raw,job.pose)))
  return job
 }
 async function check(job,label){
  const expected=hash(world(job.raw,job.pose))
  await pick('[data-page=mesh]')
  if(!await js('!!document.querySelector("#shellSlice")'))await pick('#meshTab_hollow')
  await js('window.pauseMeasure=true;window.measure=null')
  await pick('#shellSlice')
  await until('!!window.measure&&document.querySelector("#status").textContent.includes("2D estimate")')
  await shot(label+'-quick')
  const quick=await js('sample')
  console.log('Quick',label,quick)
  await js('window.pauseMeasure=false;window.measure()')
  await until('document.querySelector("#measureInfo").dataset.ready==="yes" && document.querySelector("#status").textContent.includes("2D cut")')
  await shot(label)
  const result=await js('sample')
  console.log(label,result,'expected',expected)
  assert.equal(quick.measured,false)
  assert.equal(quick.slice,expected)
  assert.equal(quick.draw,expected,'Quick estimate and rendered model disagree')
  assert.equal(result.measured,true)
  assert.equal(result.slice,expected)
  assert.equal(result.draw,expected,'Hollow layer and rendered model disagree')
  await pick('#slice')
 }
 const first=await orient(0,0,90)
 await check(first,'90')
 const second=await orient(19,24,-39)
 await check(second,'tilt')
 await pick('#undo');await check(first,'undo')
 await pick('#redo');await check(second,'redo')
 // The outer ring rotates about the viewing direction. Exercise pointer
 // capture and commit as well as the exact placement fields.
 await pick('[data-page=layout]');await pick('#rotateModel');await shot('ready')
 const {view,projection}=await js('camera')
 const rect=await js('document.querySelector("#view canvas").getBoundingClientRect().toJSON()')
 const origin=new T.Box3().setFromArray(world(second.raw,second.pose)).getCenter(new T.Vector3())
 origin.applyMatrix4(new T.Matrix4().fromArray(view)).applyMatrix4(new T.Matrix4().fromArray(projection))
 const x=rect.x+rect.width*(1+origin.x)/2,y=rect.y+rect.height*(1-origin.y)/2
 const radius=.75*.86*rect.height/4
 const send=(type,t)=>web.sendInputEvent({type,x:Math.round(x+radius*Math.cos(t)),y:Math.round(y-radius*Math.sin(t)),button:'left',clickCount:1,modifiers:type==='mouseMove'&&t?['leftButtonDown']:[]})
 send('mouseMove',0);await wait(80);send('mouseDown',0)
 for(let i=1;i<=8;i++){await wait(40);send('mouseMove',i*.05)}
 send('mouseUp',.4);await wait(340)
 await pick('#save');await until('document.querySelector("#busy").hidden')
 const dragged=openProject(new Uint8Array(fs.readFileSync(save)).buffer)
 assert.notDeepEqual(dragged.pose.slice(0,12),second.pose.slice(0,12))
 await check(dragged,'gizmo')
 assert.deepEqual(errors,[])
 console.log('Rotation, tilt, undo, redo and gizmo aligned')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,850));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
