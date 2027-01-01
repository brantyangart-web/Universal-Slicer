const {app,dialog,BrowserWindow}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=process.argv[2],phase=process.argv[3]
app.setPath('userData',dir)
process.argv.push('--test-window')
dialog.showMessageBoxSync=()=>1
const release='./release/'+require('./package.json').version+'/Universal Slicer/resources/app'
require(phase==='set'?'./dist/main.cjs':phase==='packaged'?release:path.join(dir,'next','main.cjs'))
app.whenReady().then(async()=>{
 const web=BrowserWindow.getAllWindows()[0].webContents
 web.setBackgroundThrottling(false)
 web.on('console-message',e=>{if(e.level==='error')console.log(e.message.slice(0,240))})
 const js=s=>web.executeJavaScript(s,true)
 await new Promise(r=>web.once('did-finish-load',r))
 await js('window.q=id=>document.getElementById(id);true')
 const click=id=>js('q("'+id+'").click()')
 const change=(id,value)=>js('(()=>{const a=q("'+id+'");a.value='+JSON.stringify(value)+';a.dispatchEvent(new Event("change"))})()')
 const file=path.join(dir,'printer-defaults.json')
 if(phase==='set'){
  await change('printer','Elegoo Saturn 4 Ultra 16K')
  assert.equal(JSON.parse(fs.readFileSync(file)).Resin.printer,'Elegoo Saturn 4 Ultra 16K')
  await change('layer',.035)
  await click('savePrinter')
  await click('FDM')
  assert.deepEqual(await js('["gap","presetGapLight","presetGapMedium","presetGapHeavy"].map(k=>+q(k).value)'),[1,1,1,0])
  assert.equal(await js('q("fdmMedium").getAttribute("aria-pressed")'),'true')
  await change('printer','custom')
  for(const [i,n] of [264.5,255,331].entries())await change('plate'+i,n)
  await change('layer',.08);await change('gap',-2);await change('nozzle',.6)
  await change('presetGapMedium',3);await change('presetTipMedium',.72)
  await click('savePrinter')
  const {tip,contactType,contactPresets,...saved}=JSON.parse(fs.readFileSync(file)).FDM
  assert.equal(contactType,'Medium');assert.equal(tip,.9);assert.deepEqual(contactPresets.Medium,{tip:.72,gap:3})
  assert.deepEqual(saved,{printer:'custom',customVolume:[264.5,255,331],layer:.08,gap:-2,nozzle:.6})
  console.log('Automatic printer persistence and two process defaults saved')
 }else{
  const before=fs.readFileSync(file,'utf8')
  const read=()=>js('["printer","plate0","plate1","plate2","layer","nozzle","gap"].map(k=>q(k)?.value||"")')
  const fdm=['custom','264.5','255','331','0.08','0.6','-2']
  assert.deepEqual(await read(),fdm)
  assert.deepEqual(await js('["presetTipMedium","presetGapMedium","typeTip"].map(k=>+q(k).value)'),[.72,3,.9])
  const {newJob,project,stl,triangles}=await import('./geometry.mjs')
  const {BoxGeometry}=await import('three')
  const raw=triangles(new BoxGeometry(8,8,8))
  const load=async(name,buffer)=>{
   const encoded=Buffer.from(buffer).toString('base64')
   await js(`(()=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.fromBase64('${encoded}')],'${name}'));q('picker').files=d.files;q('picker').dispatchEvent(new Event('change'))})()`)
   for(let i=0;i<100;i++){
    if(await js('q("dialog").open'))await click('confirm')
    await new Promise(r=>setTimeout(r,60))
    if(await js('q("busy").hidden&&!q("dialog").open'))break
   }
  }
  await load('Box.stl',stl(raw))
  assert.match(await js('q("name").textContent'),/Box/)
  assert.deepEqual(await read(),fdm)
  assert.deepEqual(await js('["presetTipMedium","presetGapMedium","typeTip"].map(k=>+q(k).value)'),[.72,3,.9])
  await click('Resin')
  assert.deepEqual((await read()).slice(0,5),['Elegoo Saturn 4 Ultra 16K','','','','0.035'])
  const projectJob=newJob('Other',raw)
  projectJob.printer='Elegoo Mars 5 Ultra'
  await load('Other.uslice',project(projectJob))
  assert.equal((await read())[0],projectJob.printer)
  assert.equal((await read())[4],'0.05')
  await load('Next.stl',stl(raw))
  assert.equal((await read())[0],'Elegoo Saturn 4 Ultra 16K')
  assert.equal(fs.readFileSync(file,'utf8'),before)
  console.log('Relaunch, custom size, both presets, fresh STL, saved project isolation and next STL passed')
 }
 app.exit(0)
}).catch(e=>{console.log(e.stack.slice(0,800));app.exit(1)})
setTimeout(()=>app.exit(1),30000)
