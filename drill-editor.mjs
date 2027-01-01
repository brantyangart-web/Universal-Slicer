import {tr} from './check-panel.mjs'
import {drillLegend,drillLabel} from './drill-view.mjs'
import {drillDraft} from './drill-draft.mjs'

export function drillEditor($,state,values,{number,toast}){
 const draft=drillDraft()
 const size=()=>draft.holes[draft.selected]||values()
 const canEdit=()=>!state().busy&&!state().view.dragging()
 function content(field,button){
  return '<div class="group borePanel" id="meshTools" data-pane="mesh">'+
   '<div class="boreHeader"><h3>'+tr('Drain holes','排液孔')+'</h3>'+
   '<label><input type="checkbox" id="boreXray"> '+tr('X-ray','透视')+'</label></div>'+
   '<div id="boreXrayKey" hidden>'+drillLegend()+'</div>'+
   '<div class="boreLine"><strong id="boreTarget"></strong>'+button('newBore','plus',tr('New hole','新孔'),'bare')+'</div>'+
   field('mesh_diameter',tr('Hole diameter','孔径'),size().diameter,.2,100,.1)+
   field('mesh_depth',tr('Depth · 0 auto','深度 · 0 自动'),size().depth,0,1000,.5)+
   '<div id="boreReadout" role="status"></div>'+
   '<div class="boreLine"><strong id="boreCount"></strong>'+
   button('undoBore','undo-2',tr('Undo','撤销'),'bare')+
   button('clearBores',null,tr('Clear all','清空'),'bare danger')+'</div>'+
   '<div id="boreList" aria-label="'+tr('Pending holes','待打孔位')+'"></div>'+
   '<p class="hint">'+tr('Click a face to add. Click a hole to edit, drag to move, or press Delete to remove it.','单击表面加孔。单击孔位编辑，拖动移位，按 Delete 删除。')+'</p>'+
   '<div class="pair">'+button('cancelBore',null,tr('Cancel','取消'))+button('processMesh',null,tr('Preview holes','预览打孔'),'primary')+'</div></div>'
 }
 function row(){
  const div=document.createElement('div')
  div.innerHTML='<button class="bare"><b></b><span></span><small></small></button>'+
   '<button class="icon danger"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/></svg></button>'
  const [pick,del]=div.children
  pick.onclick=()=>{if(canEdit())select(+pick.dataset.bore)}
  del.onclick=()=>{if(canEdit())remove(+del.dataset.deleteBore)}
  return div
 }
 function render(focus=-1,sync=true){
  const {holes,selected}=draft
  state().view.drills(holes,selected)
  $('processMesh').disabled=$('clearBores').disabled=!holes.length
  $('undoBore').disabled=$('undo').disabled=!draft.canUndo
  $('redo').disabled=!draft.canRedo
  $('boreCount').textContent=tr('Holes','孔位')+' · '+holes.length
  $('boreTarget').textContent=selected>=0?tr('Editing #','编辑 #')+(selected+1):tr('New hole size','新孔尺寸')
  $('newBore').hidden=selected<0
  if(sync)for(const key of ['depth','diameter'])$('mesh_'+key).value=size()[key]
  const list=$('boreList')
  list.hidden=!holes.length
  while(list.children.length>holes.length)list.lastChild.remove()
  for(const [i,h] of holes.entries()){
   if(!sync&&i!==selected)continue
   if(!list.children[i])list.append(row())
   const div=list.children[i],[pick,del]=div.children
   pick.dataset.bore=i;del.dataset.deleteBore=i
   div.classList.toggle('current',i===selected)
   pick.setAttribute('aria-pressed',String(i===selected))
   pick.title=drillLabel(h.path,true)
   pick.children[0].textContent='#'+(i+1)
   pick.children[1].textContent='Ø '+h.diameter+' mm'
   pick.children[2].textContent=(h.depth?'':tr('Auto ','自动 '))+h.path.reach.toFixed(2)+' mm'
   pick.dataset.status=h.path.status
   del.title=tr('Delete hole #','删除孔 #')+(i+1)
   del.setAttribute('aria-label',del.title)
  }
  const target=list.children[focus]
  if(target){
   if(target.offsetTop<list.scrollTop)list.scrollTop=target.offsetTop
   else if(target.offsetTop+target.offsetHeight>list.scrollTop+list.clientHeight)
    list.scrollTop=target.offsetTop+target.offsetHeight-list.clientHeight
  }
 }
 function select(i){
  draft.select(i)
  render(i)
 }
 function remove(i=draft.selected){
  if(i<0||!canEdit())return
  draft.remove(i);render(draft.selected)
 }
 function undo(redo=false){
  if(!canEdit())return
  draft.undo(redo);render(draft.selected)
 }
 function add(hit){
  if(!hit){select(-1);return}
  if(draft.holes.length>=64)return toast(tr('Preview these 64 holes before adding more.','请先预览这 64 个孔。'))
  const {diameter,depth}=values()
  const h={point:hit.point.toArray(),normal:hit.face.normal.toArray(),diameter,depth}
  try{h.path=state().view.drillPath(h)}catch(e){return toast(tr(e.message,'未找到出口，请更换孔位或指定深度。'))}
  draft.add(h);render(draft.holes.length-1)
 }
 function move(h){
  if(h)draft.edit(h)
  render(draft.selected)
 }
 function bind(){
  for(const k of ['diameter','depth']){
   const input=$('mesh_'+k)
   let gesture
   function update(){
    if(!canEdit())return
    const next=number(input),current=size()
    if(next===current[k])return
    if(draft.selected<0){values()[k]=next;return}
    const h={...current,[k]:next}
    try{h.path=state().view.drillPath(h)}catch(e){toast(e.message);return}
    draft.edit(h,gesture??={})
    render(-1,false)
   }
   input.oninput=()=>{if(input.value!=='')update()}
   input.onchange=()=>{update();input.value=size()[k];gesture=null}
   input.onblur=()=>{gesture=null}
  }
  $('newBore').onclick=()=>{if(canEdit())select(-1)}
  $('undoBore').onclick=()=>undo()
  $('clearBores').onclick=()=>{if(canEdit()){draft.clear();render()}}
  render(draft.selected)
 }
 return {content,bind,add,select,remove,undo,move,reset:draft.reset,
  get holes(){return draft.holes},get editing(){return draft.selected},
  get diameter(){return values().diameter},get depth(){return values().depth}}
}
