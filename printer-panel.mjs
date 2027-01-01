import {printers,buildVolume,arrange} from './printers.mjs'

export function printerPanel(j,view,field){
 const volume=buildVolume(j),outside=view.overflow()
 const groups=['Resin','FDM'].map(mode=>`<optgroup label="${mode}">${printers.filter(p=>p.mode===mode).map(p=>
  `<option value="${p.name}">${p.name}</option>`).join('')}</optgroup>`).join('')
 return `<div class="group printer" data-pane="printer">
  <h3>Printer<span>Whole plate</span></h3>
  <select id="printer" aria-label="Printer">
   <option value="">No size limit</option>
   <option value="custom">Custom size</option>${groups}
  </select>
  <p class="hint">Printer and custom size are remembered automatically.</p>
  ${volume?`
   ${j.printer==='custom'?volume.map((n,i)=>field('plate'+i,['Width X','Depth Y','Height Z'][i],n,1,5000,.1)).join(''):
   `<div class="volume">X × Y × Z <strong>${volume.join(' × ')} mm</strong></div>`}
   <p class="${outside.length?'warn':'positive'}">${outside.length?'Outside build volume · '+outside.join(', '):'All models, supports and rafts fit within the bounds.'}</p>
   <div class="pair"><button id="framePlate">View plate</button><button id="arrange" title="Move all models with their supports and rafts in XY. Leave 3 mm between footprints.">${j.parts.length>1?'Arrange all':'Center on plate'}</button></div>
  `:''}
  <button class="wide" id="savePrinter">Save as default · ${j.mode}</button>
  <p class="hint">${j.mode==='FDM'?'Also saves layer height, nozzle diameter and FDM support types for new jobs.':'Also saves layer height for new jobs.'}</p>
 </div>`
}

export function bindPrinter($,j,view,update,move,toast){
 const select=$('printer')
 select.value=j.printer||''
 select.onchange=()=>{
  const size=buildVolume(j)
  const saved=j.customVolume
  update(select.value,select.value==='custom'?(saved||size||[220,120,220]).slice():saved)
 }
 if(!buildVolume(j))return
 if(j.printer==='custom')for(const i of [0,1,2]){
  const el=$('plate'+i)
  el.onchange=()=>{
   const values=j.customVolume.slice()
   values[i]=Math.max(1,Math.min(5000,Number(el.value)||values[i]))
   update('custom',values)
  }
 }
 $('framePlate').onclick=view.framePlate
 $('arrange').onclick=()=>{
  const delta=arrange(buildVolume(j),view.footprints())
  if(!delta)return toast('No room for these rows. Try manual placement or a larger plate.')
  move(delta)
 }
}
