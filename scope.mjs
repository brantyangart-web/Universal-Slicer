import {modelSwatch} from './model-colors.mjs'
import {configFor} from './models.mjs'

export function modelList($,j,tab,actions){
 const el=$('models')
 if(el.matches(':popover-open'))el.hidePopover()
 if(j.parts.length<2){el.replaceChildren();return}
 const y=$('scopeList')?.scrollTop||0
 el.innerHTML='<h3>Active model<span>'+(j.active+1)+' of '+j.parts.length+'</span></h3><div id="scopeList"></div><p class="hint">Right-click a support value to copy it, then right-click a model here to paste.</p>'
 const counts=new Map()
 for(const p of j.posts)counts.set(p.owner,(counts.get(p.owner)||0)+1)
 j.parts.forEach((part,i)=>{
  const row=document.createElement('label'),name=document.createElement('button'),info=document.createElement('span')
  name.setAttribute('aria-pressed',String(i===j.active))
  name.textContent=(i+1)+' · '+part.name
  name.title='Edit support settings and raft for '+part.name
  name.onclick=e=>{e.preventDefault();if(el.matches(':popover-open'))el.hidePopover();actions.choose(i,e)}
  const selected=actions.selected?.includes(i)??(j.active===i)
  name.setAttribute('aria-pressed',String(selected))
  row.classList.toggle('on',selected)
  info.textContent=(counts.get(i)||0)+' tips'+(configFor(j,i).raft?' · Raft':'')
  row.dataset.settingModel=i
  row.append(name,info)
  const swatch=modelSwatch(part)
  if(swatch)row.append(swatch)
  $('scopeList').append(row)
 })
 $('scopeList').scrollTop=y
}
