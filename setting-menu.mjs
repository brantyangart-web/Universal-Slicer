import {modelColors} from './model-colors.mjs'
import {tr} from './check-panel.mjs'
import {configFor} from './models.mjs'
import {transferable} from './transfer-setting.mjs'

export function settingMenu({job,locked,apply,toast,number,mark,layoutSelection}){
 const menu=document.createElement('div')
 menu.id='settingMenu'
 menu.popover='manual'
 menu.setAttribute('role','menu')
 document.body.append(menu)
 let copied
 function close(){if(menu.matches(':popover-open'))menu.hidePopover()}
 function open(x,y,title,rows,partIndex){
  close()
  const header=document.createElement('strong')
  header.textContent=title
  menu.replaceChildren(header)
  for(const [id,label,run] of rows){
   const item=document.createElement('button')
   item.type='button';item.id=id;item.textContent=label
   item.setAttribute('role','menuitem')
   item.onclick=()=>{close();if(!locked())run()}
   menu.append(item)
  }
  if(partIndex!==undefined){
   const selected=layoutSelection()
   const targets=selected.includes(partIndex)?selected.slice():[partIndex]
   const current=id=>targets.every(i=>(job().parts[i].colorTag||'none')===id)
   const label=document.createElement('div')
   label.className='tagTitle';label.textContent=tr('Model color','模型颜色')
   if(targets.length>1)label.textContent+=' ('+targets.length+')'
   const grid=document.createElement('div')
   grid.className='colorChoices'
   for(const [id,hex,cn] of [...modelColors,['none',null,'无颜色']]){
    const button=document.createElement('button')
    button.dataset.tag=id
    button.setAttribute('role','menuitemradio')
    button.setAttribute('aria-checked',String(current(id)))
    const dot=document.createElement('i')
    dot.className='modelSwatch'
    if(hex)dot.style.backgroundColor=hex
    button.append(dot,tr(hex?id[0].toUpperCase()+id.slice(1):'No color',cn))
    button.onclick=()=>{close();if(!locked())mark(targets,hex?id:null)}
    grid.append(button)
   }
   menu.append(label,grid)
  }
  menu.showPopover()
  menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-6))+'px'
  menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-6))+'px'
  menu.querySelector('button').focus({preventScroll:true})
 }
 function missing(ids,mode){
  const j=job()
  const n=ids.filter(i=>configFor(j,i).mode!==mode&&!j.parts[i].other).length
  return n?' · '+tr('Create '+mode+' profile','新建 '+mode+' 配置')+' × '+n:''
 }
 function target(i,x,y){
  const j=job()
  if(!j.parts[i]||locked())return
  const setting=copied
  open(x,y,'#'+(i+1)+' · '+j.parts[i].name+(setting?missing([i],setting.mode):''),setting?[
   ['pasteSetting',tr('Paste ','粘贴 ')+setting.text,()=>apply([i],setting)]
  ]:[],i)
 }
 document.addEventListener('contextmenu',e=>{
  const j=job()
  if(locked()||!j.parts.length||e.target.closest('dialog'))return
  const row=e.target.closest('[data-setting-model]')
  if(row){
   e.preventDefault()
   target(+row.dataset.settingModel,e.clientX,e.clientY)
   return
  }
  const input=e.target.closest('.setting')?.querySelector('input[type=number]')
  if(!input||input.disabled||!transferable(j,input.id))return
  e.preventDefault()
  if(!input.value||!Number.isFinite(input.valueAsNumber))return
  const id=input.id==='typeTip'?'tip':input.id,mode=j.mode,source=j.active
  const label=input.getAttribute('aria-label')||input.closest('.setting').firstChild.textContent.trim()
  const unit=input.parentElement.textContent.trim()
  const value=['gap','treeLimit'].includes(id)?Math.round(number(input)):number(input)
  const name=id==='tracerimSpacing'?tr('Rim spacing','边缘间距'):id==='tracespacing'?tr('Interior spacing','内部间距'):label
  const setting={id,mode,value,text:mode+' · '+name+' · '+value+(unit?' '+unit:'')}
  // Commit typed input before the menu takes focus and the panel re-renders.
  input.blur()
  const others=j.parts.map((_,i)=>i).filter(i=>i!==source)
  const rows=[['copySetting',tr('Copy value','复制数值'),()=>{
   copied=setting
   toast(tr('Copied ','已复制 ')+setting.text+tr(' · Right-click a model to paste',' · 右键单击模型粘贴'))
  }]]
  if(others.length)rows.unshift(['copyOthers',tr('Copy to others','复制到其他模型')+' ('+others.length+')'+missing(others,mode),()=>apply(others,setting)])
  open(e.clientX,e.clientY,setting.text,rows)
 })
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))close()},true)
 document.addEventListener('keydown',e=>{
  if(!menu.matches(':popover-open'))return
  e.stopPropagation()
  if(e.key==='Escape'||e.key==='Tab')close()
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   const items=[...menu.querySelectorAll('button')]
   items[(items.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
  }
 },true)
 window.addEventListener('blur',close)
 window.addEventListener('resize',close)
 return {target,available:()=>!!copied,close}
}
