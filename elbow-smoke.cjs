// Exercise the actual Electron UI and serialized output in an isolated user profile.
const {app,BrowserWindow,dialog}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-placement-'))
app.setPath('userData',tmp)
const folder=path.resolve('.bench/placement-tools'),save=path.join(tmp,'placement.uslice')
fs.mkdirSync(folder,{recursive:true})
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')? './release/'+require('./package.json').version+'/Universal Slicer/resources/app':'./dist/main.cjs')
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents
 web.setBackgroundThrottling(false)
 const problems=[]
 web.on('console-message',e=>{if(e.level==='error'){problems.push(e.message);console.log(e.message.slice(0,240))}})
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async s=>{for(let k=0;k<140;k++){if(await js(s))return;await wait(50)}
  throw Error(s+' ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· '+await js('document.querySelector("#notice").textContent'))}
 const idle=()=>until('document.querySelector("#busy").hidden')
 const click=async selector=>{await js('document.querySelector('+JSON.stringify(selector)+').click()');await wait(65);await idle()}
 const shot=async name=>{await wait(210);await web.capturePage();await wait(400)
  fs.writeFileSync(path.join(folder,name+'.png'),(await web.capturePage()).resize({width:1100}).toPNG())}
 const val=(id,value)=>js(`(()=>{const el=document.getElementById('${id}');el.value=${value};el.dispatchEvent(new Event('change'));})()`)
 await new Promise(r=>web.once('did-finish-load',r))
 const {BoxGeometry}=await import('three')
 const {initPlate}=await import('./plate.mjs')
 const {triangles,newJob,join,openProject,project,dims,relation}=await import('./geometry.mjs')
 const saved=async()=>{await click('#save');return openProject(new Uint8Array(fs.readFileSync(save)).buffer)}
 function box(w,h,z){return triangles(new BoxGeometry(w,w,h).translate(0,0,z))}
 async function load(job){
  const data=Buffer.from(project(initPlate(job))).toString('base64')
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Demo.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
  await wait(140)
  if(await js('document.querySelector("#dialog").open'))await click('#confirm')
  await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("'+job.name+'")')
  await click('[data-tab=support]');await click('#under');await wait(260)
 }
 await js(`window.q=s=>document.querySelector(s)
 const context=q('#view canvas').getContext('webgl2'),orig=context.drawArrays,idx=context.drawElements
 context.drawElements=function(...args){sample(args[1]);return idx.apply(this,args)}
 function sample(count){
  if(count>=3&&window.capture){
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

 const {Vector3,Matrix4}=await import('three')
 async function screen(p){
  const {view,proj}=await js('camera'),rect=await js('q("#view canvas").getBoundingClientRect().toJSON()')
  const pos=new Vector3(...p).applyMatrix4(new Matrix4().fromArray(proj).multiply(new Matrix4().fromArray(view)))
  return [rect.x+rect.width*(1+pos.x)/2,rect.y+rect.height*(1-pos.y)/2]
 }
 async function move([x,y],dx,dy){
  for(const [type,t] of [['mouseMove',0],['mouseDown',0],['mouseMove',1],['mouseUp',1]]){
   web.sendInputEvent({type,x:Math.round(x+dx*t),y:Math.round(y+dy*t),button:'left',clickCount:1,modifiers:t&&type==='mouseMove'?['leftButtonDown']:[]})
   await wait(180)
   if(t&&type==='mouseMove')console.log(x,y,await js('q("#coords").textContent'))
  }
 }
 const {makePost}=await import('./geometry.mjs')
 if(!process.argv.includes('--sticks'))for(const mode of ['Resin','FDM']){
  const pair=newJob('Pair'+mode,join([box(20,1,20.5),box(10,1,1.5)]),1)
  pair.mode=mode
  const p={...makePost(pair,[0,0,20],[0,0,2]),low:[0,0,5],high:[0,0,17],fdmPads:mode==='FDM',manual:true,owner:0,anchorOwner:0}
  pair.posts.push(p);pair.next=p.id+1
  await load(pair)
  await js('window.capture=true')
  await click('#frame');await wait(550)
  await click('[data-tool=select]')
  await move(await screen([0,0,11]),0,0)
  await shot('bridge-joints-'+mode)
  await move(await screen(p.low),9,0)
  const first=(await saved()).posts[0]
  assert.deepEqual(first.high,p.high)
  assert.notDeepEqual(first.low,p.low)
  assert.equal(first.low[2],p.low[2])
  const [x,y]=await screen(p.high)
  await move([x+28,y-12],0,8)
  const last=(await saved()).posts[0]
  assert.deepEqual(last.low,first.low)
  assert.deepEqual(last.high.slice(0,2),p.high.slice(0,2))
  assert(last.high[2]<p.high[2])
  console.log(mode,'bridge XY and Z passed')
 }
 const {midpoint}=await import('./stick.mjs')
 for(const mode of ['Resin','FDM']){
  const pair=newJob('Rod'+mode,join([box(30,1,20.5),box(10,1,1.5)]),1)
  pair.mode=mode
  const p=midpoint({...makePost(pair,[-2.7,7.92,20],[0,0,2]),ResinDiameter:1.2,FDMDiameter:1.2,stick:true,fdmPads:mode==='FDM',manual:true,owner:0,anchorOwner:0})
  pair.posts.push(p);pair.next=p.id+1
  await load(pair)
  await js('window.capture=true');await click('#frame');await wait(550)
  await click('[data-tool=select]')
  await move(await screen([-1.35,3.96,11]),0,0)
  const grips=()=>js(`[...document.querySelectorAll('.stickGrip:not([hidden])')].map(el=>{const b=el.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2]})`)
  await until('document.querySelectorAll(".stickGrip:not([hidden])").length===2')
  const ends=await grips()
  await shot('stick-handles-'+mode)
  await move(ends[0],9,0)
  const first=(await saved()).posts[0]
  assert.deepEqual(first.tip,p.tip)
  assert.notDeepEqual(first.root,p.root)
  await click('#under');await wait(550)
  await shot('stick-aligned-'+mode)
  const [lo,hi]=await grips()
  const size=Math.hypot(lo[0]-hi[0],lo[1]-hi[1])
  assert(Math.abs(size-44)<.1,'handle spacing '+size)
  await click('#frame');await wait(550);await web.capturePage();await wait(400)
  await move((await grips())[1],9,0)
  const last=(await saved()).posts[0]
  assert.deepEqual(last.root,first.root)
  assert.notDeepEqual(last.tip,first.tip)
  assert.equal(last.tip[2],p.tip[2])
  console.log(mode,'stick grips and overlap spacing passed')
 }
 const slab=box(24,2,17),job=newJob('Handles',slab,16)
 job.mode='FDM'
 const {grow}=await import('./fdm-plan.mjs'),{treeElbow}=await import('./tree-elbow.mjs')
 job.forest=grow(slab,job,{action:'paint',contacts:[[0,0,16]]})
 await load(job)
 await js('window.capture=true')
 await click('#frame');await wait(550)
 await click('[data-tool=select]')
 const a=treeElbow(job.forest,0)
 await move(await screen([0,0,8]),0,0)
 await shot('tree-joint')
 const [x,y]=await screen(a)
 await move([x-9,y],6,0)
 const b=treeElbow((await saved()).forest,0)
 console.log({a,b})
 assert.notDeepEqual(a,b);assert.equal(a[2],b[2])
 const [u,v]=await screen(b)
 await move([u+28,v-14],0,6)
 const c=treeElbow((await saved()).forest,0)
 console.log({c})
 assert.deepEqual(b.slice(0,2),c.slice(0,2));assert(c[2]<b[2])
 await load(newJob('Scale',slab,16))
 await click('[data-tab=prepare]');await click('[data-layout=scale]')
 await js('window.capture=true');await click('#frame');await wait(500)
 const center=await screen([0,0,17])
 await move(center,20,-20)
 const scaled=await saved()
 console.log('sourceScale',scaled.parts[0].sourceScale)
 assert(Math.abs(scaled.parts[0].sourceScale-2**(Math.hypot(20,20)/360))<.001)
 assert.deepEqual(problems,[])
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,720));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},60000)
