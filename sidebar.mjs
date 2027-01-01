import {tr} from './check-panel.mjs'
const pages={
 prepare:[['layout','Placement','摆放'],['mesh','Mesh tools','网格工具'],['printer','Printer','打印机'],['files','Models','模型']],
 support:[['auto','Auto','自动'],['trace','Overhangs','悬垂'],['size','Settings','设置'],['raft','Raft','底筏']],
 review:[['warnings','Warnings','警告'],['pull','Pull','剥离'],['islands','Islands','孤岛'],['repair','Repairs','修复']]
}
export function sidebar($,get){
 const active={prepare:'layout',support:'auto',review:'warnings'}
 const bar=$('workModes'),scroll=document.querySelector('.scroll')
 function choose(page){
  const {tab,busy,reset,clear,trace}=get()
  if(busy)return
  if(page!==active[tab]){
   if(tab==='prepare')reset()
   if(tab==='support')trace()
  }
  active[tab]=page
  if(tab==='support'&&$('selection'))clear()
  update(true)
  get().redrawCut?.()
  if(page==='trace')$('traceOptions').open=true
 }
 function update(top=false){
  const {j,tab,draft}=get()
  if(j.mode!=='Resin'&&active.review==='pull')active.review='warnings'
  const page=active[tab]
  const selected=tab==='support'&&!!$('selection')
  const editing=tab==='support'&&(selected||draft)
  bar.hidden=!!draft
  $('support').classList.toggle('offPage',!!draft)
  bar.innerHTML=pages[tab].filter(([id])=>id!=='pull'||j.mode==='Resin').map(([id,en,cn])=>'<button data-page="'+id+'" aria-pressed="'+(!editing&&page===id)+'">'+tr(en,cn)+'</button>').join('')
  for(const b of bar.children)b.onclick=()=>choose(b.dataset.page)
  for(const el of document.querySelectorAll('[data-pane]')){
   el.classList.toggle('offPage',editing||!el.dataset.pane.split(' ').includes(page))
  }
  $('process').hidden=editing||!['auto','printer'].includes(page)
  $('profileName').textContent=j.mode==='FDM'?'FDM':tr('Resin','树脂')
  $('chooseModel').hidden=j.parts.length<2
  if(top)scroll.scrollTop=0
 }
 return {update,choose,page:()=>active[get().tab]}
}

