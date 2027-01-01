import {tr} from './check-panel.mjs'
import {allowsPeelAssist} from './peel-assist.mjs'
import {workingJob} from './models.mjs'

const profiles=[
 ['reference','Reference','参考条件','14 mm · 0.54 Pa·s · 4 MPa'],
 ['gentle','Gentle release','温和剥离','9 mm · 0.32 Pa·s · 6 MPa'],
 ['stiff','High load','高负载','20 mm · 0.80 Pa·s · 2.5 MPa'],
 ['parallel','Full-width lift','整层垂直抬升','↔ · 0.54 Pa·s · 4 MPa']
]
function graph(r){
 const m=Math.max(1.2,r.ratio*1.06),n=Math.max(.001,r.peak*1.06)
 const line=(key,max)=>r.tracks.map((v,i)=>(i?'L':'M')+(i*300/Math.max(1,r.tracks.length-1)).toFixed(2)+' '+(85-v[key]/max*78).toFixed(2)).join('')
 const y=85-78/m
 return '<svg id="loadTrace" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">'+
 '<path d="M0 '+y+'H300" stroke="#f4c157" stroke-width="1" stroke-dasharray="4 4"/>'+
 '<path d="'+line('force',n)+'" stroke="#b79cff" stroke-width="1.6" fill="none"/>'+
 '<path d="'+line('ratio',m)+'" stroke="#9ada68" stroke-width="2" fill="none"/>'+
 '<path id="loadCursor" d="M0 0V90" stroke="#fff" stroke-width="1.5"/></svg>'
}
function advice(r,hasPosts,invalid){
 if(invalid)return tr('Fix invalid supports first. Their contacts were excluded.','请先修复错误支撑。估算已排除这些接触点。')
 if(!hasPosts)return tr('This scan estimates force only. Add supports, then recheck tip loads.','目前仅估算剥离力。添加支撑后复查接触点负载。')
 if(r.warnings)return tr('Some layers have open outlines. Check the slice at full resolution before relying on this estimate.','部分层存在开放轮廓。请逐层检查切片后再使用估算值。')
 if(r.unmapped||r.miss)return tr('Check missing load paths in Islands. Small features can fall between sampled layers.','请在孤岛列表检查支撑缺口。采样层之间可能遗漏微小细节。')
 if(r.deficit)return tr('The pull on a section exceeds the strength of all its attached tips combined. Compare angles or add anchors below this layer.','某些截面的剥离力超过了所有已连接触点的总承载能力。请比较摆放角度或在该层下方增加支撑。')
 if(r.ratio>1.6)return tr('Compare orientations first. Check broad sections and early vents, then spread the load across nearby tips.','先比较摆放角度，检查大截面和早期通气孔，再用相邻接触点分摊负载。')
 if(r.ratio>1)return tr('Check the highlighted contacts. Try a nearby light support on a hidden underside before enlarging a visible tip.','检查高亮接触点。优先在隐蔽底面补充细支撑，避免增大可见区域的接触点。')
 if(r.ratio>=.8)return tr('Little margin. Check the high-load scenario and inspect thin details.','余量较小。请测试高负载条件并检查薄弱细节。')
 return tr('No high tip loads in this sample. Check islands, clearance and drainage separately.','本次采样未发现高负载接触点。请另行检查孤岛、间隙和排液。')
}
function mapView(canvas,r,locate){
 const {w,h,p,x0,y0,values}=r.projection,ctx=canvas.getContext('2d')
 const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h
 const c=tmp.getContext('2d'),pixels=c.createImageData(w,h)
 const colors=[[83,62,137],[136,93,247],[236,100,137],[250,163,72],[255,239,120]]
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const raw=values[y*w+x]
  if(!raw)continue
  const v=raw*4/255,t=Math.min(3,Math.floor(v)),i=4*((h-y-1)*w+x)
  for(let j=0;j<3;j++)pixels.data[i+j]=colors[t][j]*(1-v+t)+colors[t+1][j]*(v-t)
  pixels.data[i+3]=255
 }
 c.putImageData(pixels,0,0)
 const W=canvas.width,H=canvas.height,s=Math.min((W-36)/w,(H-36)/h),left=(W-w*s)/2,top=(H-h*s)/2
 ctx.clearRect(0,0,W,H);ctx.drawImage(tmp,left,top,w*s,h*s)
 const marks=[]
 for(const a of r.hot.slice(0,5)){
  const x=left+(a.tip[0]-x0)/p*s,y=top+(h-(a.tip[1]-y0)/p)*s
  if(marks.some(b=>Math.hypot(x-b.x,y-b.y)<25))continue
  marks.push({x,y,id:a.id});ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2)
  ctx.fillStyle='#120d1e';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle=a.ratio>=1?'#ff9871':'#b6e977';ctx.stroke()
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white';ctx.font='bold 19px Segoe UI';ctx.fillText(String(r.hot.indexOf(a)+1),x,y)
 }
 canvas.onclick=e=>{
  const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height
  const hit=marks.find(m=>Math.hypot(x-m.x,y-m.y)<22)
  if(hit)locate(hit.id)
 }
}
export function pullPanel($,get,actions){
 let fine=false,scenario='reference',key=null,analysis=null,current=0
 const fingerprint=j=>JSON.stringify([j.active,workingJob(j)])
 function valid(j){
  return analysis&&key?.raw===j.raw&&key?.job===fingerprint(j)&&analysis.scenario===scenario&&key.fine===fine
 }
 function html(){
  const {j,errors}=get()
  if(j.mode!=='Resin')return ''
  const r=valid(j)?analysis:null
  const profile=profiles.find(x=>x[0]===scenario)
  const labels=profiles.map(([id,en,cn])=>'<option value="'+id+'" '+(id===scenario?'selected':'')+'>'+tr(en,cn)+'</option>').join('')
  const intro='<div class="group pullPanel" data-pane="pull"><h3>'+tr('Peel load','剥离负载')+'<span>'+tr('Estimate','估算')+'</span></h3>'+
   '<div class="pullPair"><select aria-label="'+tr('Release scenario','剥离条件')+'" id="pullProfile">'+labels+'</select><button id="runPull" class="primary">'+(r?tr('Recheck','复查'):tr('Analyze','分析'))+'</button></div>'+
   '<label class="pullFine"><input id="pullFine" type="checkbox" '+(fine?'checked':'')+'>'+tr('All layers · slower','逐层检查 · 较慢')+'<span title="'+tr('Band · viscosity · tip strength','剥离带宽 · 黏度 · 接触强度')+'">'+profile[3]+'</span></label>'
  const angles='<button class="wide" id="pullAngles">'+tr('Compare angles with fresh supports','用全新支撑比较角度')+'</button>'
  const note='<p class="hint">'+tr('Selected model only. Estimated forces depend on the resin and release motion. Check on a real print.','仅分析当前模型。剥离力受树脂及剥离方式影响。需实打印证。')+'</p></div>'
  if(!r)return intro+'<p>'+tr('Find the layer with the highest pull and the tips carrying the most load. Choose a scenario to compare the same layout.','找出剥离力最大的层和负载最高的接触点。选择不同条件比较同一布局。')+'</p>'+angles+note
  const hot=r.hot.slice(0,5),at=r.projection.at
  const job=workingJob(j)
  const proposed=job.posts.some(q=>q.peelReview)
  const verify=!fine&&job.posts.length&&(r.ratio>=.80||r.unmapped||r.miss||r.warnings)
  const offer=!errors.size&&r.ratio>=.94&&!r.warnings&&!proposed&&allowsPeelAssist(j.settings.Resin,j.resinTypes)&&job.posts.some(p=>!p.bridge&&!p.stick&&p.manual===false)
  return intro+'<div class="pullPair peaks"><button data-pull-layer="'+r.peakLayer+'">'+tr('Peak pull','最大剥离力')+'<b>'+r.peak.toFixed(2)+' N</b></button>'+
   '<button data-pull-layer="'+at+'" class="'+(r.ratio>1?'loaded':'')+'">'+tr('Top tip load','最高负载比')+'<b>'+(hot.length?r.ratio.toFixed(2)+'×':'—')+'</b></button></div>'+
   '<div class="pullKey">'+tr('Tip ratio','负载比')+' <span>'+tr('Pull (N)','剥离力 (N)')+'</span> <em>'+tr('1× assumed limit','1× 估算阈值')+'</em></div>'+
   graph(r)+'<input type="range" min="0" max="'+(r.tracks.length-1)+'" value="'+current+'" id="pullSlider" aria-label="'+tr('Preview sampled layer','预览采样层')+'">'+
   '<button id="pullReadout" class="wide"></button>'+
   '<p class="hint '+(r.ratio>1||r.unmapped||r.miss||errors.size?'warn':'')+'">'+advice(r,workingJob(j).posts.length,errors.size)+'</p>'+
   (r.deficit?'<button class="wide" data-pull-layer="'+r.combinedLayer+'">'+tr('Total tip load','总触点负载')+' · '+r.combined.toFixed(2)+'× · L'+(r.combinedLayer+1)+' ↗</button>':'')+
   (r.volume>=11000&&r.ratio>=1&&!job.parts[0].shellInfo?'<p class="hint">'+tr('Large part. Compare a hollow copy with early vents if the interior allows drainage. Recheck internal supports.','模型较大。如内部可充分排液，可对比带早期通气孔的抽壳副本。请复查内部支撑。')+'</p>':'')+
   (verify?'<button id="pullVerify" class="wide">'+tr('Check all layers for missed peaks','逐层检查遗漏的峰值')+'</button>':'')+
   (offer?'<button class="wide primary" id="pullSuggest">'+tr('Preview reinforcement','预览加固')+'</button>':'')+
   angles+
   (proposed?'<p class="hint">'+tr('Reinforced · review islands and access. Ctrl+Z undoes the last edit.','已加固 · 请检查孤岛及拆除空间。Ctrl+Z 撤销上一步。')+'</p>':'')+
   (r.ratio>=.94&&!offer&&!proposed&&!errors.size?'<p class="hint">'+tr('Reinforcement needs unedited Auto posts, closed contours and standard Smart contacts in Auto or Base.','加固需要未手改的自动支撑、闭合轮廓以及自动或底座模式的标准智能触点。')+'</p>':'')+
   '<div class="pullKey">'+tr('Peak layer map','峰值层压力')+' · L'+(at+1)+'<i></i>20+ kPa</div>'+
   '<canvas id="pullMap" width="580" height="316"></canvas>'+
   (hot.length?'<div class="hint">'+tr('Projected tips. Click a number to locate it in 3D.','接触点投影。点击编号在三维视图中定位。')+'</div>':'')+
   hot.map((a,i)=>'<div class="pullItem"><button data-pull-tip="'+a.id+'">'+(i+1)+' · #'+a.id+'<b class="'+(a.ratio>=1?'loaded':'')+'">'+a.ratio.toFixed(2)+'×</b></button><button data-pull-layer="'+a.layer+'">L'+(a.layer+1)+' ↗</button></div>').join('')+
   (r.maxCup>1?'<button class="wide" data-pull-layer="'+r.cupLayer+'">'+tr('Inspect possible cup','查看潜在吸盘区')+' · '+r.maxCup.toFixed(1)+' mm²</button>':'')+
   (r.zones.length?'<p class="hint">'+tr('Check for missing anchors near these layers','在这些层附近检查支撑缺口')+'</p><div class="riskIds">'+r.zones.slice(0,3).map((a,i)=>'<button data-open-zone="'+i+'">L'+(a.layer+1)+'</button>').join('')+'</div>':'')+
   '<p class="hint">'+tr('Sample stride ','采样间隔 ')+r.stride+tr(' layers · ',' 层 · ')+r.pitch.toFixed(3)+' mm XY'+(r.warnings?tr(' · open contours',' · 开放轮廓'):'')+(r.unmapped?tr(' · unmatched tips ',' · 未匹配的接触点 ')+r.unmapped:'')+'</p>'+note
 }
 async function analyze(){
  const {j,raw,errors,busy}=get()
  if(busy||j.mode!=='Resin')return
  const state={raw:j.raw,job:fingerprint(j),fine}
  await actions.run(tr('Estimating peel loads','估算剥离负载'),async()=>{
   const r=await actions.work('pull',{job:workingJob(j),raw,errors,scenario,fine})
   if(get().j!==j||state.job!==fingerprint(j)||scenario!==r.scenario)return
   analysis=r;key=state
   current=Math.max(0,r.tracks.findIndex(v=>v.layer===r.projection.at))
  })
  actions.render()
  if(valid(get().j))actions.preview(analysis.projection.at)
 }
 async function suggest(){
  const {j,raw,busy}=get()
  if(busy||!valid(j))return
  let result,done=false
  await actions.run(tr('Testing extra support','测试加固方案'),async()=>{
   result=await actions.work('balancePull',{job:workingJob(j),raw,scenario,fine})
   done=true
  })
  if(!done||get().j!==j||!valid(j))return
  if(!result)return actions.toast(tr('No clear improvement with safe spacing. Try changing orientation.','未找到间距足够的有效方案。可尝试调整摆放角度。'))
  const {area,newArea,bad,newBad,before,after,changed,added,ids}=result
  const delta=area.toFixed(2)+' → '+newArea.toFixed(2)+' mm²'
  const change=before.toFixed(2)+'× → '+after.toFixed(2)+'×'
  const idList=ids.slice(0,6).map(id=>'#'+id).join(', ')+(ids.length>6?' …':'')
  const desc=tr('Tips resized '+changed+' · posts added '+added+'. Peak tip ratio '+change+'. Overloaded samples '+bad+' → '+newBad+'. Contact area '+delta+'. Larger tips may leave marks. Keep manual supports and recheck islands. Ctrl+Z undoes this change.',
   '调整 '+changed+' 个触点，增加 '+added+' 根支柱。最高负载比 '+change+'。过载采样层 '+bad+' → '+newBad+'。接触面积 '+delta+'。大触点可能留痕。保留手动支撑，请复查孤岛。Ctrl+Z 可撤销。')
  if(!await actions.ask(tr('Reinforce this model?','加固当前模型？'),desc+' '+idList,tr('Apply reinforcement','应用加固')))return
  if(get().j!==j||!valid(j))return
  actions.apply(result)
  await analyze()
 }
 function wire(){
  if(!$('runPull'))return
  $('runPull').onclick=analyze
  $('pullAngles').onclick=()=>actions.compare({scenario,steps:fine?30000:320,width:fine?360:208})
  if($('pullSuggest'))$('pullSuggest').onclick=suggest
  if($('pullVerify'))$('pullVerify').onclick=()=>{if(!get().busy)$('pullFine').click()}
  $('pullFine').onchange=e=>{
   if(get().busy)return
   fine=e.target.checked
   actions.render()
   if(analysis&&key?.raw===get().j.raw&&key.job===fingerprint(get().j))analyze()
  }
  $('pullProfile').onchange=()=>{
   if(get().busy)return
   scenario=$('pullProfile').value;actions.render()
   if(analysis&&key?.raw===get().j.raw&&key.job===fingerprint(get().j))analyze()
  }
  if(!$('pullMap'))return
  const r=analysis
  function update(i,show){
   if(get().busy)return
   current=Math.max(0,Math.min(r.tracks.length-1,i))
   const t=r.tracks[current];$('pullSlider').value=current
   $('loadCursor').setAttribute('transform','translate('+(300*current/Math.max(1,r.tracks.length-1))+' 0)')
   $('pullReadout').textContent='L'+(t.layer+1)+' · '+t.z.toFixed(2)+' mm · '+t.force.toFixed(2)+' N · '+(t.id?t.ratio.toFixed(2)+'×':'—')
   if(show)actions.preview(t.layer)
  }
  $('pullSlider').oninput=e=>update(+e.target.value,true)
  $('loadTrace').onclick=e=>{
   const b=e.currentTarget.getBoundingClientRect()
   update(Math.round((e.clientX-b.left)/b.width*(r.tracks.length-1)),true)
  }
  $('pullReadout').onclick=()=>update(current,true)
  for(const b of document.querySelectorAll('[data-pull-layer]'))b.onclick=()=>update(r.tracks.findIndex(t=>t.layer===+b.dataset.pullLayer),true)
  for(const b of document.querySelectorAll('[data-pull-tip]'))b.onclick=()=>actions.locate(+b.dataset.pullTip)
  for(const b of document.querySelectorAll('[data-open-zone]'))b.onclick=()=>{
   const item=r.zones[+b.dataset.openZone]
   update(r.tracks.findIndex(t=>t.layer===item.layer),true);actions.focus(item.point)
  }
  mapView($('pullMap'),r,actions.locate)
  update(current,false)
 }
 return {html,wire,analyze,scenario:()=>valid(get().j)?scenario:null}
}
