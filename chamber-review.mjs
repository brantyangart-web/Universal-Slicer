import {repairSummary} from './repair-summary.mjs'
import {markProjection} from './chamber-marks.mjs'
import {tr} from './check-panel.mjs'
import {chamberView} from './chamber-view.mjs'
import {chamberGroups,keepChamber,savingFraction} from './chamber-policy.mjs'

export function shellLegend(){
 return '<div class="shellLegend"><span>'+tr('Wall','实体壁')+'</span><span>'+tr('Chamber','空腔')+'</span><span>'+tr('Filled','填实')+'</span><span>'+tr('Marked','已标记')+'</span></div>'
}
function volume(n){return n<.001?'<0.001':String(+n.toFixed(n<1?3:2))}
export async function reviewChambers($,ask,raw,analysis,layer,settings,startCut,history,pose,processType){
 const {step,ambiguous,solidVolume}=analysis
 let {plan}=analysis,{parts}=plan,lasso=false,feedback=''
 const dialog=$('dialog'),content=$('dialogContent')
 const prompt=ask(tr('Hollow','抽壳'),'',tr('Apply mesh','应用网格'))
 let viewer,selected=-1,cut=startCut
 const undoLabel=$('cancel').textContent
 const filled=i=>!keepChamber(parts[i].volume,i,settings)
 let onKey
 try{
  onKey=e=>{
   if(e.key==='Escape'&&lasso){e.preventDefault();toggleLasso(false);return}
   if(e.target.matches('input[type=number]'))return
   if(e.key==='Delete'&&selected>=0&&!lasso){e.preventDefault();setChoice(selected,false)}
   if(e.key.toLowerCase()==='z'&&e.ctrlKey){e.preventDefault();undo()}
  }
  dialog.classList.add('chamberReview')
  $('cancel').textContent=tr('Back to layers','返回逐层预览')
  content.querySelector('p').remove()
  content.insertAdjacentHTML('beforeend',`
   <div class="cavitySubtitle">${tr('Wall','壁厚')} ${settings.wall} mm  ·  ${tr('Grid','网格')} ${step.toFixed(3)} mm  ·  <span id="cavityTotals"></span></div>
   ${analysis.repair?'<p class="warn">'+repairSummary(analysis.repair)+'</p>':''}
   <div class="cavityLayout">
    <div class="cavityLeft">
     <div class="cavityTools">
      <div class="pair segment"><button id="seeChambers" class="bare">${tr('All chambers','全部空腔')}</button><button id="seeCut" class="bare">${tr('Cutaway','剖面')}</button></div>
      <button id="cavityLasso" aria-pressed="false"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><ellipse cx="12" cy="9" rx="10" ry="6.7"/><circle cx="7" cy="15" r="2.5"/><path d="M7 17c0 6 12 6 12 1"/></svg>${tr('Lasso','套索')}</button>
      <button id="fitCavities">${tr('Fit all','查看全部')}</button>
      <button id="zoomCavity">${tr('Focus','聚焦')}</button>
     </div>
     <div id="cavityView"></div>
     <div id="cavityScrub" hidden><label for="meshSection">${tr('Section','剖面')}</label><input type="range" id="meshSection"><span id="sectionZ"></span></div>
     <div class="cavityLegend">${shellLegend()}<button id="clearMarks">${tr('Clear marks','清空标记')}</button><label id="showFilledLabel"><input type="checkbox" checked id="showFilled"> ${tr('Show filled','显示已填实')}</label></div>
     <div class="hint" id="cavityHint"></div>
    </div>
    <div class="cavityPanel">
     <label class="setting">${tr('Fill below','填充小于')}<span class="field"><input type="number" id="dialogCutoff" step="1" min="0" max="100000000" value="${settings.chamber}">mm³</span></label>
     <div class="pair"><button id="mainCavity">${tr('Keep largest','只留最大')}</button><button id="resetCavities">${tr('Use cutoff','按阈值重置')}</button></div>
     <div id="cavityListLabel"></div><div id="cavityList"></div>
     <div class="pair"><button id="undoCavity">${tr('Undo','撤销')}</button><button id="toggleCavity"></button></div>
    </div>
   </div>
   <div class="cavityNote" id="cavityNote"></div>`)
  viewer=chamberView($('cavityView'),raw,plan,layer,settings,i=>choose(i),drawCut,pose)
  const slider=$('meshSection'),bounds=viewer.box
  slider.min=Math.max(0,Math.floor(bounds.min.z/layer));slider.max=Math.ceil(bounds.max.z/layer)-1
  const layerOf=i=>Math.floor(parts[i].z/layer)
  slider.value=layerOf(0)
  const rows=parts.map((c,i)=>{
   const row=document.createElement('button')
   row.dataset.cavity=i
   row.innerHTML='<i></i><b>#'+(i+1)+'</b><span></span><em></em>'
   row.querySelector('span').textContent=volume(c.volume)+' mm³'
   row.onclick=()=>choose(i,true)
   row.ondblclick=()=>viewer.focus(i)
   $('cavityList').append(row)
   return row
  })
  function height(){
   slider.style.setProperty('--fill',100*(slider.value-slider.min)/Math.max(1,slider.max-slider.min)+'%')
   $('sectionZ').textContent=((+slider.value+.5)*layer).toFixed(2)+' mm'}
  function choose(i,jump=false){
   feedback=''
   selected=i
   if(lasso&&(i<0||filled(i)))toggleLasso(false)
   if(i>=0){
    if(jump&&cut){slider.value=layerOf(i);viewer.slice(+slider.value);height()}
    if(jump&&!cut&&filled(i))$('showFilled').checked=true
    rows[i].scrollIntoView({block:'nearest'})
   }
   render()
  }
  function render(marksOnly=false){
   const {kept,filled:solid}=chamberGroups(parts,settings)
   const manual=Object.keys(settings.choices).length
   const pending=settings.cuts.filter(c=>!filled(c.id)).length
   $('clearMarks').disabled=!settings.cuts.length
   const cm=kept.reduce((n,i)=>n+parts[i].volume,0)/1000
   $('cavityTotals').textContent=tr(kept.length+' kept · '+solid.length+' filled · '+cm.toFixed(2)+' cm³ hollow', '保留 '+kept.length+' · 填实 '+solid.length+' · 空腔 '+cm.toFixed(2)+' cm³')
   const share=savingFraction(cm*1000,solidVolume,ambiguous)
   const known=!pending&&share!==null
   if(known)$('cavityTotals').textContent+=tr(' · ≈'+(100*share).toFixed(1)+'% saved',' · 约节省 '+(100*share).toFixed(1)+'%')
   if(pending)$('cavityTotals').textContent=tr(kept.length+' kept · '+solid.length+' filled · '+pending+(pending===1?' red mark':' red marks')+' · Volume updates on Apply','保留 '+kept.length+' · 填实 '+solid.length+' · 红色标记 '+pending+' 个 · 应用后计算体积')
   $('cavityListLabel').textContent=tr('Chambers ('+parts.length+')','空腔 ('+parts.length+')')+(manual?tr(' · '+manual+' manual',' · 手动 '+manual):'')
   if(marksOnly!==true)for(const [i,row] of rows.entries()){
    row.querySelector('span').textContent=volume(parts[i].volume)+' mm³'
    row.classList.toggle('filled',filled(i))
    row.setAttribute('aria-pressed',String(i===selected))
    row.querySelector('em').textContent=(settings.choices[i]!==undefined?'* ':'')+(filled(i)?tr('Fill','填实'):tr('Keep','保留'))
   }
   $('cavityLasso').disabled=!kept.length
   if(lasso&&(selected<0||filled(selected)))toggleLasso(false)
   $('zoomCavity').disabled=$('toggleCavity').disabled=selected<0
   $('toggleCavity').textContent=selected>=0&&filled(selected)?tr('Restore','恢复空腔'):tr('Fill · Del','填实 · Del')
   $('toggleCavity').className=selected>=0&&filled(selected)?'restore':'fill'
   $('undoCavity').disabled=!history.length&&!settings.cuts.length
   $('toggleCavity').disabled=selected<0||lasso
   $('resetCavities').disabled=!manual
   $('confirm').disabled=!kept.length
   $('cavityNote').textContent=!kept.length?tr('All cavities filled. Restore one to hollow the model.','已填实所有空腔。至少恢复一个空腔才能抽壳。'):
    (ambiguous?tr(ambiguous+' open outlines. Check the mesh. ',ambiguous+' 处轮廓开放，请检查网格。'):'')+tr('Check drain holes and supports afterward.','请重新检查排液孔和支撑。')
   if(pending)$('cavityNote').textContent=tr('Apply fills the red areas and any smaller pockets they separate. Recheck drains and supports.','应用后将填实红色区域及被分离的小腔。请复查排液和支撑。')
   if(kept.length&&known&&processType==='Resin'){
    const hint=cm<1||share<.25?tr('Small saving. Consider staying solid unless peel is high.','节省较少，除非剥离力较大，否则建议保留实心。'):tr('Worth comparing with solid.','可考虑抽壳。')
    $('cavityNote').textContent=hint+tr(' Vent each chamber from its first layer and add a second drain. Recheck supports.','每个空腔从首层起就要通气，并加第二个排液孔。请复查支撑。')
   }
   $('cavityNote').classList.toggle('warn',!kept.length||!!ambiguous)
   hint()
   viewer.update(selected,$('showFilled').checked)
  }
  function hint(){
   const label=$('cavityHint')
   label.classList.toggle('warn',!!feedback)
   label.textContent=feedback||(lasso?
    tr('Lasso #'+(selected+1)+(cut?' · Below section':' · Through chamber')+' · Draw more loops or middle-drag to orbit. Ctrl+Z undoes. Esc exits.',
       '套索 #'+(selected+1)+(cut?' · 仅剖面下方':' · 贯穿此空腔')+' · 可连续圈选，中键旋转。Ctrl+Z 撤销，Esc 退出。'):
    cut?tr('Click a colored section to select a chamber. Drag to orbit.','单击彩色截面选择空腔，拖动旋转。'):
    tr('Select a chamber. Lasso a narrow neck to fill its pocket, or Delete to fill the whole chamber.','选择空腔。用套索圈住细颈以填实小腔，或按 Delete 填实整个空腔。'))
  }
  function toggleLasso(on){
   lasso=on;feedback=''
   $('cavityLasso').setAttribute('aria-pressed',String(on))
   viewer.lasso(on);hint()
   $('toggleCavity').disabled=selected<0||on
  }
  function record(){
   history.push({choices:{...settings.choices},cuts:settings.cuts,selected})
   if(history.length>50)history.shift()
  }
  function drawCut(stroke){
   if(!lasso||selected<0||filled(selected))return
   const next={...stroke,pose:pose.slice()}
   if(!markProjection(next,pose)){feedback=tr('Draw a wider loop.','请画大一些。');hint();return}
   record();settings.cuts=settings.cuts.concat(next)
   feedback='';render(true)
  }
  function undo(){
   const entry=history.pop()
   if(entry){
    settings.choices=entry.choices;settings.cuts=entry.cuts;selected=entry.selected
   }else if(settings.cuts.length){
    selected=settings.cuts.at(-1).id
    settings.cuts=settings.cuts.slice(0,-1)
   }else return
   feedback='';render()
  }
  $('clearMarks').onclick=()=>{
   if(!settings.cuts.length)return
   record();settings.cuts=[];feedback='';render(true)
  }
  function setChoice(i,keep){
   if(i<0||keep===!filled(i))return
   record();settings.choices[i]=keep;render()
  }
  function mode(next){
   cut=next
   $('seeChambers').classList.toggle('on',!cut);$('seeCut').classList.toggle('on',cut)
   $('cavityScrub').hidden=!cut;$('showFilledLabel').hidden=cut
   toggleLasso(false)
   if(selected>=0&&cut)slider.value=layerOf(selected)
   height();viewer.mode(cut,+slider.value);render()
  }
  slider.oninput=()=>{height();viewer.scrub(+slider.value)}
  const largest=ids=>ids.reduce((best,i)=>best<0||parts[i].volume>parts[best].volume?i:best,-1)
  $('cavityLasso').onclick=()=>{
   if(!lasso&&(selected<0||filled(selected)))choose(largest(chamberGroups(parts,settings).kept))
   if(selected>=0)toggleLasso(!lasso)
  }
  $('mainCavity').onclick=()=>{
   const main=largest(parts.map((_,i)=>i))
   record();settings.choices=Object.fromEntries(parts.map((_,i)=>[i,i===main]));render()
  }
  $('resetCavities').onclick=()=>{record();settings.choices={};render()}
  $('undoCavity').onclick=undo
  $('toggleCavity').onclick=()=>setChoice(selected,filled(selected))
  $('showFilled').onchange=render
  $('fitCavities').onclick=()=>viewer.fit()
  $('zoomCavity').onclick=()=>{if(selected>=0){choose(selected,true);viewer.focus(selected)}}
  $('seeChambers').onclick=()=>mode(false)
  $('seeCut').onclick=()=>mode(true)
  const el=$('dialogCutoff')
  el.oninput=el.onchange=()=>{if(el.value!==''){settings.chamber=Math.min(+el.max,Math.max(0,+el.value));render()}}
  el.onchange=()=>{el.oninput();el.value=settings.chamber}
  document.addEventListener('keydown',onKey,true)
  mode(cut)
  const apply=await prompt
  return {apply,layer:cut?+slider.value:selected>=0?layerOf(selected):null}
 }finally{
  document.removeEventListener('keydown',onKey,true)
  viewer?.dispose()
  if(dialog.open)$('cancel').click()
  content.inert=false;$('cancel').disabled=false
  $('cancel').textContent=undoLabel;$('confirm').disabled=false
  dialog.classList.remove('chamberReview')
 }
}

