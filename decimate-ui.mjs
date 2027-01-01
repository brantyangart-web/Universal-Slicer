import {tr} from './check-panel.mjs'
import {agentView} from './agent-view.mjs'
import {world} from './geometry.mjs'
import {applyDecimation} from './decimate-output.mjs'

export async function previewDecimation($,ask,raw,pose){
 const worker=new Worker('mesh-worker.js',{type:'module'})
 const dialog=$('dialog'),confirm=$('confirm'),box=$('dialogContent')
 const viewer=agentView(world(raw,pose)),total=raw.length/9
 const fmt=n=>n.toLocaleString()
 let running=false,started=false,requested=50,shown=null,original=false
 const prompt=ask(tr('Decimate','减面'),'',tr('Apply mesh','应用网格'))
 try{
  dialog.classList.add('decimateReview')
  confirm.disabled=true
  box.querySelector('p').remove()
  box.insertAdjacentHTML('beforeend',`
   <div class="decimateHead">
    <div id="reduceCount" role="status"></div>
    <button id="showSource" aria-pressed="false">${tr('Original','原始')}</button>
    <button id="showWire" aria-pressed="false">${tr('Wireframe','线框')}</button>
   </div>
   <div id="reducePreview"><span id="reduceBusy"></span></div>
   <div class="reduceRow">
    <label for="reduceSlider">${tr('Keep triangles','保留面数')}</label>
    <input type="range" id="reduceSlider" value="50" min="0.1" max="100" step="0.1">
    <label class="setting"><span class="field"><input type="number" aria-label="${tr('Keep percent','保留百分比')}" id="reduceNumber" min="0.1" max="100" step="0.1" value="50">%</span></label>
   </div>
   <div class="hint">${tr('Drag to orbit. Scroll to zoom. Open edges stay fixed, so the count can differ from the target. Check contacts afterward.','拖动旋转，滚轮缩放。保留开放边界，实际面数可能与目标不同。请检查触点。')}</div>`)
  $('reducePreview').prepend(viewer.canvas)
  const slider=$('reduceSlider'),entry=$('reduceNumber'),status=$('reduceBusy'),count=$('reduceCount')
  const wire=$('showWire'),source=$('showSource')
  function render(){
   source.setAttribute('aria-pressed',String(original))
   viewer.decimation(original?null:shown?.indices||null,wire.getAttribute('aria-pressed')==='true')
   const n=original||!shown?total:shown.faces
   count.textContent=fmt(total)+' → '+fmt(n)+tr(' triangles',' 个三角面')+' · '+(n*100/total).toFixed(1)+'%'
   count.setAttribute('aria-busy',String(running))
   confirm.disabled=original||running||!shown||shown.percent!==requested||!shown.faces||shown.faces>=total
  }
  function send(){
   if(running)return
   running=true
   status.hidden=false
   status.textContent=started?tr('Updating…','正在更新…'):tr('Preprocessing…','预处理中…')
   const input=started?undefined:raw.slice()
   worker.postMessage({op:'decimate',raw:input,options:{percent:requested}},input?[input.buffer]:[])
   started=true
  }
  function error(message){
   status.hidden=false;status.textContent=message;confirm.disabled=true
   count.setAttribute('aria-busy','false')
  }
  worker.onerror=e=>error(e.message)
  worker.onmessage=({data})=>{
   if(data.error)return error(data.error)
   if(data.progress!==undefined){
    status.textContent=tr('Preprocessing ','预处理 ')+Math.round(data.progress*100)+'%'
    return
   }
   running=false
   shown=data.result
   if(shown.percent!==requested)send()
   else status.hidden=true
   render()
  }
  function request(n){
   if(!Number.isFinite(n))return
   requested=Math.max(.1,Math.min(100,Math.round(n*10)/10))
   slider.value=requested
   slider.style.setProperty('--fill',requested+'%')
   original=false
   if(shown?.percent!==requested)send()
   if(!running)render()
   else{
    source.setAttribute('aria-pressed','false')
    count.setAttribute('aria-busy','true')
    confirm.disabled=true
   }
  }
  slider.oninput=()=>{request(slider.valueAsNumber);entry.value=requested}
  entry.oninput=()=>request(entry.valueAsNumber)
  entry.onchange=()=>{entry.oninput();entry.value=requested}
  source.onclick=()=>{original=!original;render()}
  wire.onclick=()=>{wire.setAttribute('aria-pressed',String(wire.getAttribute('aria-pressed')!=='true'));render()}
  request(50);render()
  if(!await prompt||confirm.disabled)return
  // Expand exactly the index buffer the user approved. No second reduction.
  return {raw:applyDecimation(raw,shown.indices),changed:true}
 }finally{
  worker.terminate();viewer.dispose()
  confirm.disabled=false;dialog.classList.remove('decimateReview')
 }
}
