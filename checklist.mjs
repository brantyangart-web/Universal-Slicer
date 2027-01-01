import {solvedPoints} from './markers.mjs'
// A modeless panel. Keep scan ordinals stable as individual rows resolve.
export function checklist($,actions){
 const panel=$('islandPanel'),grip=$('islandGrip'),viewport=$('viewport'),rows=$('islandRows')
 let current=-1,ids=[],points=[],faces=[],scan=null,drag=null
 function constrain(left,top){
  panel.style.left=Math.max(0,Math.min(left,viewport.clientWidth-panel.offsetWidth))+'px'
  panel.style.top=Math.max(0,Math.min(top,viewport.clientHeight-panel.offsetHeight-72))+'px'
 }
 new ResizeObserver(()=>{
  if(!panel.hidden&&panel.style.left)constrain(panel.offsetLeft,panel.offsetTop)
 }).observe(viewport)
 new ResizeObserver(()=>{
  if(!panel.hidden&&panel.offsetTop+panel.offsetHeight>viewport.clientHeight-72)constrain(panel.offsetLeft,panel.offsetTop)
 }).observe(panel)
 grip.onpointerdown=e=>{
  if(e.button||e.target.closest('button'))return
  drag=[panel.offsetLeft-e.clientX,panel.offsetTop-e.clientY]
  grip.setPointerCapture(e.pointerId)
 }
 grip.onpointermove=e=>{if(drag)constrain(drag[0]+e.clientX,drag[1]+e.clientY)}
 grip.onlostpointercapture=()=>drag=null
 function show(open=true){
  panel.hidden=!open
  $('islandToggle').classList.toggle('on',open)
  if(open){
   $('islandBody').hidden=false
   if(panel.style.left)constrain(panel.offsetLeft,panel.offsetTop)
  }
 }
 $('islandToggle').onclick=()=>show(panel.hidden)
 $('closeList').onclick=()=>show(false)
 $('foldList').onclick=()=>{$('islandBody').hidden=!$('islandBody').hidden}
 $('rescan').onclick=()=>$('scan').click()
 $('fixAll').onclick=()=>$('fix').click()
 function highlight(scroll=false){
  const index=ids.indexOf(current)
  const face=faces[index],info=$('islandFace')
  $('deleteIsland').disabled=$('placeIsland').disabled=!face
  $('solveIsland').disabled=info.hidden=index<0
  info.textContent=face?'Surface Z · '+face[2].toFixed(3)+' mm':'No surface found in this layer'
  info.classList.toggle('warn',!face)
  info.title=face?'Contact XYZ · '+face.map(n=>n.toFixed(3)).join(', ')+' mm':'Inspect this cut or mark the island solved.'
  rows.querySelector('.on')?.classList.remove('on')
  if(index>=0){
   const b=rows.children[index]
   b.classList.add('on')
   if(scroll)b.scrollIntoView({block:'nearest'})
   actions.target(face,points[index][2])
  }else actions.target(null)
 }
 function focus(i){
  if(actions.locked()||!points[i])return
  current=ids[i]
  show()
  // Keep the camera target clear even if the panel was dragged to the middle.
  const x=viewport.clientWidth/2,y=viewport.clientHeight/2
  if(panel.offsetLeft<x+30&&panel.offsetLeft+panel.offsetWidth>x-30&&panel.offsetTop<y+30&&panel.offsetTop+panel.offsetHeight>y-30){
   panel.style.left='';panel.style.top=''
  }
  actions.focus(i);highlight(true)
 }
 $('nextIsland').onclick=()=>{
  const i=ids.findIndex(id=>id>current)
  focus(i<0?0:i)
 }
 $('prevIsland').onclick=()=>{
  const i=ids.findLastIndex(id=>id<current)
  focus(i<0?ids.length-1:i)
 }
 $('placeIsland').onclick=()=>{
  const i=ids.indexOf(current)
  if(i>=0&&!actions.locked())actions.add(i)
 }
 $('solveIsland').onclick=()=>{
  if(ids.includes(current)&&!actions.locked())actions.solve(current)
 }
 rows.onclick=e=>{
  const b=e.target.closest('[data-layer]')
  if(b)focus(+b.dataset.layer)
 }
 function solvedList(parts,active){
  const list=$('solvedRows')
  list.replaceChildren()
  for(const [id,part] of parts.entries()){
   if(id!==active)continue
   for(const [i,p] of solvedPoints(part).entries()){
    const b=document.createElement('button'),label=document.createElement('span')
    b.title=part.name+' · '+p.map(n=>n.toFixed(3)).join(', ')+' mm'
    label.textContent=(parts.length>1?(id+1)+' · ':'')+'Z '+p[2].toFixed(3)+' mm'
    const xy=document.createElement('small')
    xy.textContent='X '+p[0].toFixed(2)+'   Y '+p[1].toFixed(2)
    label.append(xy)
    b.append(label,'Restore')
    b.onclick=()=>actions.restore(id,i)
    list.append(b)
   }
  }
  $('solvedGroup').hidden=!list.childElementCount
  $('solvedCount').textContent='Solved manually · '+list.childElementCount
 }
 function update(review,items,ordinals,height,contacts,parts,active){
  if(scan!==review){current=-1;scan=review;rows.scrollTop=0}
  ids=ordinals;points=items;faces=contacts
  solvedList(parts,active)
  $('remaining').textContent=items.length
  $('islandCount').textContent=items.length||''
  $('fixAll').disabled=$('nextIsland').disabled=$('prevIsland').disabled=!items.length
  const top=rows.scrollTop
  rows.replaceChildren()
  const fragment=document.createDocumentFragment()
  for(const [i,p] of items.entries()){
   const b=document.createElement('button'),label=document.createElement('span')
   b.dataset.layer=i;b.textContent='#'+(ids[i]+1)
   b.title='Focus island '+(ids[i]+1)+' · '+(faces[i]?'Surface XYZ '+faces[i].map(n=>n.toFixed(3)).join(', ')+' mm':'No surface found')
   label.textContent='L'+Math.max(1,Math.floor(p[2]/height)+1)+' · '+p[2].toFixed(3)+' mm'
   b.append(label);fragment.append(b)
  }
  rows.append(fragment)
  if(!items.length){
   const note=document.createElement('p');note.className='hint'
   note.textContent=review?'No markers left. Check again after edits.':'Check the layers to list unsupported areas.'
   rows.append(note)
  }
  rows.scrollTop=top
  highlight()
 }
 return {show,update,region:()=>scan?.regions[current],selected:()=>ids.indexOf(current)}
}
