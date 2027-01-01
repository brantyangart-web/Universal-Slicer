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

 const job=initPlate(newJob('Pivot.stl',triangles(new BoxGeometry(20,18,16)),4))
 async function load(projectJob){
  const data=Buffer.from(project(projectJob)).toString('base64')
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${data}')],'Area.uslice'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d}))})()`)
  await until('document.querySelector("#busy").hidden&&document.querySelector("#name").textContent.includes("'+projectJob.name+'")')
  await pick('[data-tab=support]');await click('frame');await wait(350)
 }

 await load(job)
 await pick('[data-tab=prepare]');await pick('[data-page=layout]');await click('frame')

 const seen=new Set(),untranslated=[]
 async function audit(area){
  await wait(60)
  const words=await js(`Array.from(document.querySelectorAll('body *:not(script,svg,style)')).flatMap(el=>[el.title,el.getAttribute('aria-label'),el.placeholder,...Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.data.trim())]).filter(x=>typeof x==='string'&&/[a-z]{3}/i.test(x)&&!/[\u4e00-\u9fff]/.test(x))`)
  for(const w of words)if(!seen.has(w)){seen.add(w)
   if(!/^(Universal|Slicer|FDM|MCP|English|Move|Pivot\.stl|1 +· +Pivot\.stl|14 mm · 0.54 Pa·s · 4 MPa)$/.test(w)&&!/^(Elegoo|Anycubic|Creality|Phrozen|Bambu Lab) /.test(w))untranslated.push([area,w])}
 }
 await click('language');await audit('prepare')
 await click('newPivot');await audit('pivot');await shot('zh-pivot')
 assert.equal(await js('document.getElementById("pivotName").placeholder'),'枢轴名称')
 assert.equal(await js('document.getElementById("pivotName").value'),'枢轴 1')
 for(const id of ['planePivot','pointPivot','facePivot']){
  await click(id)
  assert.match(await js('document.getElementById("pivotHint").textContent'),/[一-龥]/)
 }
 await js('document.getElementById("pivotName").value="Move"')
 await click('confirm')
 assert.equal(await js('document.getElementById("pivotProfile").selectedOptions[0].textContent'),'Move')
 assert.equal(await js('document.getElementById("alignPivot").textContent'),'将 Z 轴朝下对齐')
 await click('language')
 assert.equal(await js('document.getElementById("alignPivot").textContent'),'Align Z down')
 await click('editPivot')
 assert.equal(await js('document.getElementById("pivotName").value'),'Move')
 assert.equal(await js('document.getElementById("pivotName").placeholder'),'Pivot name')
 await click('cancel');await click('language')
 for(const mode of ['Resin','FDM']){
  if(mode==='FDM')await click('FDM')
  for(const tab of ['prepare','support','review']){
   await pick('[data-tab='+tab+']');await audit(tab)
   for(const page of await js('Array.from(document.querySelectorAll("#workModes [data-page]"),b=>b.dataset.page)')){
    await pick('[data-page='+page+']');await audit(page)
    if(page==='mesh')for(const id of await js('Array.from(document.querySelectorAll("[id^=meshTab_]"),b=>b.id)')){
     await click(id);await audit(id)
     if(id==='meshTab_split'){
      await click('processMesh');await audit('cut')
      await click('splitSeal');await audit('openCut')
      assert.match(await js('document.getElementById("splitHint").textContent'),/切面/)
      await click('cancel')
     }
     if(id==='meshTab_thin'){
      await click('processMesh');await until('!!document.getElementById("thinAreas")')
      await click('thinPaint');await audit('brush');await shot('zh-thin')
      assert.match(await js('document.getElementById("thinSize").textContent'),/半径/)
      await click('cancel')
     }
    }
   }
  }
 }
 await click('language')
 assert.equal(await js('document.documentElement.lang'),'en')
 assert.equal(await js('document.getElementById("moveModel").textContent.trim()'),'Move')
 assert.equal((await saved()).parts[0].pivotName,'Move')
 const left=await js(`Array.from(document.querySelectorAll('body *:not(script,svg,style)')).filter(el=>el.getClientRects().length&&!el.closest('#language')).flatMap(el=>[el.title,el.getAttribute('aria-label'),el.placeholder,...Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.data.trim())]).filter(x=>typeof x==='string'&&/[一-龥]/.test(x))`)
 assert.deepEqual(left,[])
 assert.deepEqual(untranslated,[])
 console.log('English and Chinese switching, pivot names, both process panels, split and brush passed')
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,680));app.exit(1)})
setTimeout(()=>{console.log('timeout');app.exit(1)},120000)
