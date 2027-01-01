import {strength,gradeOf,setStrength,grades,resizeResin} from './strength.mjs'
import {tr} from './check-panel.mjs'
import {activePosts} from './models.mjs'
import {dims} from './geometry.mjs'
import {tightPosts} from './contact-fit.mjs'

import {labels,editLibrary,readLibrary,typeTitle} from './strength-library.mjs'
export function strengthUI(state,choose,change,toast,ask,refresh,removeGroup,offsetGroup){
 let library=readLibrary(),match=library?.match||false
 let group=new Set()
 // The desktop library is global. The snapshot travels to workers and
 // offline project agents without changing the geometry of existing posts.
 function sync(){
  if(library)state().j.resinTypes=library.types
 }
 async function editTypes(){
  const {j,locked}=state()
  if(locked)return
  close()
  const result=await editLibrary(ask,j.resinTypes||strength,match,toast)
  if(!result)return
  library=result;match=result.match
  sync();refresh()
 }
 function typeButton(){
  return '<button data-types class="wide editTypes">'+typeTitle()+' · '+tr('Edit defaults','编辑默认值')+'</button>'
 }
 const menu=document.createElement('div')
 menu.id='strengthMenu';menu.hidden=true;document.body.append(menu)
 function close(){menu.hidden=true}
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))close()},true)
 window.addEventListener('blur',close)
 window.addEventListener('resize',close)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!menu.hidden){close();e.stopImmediatePropagation()}
 },true)
 const eligible=p=>p&&!p.stick&&p.owner===state().j.active&&state().j.mode==='Resin'
 function valid(id){
  const {j,links}=state()
  return id<0?!!j.forest?.tips[-id-1]:links.byId.get(id)?.owner===j.active
 }
 function reset(){group.clear();close()}
 function prune(){
  if(!group.has(state().selected))return reset()
  for(const k of group)if(!valid(k))group.delete(k)
  if(group.size<2)reset()
 }
 function ids(){
  const {selected}=state()
  return group.has(selected)?group:new Set(selected&&valid(selected)?[selected]:[])
 }
 function select(list){
  group=new Set(list)
  choose(list.at(-1)||0)
 }
 function region(hits,op){
  if(state().locked)return
  const next=op==='replace'?new Set():new Set(ids())
  for(const id of hits)if(valid(id)){
   if(op==='subtract')next.delete(id)
   else next.add(id)
  }
  select([...next])
 }
 function toggle(id){
  if(!valid(id))return
  const all=new Set(ids())
  if(all.has(id))all.delete(id);else all.add(id)
  select([...all])
 }
 function grade(p){
  const {j,links}=state()
  return gradeOf(p,dims(j,p,links),j.resinTypes)
 }
 function similar(name){
  const {j,locked}=state()
  if(locked)return
  const list=activePosts(j).filter(p=>eligible(p)&&grade(p)===name)
  if(list.length)select(list.map(p=>p.id))
 }
 function apply(name){
  const {j,links,g,locked}=state()
  if(locked)return
  const list=[...ids()].map(k=>links.byId.get(k)).filter(eligible)
  if(!list.length)return
  change(()=>{for(const p of list){
   if(name==='minimum'&&p.bridge){
    resizeResin(j,p,'shaft',j.settings.Resin.minBridge)
   }else if(name!=='minimum')setStrength(j,p,name,match)
  }})
  const {errors,links:next}=state()
  const tight=tightPosts({...j,posts:activePosts(j)},g,errors,next).length
  toast(tr(list.length+' changed · Model totals · '+errors.size+' conflicts · '+tight+' fusion risks · Ctrl+Z to undo',
   '已修改 '+list.length+' 根 · 模型共 '+errors.size+' 处冲突 · '+tight+' 处粘连风险 · Ctrl+Z 撤销'))
 }
 function legend(posts){
  const counts={Light:0,Medium:0,Heavy:0}
  for(const p of posts)if(eligible(p))counts[grade(p)]++
  return '<div class="strengthKey">'+grades.map(k=>'<button data-similar="'+k+'" class="grade'+k+'" '+(!counts[k]?'disabled':'')+'><i></i>'+labels()[k]+' <b>'+counts[k]+'</b></button>').join('')+'</div><p class="hint">'+tr('Box (R) or Lasso (Q) selects a region. Right-click to resize.','使用框选 (R) 或套索 (Q) 选择区域，右键调整尺寸。')+'</p>'
 }
 function sizes(p,shaft=true){
  const {j,links}=state()
  if(!p||!shaft&&j.mode==='FDM')return ''
  const posts=[...ids()].map(id=>links.byId.get(id)).filter(q=>q&&!!q.stick===!!p.stick)
  if(!posts.length)return ''
  const rows=posts.map(q=>({...dims(j,q,links),depth:q.contactDepth??j.settings.Resin.bite}))
  function field(key,label,attr,min,max,step){
   const start=+rows[0][attr].toFixed(4)
   const value=rows.every(row=>Math.abs(row[attr]-start)<.0001)?start:''
   return '<label class="setting">'+label+'<span class="field"><input type="number" data-size="'+key+'" data-start="'+start+'" value="'+value+'" placeholder="—" min="'+min+'" max="'+max+'" step="'+step+'">mm</span></label>'
  }
  const atModel=posts.some(q=>!q.tipLink||q.bridge&&!q.rootLink)
  return '<div class="overrideSizes">'+(shaft?field(p.stick?'stickWidth':'shaft',p.stick?tr('Stick Ø','直杆直径'):tr('Trunk Ø','支柱直径'),'stem',j.mode==='FDM'&&p.stick ? .2 : .1,20,p.bridge&&j.mode==='Resin' ? .01 : .05):'')+
   (atModel&&j.mode==='Resin'?field(p.stick?'stickTip':'contact',p.stick?tr('Stick tips Ø','直杆接触直径'):posts.every(q=>q.bridge)?tr('End tips Ø','两端接触直径'):tr('Contact Ø','接触直径'),'tip',.04,5,.01)+
    field(p.stick?'stickDepth':'depth',p.stick?tr('Stick depth','直杆接触深度'):tr('Contact depth','接触深度'),'depth',0,1,.01):'')+'</div>'
 }
 function editSize(el){
  const {j,links,selected,locked}=state()
  if(locked||el.value==='')return
  const value=Math.max(+el.min,Math.min(+el.max,el.valueAsNumber))
  const name=el.dataset.size
  const key=({stickWidth:'shaft',stickTip:'contact',stickDepth:'depth'})[name]||name
  const list=[...ids()].map(k=>links.byId.get(k)).filter(q=>q&&!!q.stick===name.startsWith('stick'))
  const active=list.filter(q=>key==='shaft'||!q.tipLink||q.bridge&&!q.rootLink)
  if(!active.length||!Number.isFinite(value))return
  const reopen=menu.contains(el)&&!menu.hidden
  const x=menu.offsetLeft,y=menu.offsetTop
  change(()=>{for(const q of active){
   if(j.mode==='Resin')resizeResin(j,q,key,value)
   else if(key==='shaft'){
    q.FDMDiameter=dims(j,{...q,FDMDiameter:value},links).stem
    q.manual=true
   }
  }})
  if(reopen)popup(selected,x,y)
 }
 function controls(p,context=false){
  const set=ids(),n=set.size,{j,links}=state()
  if(n<2&&!eligible(p))return ''
  const list=[...set].map(id=>links.byId.get(id)).filter(Boolean)
  const posts=list.filter(q=>!q.stick),stick=list.find(q=>q.stick)
  const trees=n-list.length
  const head='<div class="strengthPanel"><div class="strengthTitle"><strong>'+tr(n+' selected','已选 '+n+' 根')+'</strong><button data-unselect>'+tr('Clear selection','取消选择')+'</button></div>'
  const tail=(n>1?'<button class="danger wide" data-delete-group>'+tr('Delete selected','删除选中支撑')+'</button>':'')+'</div>'
  const fields=context||n>1?sizes(posts[0])+sizes(stick):''
  if(j.mode==='FDM'||!posts.length){
   const coord=key=>'<label class="setting">'+tr('Offset ','偏移 ')+key+'<span class="field"><input type="number" data-offset="'+key+'" value="0" min="-30" max="30" step=".1">mm</span></label>'
   const offsets=trees?'<p class="hint">'+tr(trees+' tree tips · Set trunk offset','树状触点 '+trees+' 个 · 设置支柱偏移')+'</p>'+coord('X')+coord('Y')+'<button data-offset-apply class="wide">'+tr('Apply to tree tips','应用于树状触点')+'</button>':''
   return head+fields+offsets+tail
  }
  const bridges=posts.filter(q=>q.bridge).length
  const only=bridges===posts.length,mixed=bridges&&!only
  p=eligible(p)?p:posts[0]
  const types=j.resinTypes||strength
  const size=k=>only?types[k].bridge.toFixed(2):types[k].shaft.toFixed(2)+(mixed?' / '+types[k].bridge.toFixed(2):'')
  const which=grade(p),same=labels()[which]
  return head+fields+(stick?'<p class="hint">'+tr('Strength changes skip sticks.','更改强度不影响直杆。')+'</p>':'')+
   '<button class="wide" data-similar="'+which+'">'+tr('Select all '+same,'全选'+same+'支撑')+'</button>'+
   (p.bridge?'<button class="wide" data-bridges>'+tr('Select all bridges','全选桥接支撑')+'</button>':'')+
   (mixed?'<small>'+tr('Ø trunk / bridge · mm','直径 支柱 / 桥接 · mm')+'</small>':'')+
   '<div class="strengthButtons">'+grades.map(k=>'<button data-strength="'+k+'" class="grade'+k+'">'+labels()[k]+'<small>Ø '+size(k)+'</small></button>').join('')+'</div>'+
   (only?'<button data-thin class="wide">'+tr('Use bridge minimum','使用桥接最小直径')+' · '+j.settings.Resin.minBridge.toFixed(2)+' mm</button>':'')+
   '<label><input data-match type="checkbox" '+(match?'checked':'')+'>'+tr('Match type contacts','同步类型接触直径')+'</label>'+
   '<small>'+tr('Tips Ø ','接触直径 ')+grades.map(k=>types[k][only?'bridgeTip':'contact'].toFixed(2)).join(' / ')+' mm</small>'+
   typeButton()+tail
 }
 function bind(root){
  for(const b of root.querySelectorAll('[data-delete-group]'))b.onclick=()=>{
   if(!state().locked&&ids().size>1)removeGroup([...ids()])
  }
  for(const b of root.querySelectorAll('[data-offset-apply]'))b.onclick=()=>{
   const offset=[...root.querySelectorAll('[data-offset]')].map(el=>el.valueAsNumber)
   if(!state().locked&&offset.length===2&&offset.every(n=>Math.abs(n)<=30)){
    close();offsetGroup([...ids()].filter(id=>id<0).map(id=>-id-1),offset)
   }
  }
  for(const b of root.querySelectorAll('[data-types]'))b.onclick=editTypes
  for(const el of root.querySelectorAll('[data-size]')){
   el.onchange=()=>editSize(el)
   el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el.blur()}}
  }
  for(const b of root.querySelectorAll('[data-thin]'))b.onclick=()=>apply('minimum')
  for(const b of root.querySelectorAll('[data-bridges]'))b.onclick=()=>{
   if(!state().locked)select(activePosts(state().j).filter(p=>eligible(p)&&p.bridge).map(p=>p.id))
  }
  for(const b of root.querySelectorAll('[data-similar]'))b.onclick=()=>similar(b.dataset.similar)
  for(const b of root.querySelectorAll('[data-strength]'))b.onclick=()=>apply(b.dataset.strength)
  for(const b of root.querySelectorAll('[data-unselect]'))b.onclick=()=>select([])
  for(const b of root.querySelectorAll('[data-match]'))b.onchange=()=>{
   match=b.checked
   for(const el of document.querySelectorAll('[data-match]'))el.checked=match
  }
 }
 function popup(id,x,y){
  const p=state().links.byId.get(id)
  if(!valid(id))return
  if(!ids().has(id))select([id])
  const tips=[...ids()].filter(k=>k<0)
  if(ids().size===1&&state().j.mode!=='Resin'&&!tips.length)return
  menu.innerHTML=ids().size===1&&p?.stick?'<div class="strengthPanel"><strong>'+tr('Stick','直杆')+' #'+id+'</strong>'+sizes(p)+'</div>':controls(p,true)
  if(tips.length){
   const panel=document.createElement('div')
   panel.className='strengthPanel'
   const row=document.querySelector('#selection .fdmTypes')
   if(!row)return
   panel.append(row.previousElementSibling.cloneNode(true),row.cloneNode(true),row.nextElementSibling.cloneNode(true))
   for(const button of panel.querySelectorAll('button')){
    const target=button.id
    button.removeAttribute('id')
    button.dataset.assign=target
    button.onclick=()=>{close();if(!state().locked)document.getElementById(target)?.click()}
   }
   menu.prepend(panel)
  }
  bind(menu)
  menu.hidden=false
  menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-10))+'px'
  menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-10))+'px'
 }
 return {popup,region,ids,bind,legend,controls,sync,sizes,typeButton,prune,close,reset,toggle,multi:()=>group.size>1&&group.has(state().selected),has:k=>group.has(k)&&group.has(state().selected)}
}
