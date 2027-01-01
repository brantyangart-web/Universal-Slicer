const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.argv.push('--test-window')
const tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'uslice-groups-'))
app.setPath('userData',tmp)
const save=path.join(tmp,'group.uslice')
dialog.showSaveDialog=async()=>({filePath:save})
dialog.showMessageBoxSync=()=>1
require(process.argv.includes('--release')?'./release/'+require('./package.json').version+'/Universal Slicer/resources/app':'./dist/main.cjs')
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents,errors=[]
 web.setBackgroundThrottling(false)
 const js=s=>web.executeJavaScript(s,true),wait=ms=>new Promise(r=>setTimeout(r,ms))
 web.on('console-message',e=>{if(e.level==='error'){console.log(e.message.slice(0,200));errors.push(e.message)}})
 const click=async s=>{await js('q('+JSON.stringify(s)+').click()');await wait(110)}
 await new Promise(r=>web.once('did-finish-load',r))
 const T=await import('three'),{newJob,makePost,triangles,project,openProject,relation,index,syncAutoRaft}=await import('./geometry.mjs')
 const {initPlate,addModels,activate,assembled}=await import('./plate.mjs')
 const {configFor}=await import('./models.mjs')
 const raw=triangles(new T.BoxGeometry(20,15,12))
 const j=initPlate(newJob('Left',raw,4));addModels(j,[{name:'Right',raw}])
 for(let i=0;i<2;i++){
  activate(j,i)
  j.posts.push({...makePost(j,[j.pose[12],0,4]),owner:i})
  syncAutoRaft(j,index(assembled(j)),relation(j))
 }
 const check=async()=>{
  await click('#save')
  return initPlate(openProject(new Uint8Array(fs.readFileSync(save)).buffer))
 }
 await js(`window.q=s=>document.querySelector(s)
 const gl=q('#view canvas').getContext('webgl2'),orig=gl.drawArrays
 gl.drawArrays=function(mode,start,count){
  if(count===36){
   const program=gl.getParameter(gl.CURRENT_PROGRAM)
   const mat=name=>{const loc=gl.getUniformLocation(program,name);return loc&&Array.from(gl.getUniform(program,loc))}
   const view=mat('viewMatrix'),proj=mat('projectionMatrix')
   if(view&&proj)window.camera={view,proj}
  }
  return orig.call(this,mode,start,count)
 }
 void 0`)
 await click('[data-tab=prepare]')
 await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${Buffer.from(project(j)).toString('base64')}')],'two.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
 await wait(500)
 await click('#help');await click('#guideMenu [data-key=layoutBox]');await click('#guideUse')
 const all=async()=>{await js('document.body.dispatchEvent(new KeyboardEvent("keydown",{bubbles:true,key:"a",ctrlKey:true}))');await wait(140)}
 await all()
 await click('[data-layout=translate]')
 await js('q("#posx").value=35')
 await click('#place')
 let result=await check()
 for(let i=0;i<2;i++){
  assert.equal(result.parts[i].pose[12],j.parts[i].pose[12]+5)
  assert.equal(result.posts[i].tip[0],j.posts[i].tip[0]+5)
  assert.equal(result.posts[i].root[0],j.posts[i].root[0]+5)
  assert.equal(configFor(result,i).raft.outline[0][0],configFor(j,i).raft.outline[0][0]+5)
 }
 await click('[data-layout=rotate]')
 await js('q("#rotz").value=90');await click('#place')
 result=await check()
 for(let i=0;i<2;i++){
  assert(Math.abs(result.posts[i].tip[0]-35)<1e-5)
  assert(Math.abs(result.posts[i].tip[1]-(i?0:-30))<1e-5)
 }
 console.log('Group movement, rotation and attached roots and rafts passed')
 await click('#undo');await click('#undo')
 await all();await click('[data-layout=scale]')
 await web.capturePage();await wait(250)
 const {view,proj}=await js('window.camera'),rect=await js('q("#view canvas").getBoundingClientRect().toJSON()')
 const pos=new T.Vector3(15+.48*.86/(2*proj[5]),0,10)
 pos.applyMatrix4(new T.Matrix4().fromArray(proj).multiply(new T.Matrix4().fromArray(view)))
 const x=rect.x+rect.width*(1+pos.x)/2,y=rect.y+rect.height*(1-pos.y)/2
 const send=async(type,dx)=>{web.sendInputEvent({type,x:Math.round(x+dx),y:Math.round(y),button:'left',clickCount:1,modifiers:type==='mouseUp'?[]:['leftButtonDown']});await wait(110)}
 await send('mouseDown',0);await send('mouseMove',16);await send('mouseMove',28);await send('mouseUp',28)
 await wait(160);assert(await js('q("#dialog").open'),'Scale was not confirmed')
 await click('#cancel')
 result=await check();assert.equal(result.posts.length,2)
 // Exercise a second gesture without waiting for a render after Cancel.
 await send('mouseDown',0);await send('mouseMove',19);await send('mouseUp',19)
 await wait(240)
 assert(await js('q("#dialog").open'),'Expected an immediate second drag to hit the same handle')
 await click('#confirm')
 result=await check()
 const s=result.parts[0].sourceScale
 console.log('Scale result',result.parts.map(p=>p.sourceScale),result.posts.length,await js('q("#notice").textContent'))
 assert(s>1&&s===result.parts[1].sourceScale)
 assert(Math.abs(result.parts[1].pose[12]-result.parts[0].pose[12]-30*s)<.001)
 assert.equal(result.posts.length,0)
 assert.equal(result.raft,null)
 await click('#undo');assert.equal((await check()).posts.length,2)
 console.log('Scale gizmo, cancel, apply and restore both supported models passed',s)
 assert.deepEqual(errors,[])
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,900));app.exit(1)})
setTimeout(()=>app.exit(2),55000)
