import {tr} from './check-panel.mjs'

// Small vector demonstrations stay sharp at any Windows display scale.
const entries={
 translate:['G','Move models','移动模型','Drag an axis or a square handle to move all selected models together.','拖动坐标轴或平面手柄以移动所有选中模型。','Supports follow their parts. Moving up stretches trunks while the feet stay on the plate.','支撑跟随模型移动。抬升模型会拉长支柱，支脚仍留在平台上。'],
 rotate:['R','Rotate models','旋转模型','Drag a ring to rotate the selection around its shared center.','拖动圆环，围绕共同中心旋转所选模型。','After tilting supported parts, check contact clearances and the height above the plate.','倾斜带支撑的部件后，请检查触点间隙和离地高度。'],
 scale:['S','Uniform scale','等比缩放','Drag any scale handle or enter a percentage in Placement.','拖动任意缩放手柄，或在摆放面板输入百分比。','Scaling keeps relative spacing. Confirming clears supports and scans on selected parts in both profiles. Ctrl+Z restores them.','缩放保留相对距离。确认将清除所选部件两种工艺的支撑和扫描记录。Ctrl+Z 可撤销。'],
 layoutBox:['B','Select models','框选模型','Drag across models, including parts behind the front row.','拖动框选模型，包括被遮挡的部件。','Shift adds, Ctrl subtracts. Ctrl+A selects the whole plate. Delete removes the selection.','Shift 加选，Ctrl 减选，Ctrl+A 全选。Delete 删除所选模型。'],
 select:['V','Select & adjust','选择与调整','Left-click a post. Drag its trunk to move it sideways while the contact stays put.','左键选择支撑。拖动支柱横向移动，接触点保持原位。','Drag the green tip to move the contact. Ctrl + wheel changes thickness. Shift-click to select more.','拖动绿色尖端改变接触点。Ctrl + 滚轮调整粗细，Shift + 单击多选。'],
 box:['R','Box select','框选支撑','Drag across any part of a support, even behind the model. Shift adds to your selection and Ctrl subtracts.','拖动矩形穿透选中支撑。Shift 加选，Ctrl 减选。','Start on any surface. Drag from empty space with Select for a quick box. Use the sidebar or right-click to edit the group.','可从任意位置开始。在选择工具下，从空白处拖动也能框选。可在侧栏或右键菜单批量编辑。'],
 lasso:['Q','Lasso select','套索选择','Cross any part of a support to select through the model. Release to close the loop. Esc cancels the stroke.','穿透选中支撑，松开自动闭合。Esc 取消本次操作。','Shift adds and Ctrl subtracts. Touch a branch to select its tip or a shared trunk to select all its tips. Press V to adjust individual joints.','Shift 加选，Ctrl 减选。FDM 可选中分支或主干上的所有触点。按 V 调整单根支撑。'],
 add:['A','Add support','添加支撑','Click an underside. The current routing mode chooses a path.','点击模型底面，软件按当前模式选择支撑路径。','Use Below to reach recessed faces. A new branch can share an existing trunk.','用仰视寻找凹陷的面，新分支可共用已有支柱。'],
 plate:['G','To build plate','连接打印平台','Click an underside to give the support its own foot on the plate.','点击底面，创建直接落在平台上的独立支柱。','Start with a few sturdy trunks. Add can use them for nearby contacts.','先建立几根稳固的支柱，再用添加工具补充邻近触点。'],
 surface:['S','Surface brush','表面笔刷','Drag to paint. Gold diamonds trace the rim and lavender dots fill the interior.','拖动涂抹。金色菱形沿边缘分布，淡紫色圆点填充内部。','Shift-drag erases. Adjust the rim and interior spacing separately, then press Enter to place.','按住 Shift 拖动擦除。分别调整边缘与内部间距，按 Enter 放置。'],
 bridge:['B','Bridge','桥接支撑','Pick two points on the model or other supports. Press Enter to place the jointed bridge.','在模型或已有支撑上选择两点，按 Enter 生成带关节的桥接支撑。','Click A or B to repick an endpoint. Shift + B looks for a lower anchor from one click.','点击 A 或 B 重选端点。Shift + B 可单击自动寻找下方锚点。'],
 stick:['T','Stick','直杆支撑','Pick two endpoints for a straight, thin support. Press Enter to confirm.','选择两端放置细直杆，按 Enter 确认。','Use the layer slider between picks to reach a tight spot. Inspect any orange warning before placing.','选点时可拖动层滑块露出狭窄空间。放置前请查看橙色警告。'],
 remove:['D','Erase support','擦除支撑','Click a support to remove it. Ctrl + Z restores it.','点击删除支撑，Ctrl + Z 恢复。','Attached connectors may also go away. Check islands again after removing a load-bearing trunk.','与之相连的支撑可能一并移除。删除承重支柱后请重新检查孤岛。'],
 frame:['F','Fit view','适配视图','Center the current model and its supports in the viewport.','将当前模型及支撑居中显示。','In Prepare, fit the full layout. Middle-drag orbits, Shift + middle-drag pans and the wheel zooms.','准备页可查看整个平台。中键拖动旋转，Shift + 中键平移，滚轮缩放。'],
 under:['U','View below','仰视','Look up at the underside to see contact points. Click again to return above.','从下方查看模型和接触点，再次点击返回上方。','In layer preview, Bottom up (P) also reverses which side of the section stays visible.','在层预览中可按 P 切换从下向上剖切。']
}
function art(id){
 const lime='#a5dc62',gold='#ffc442',ink='#221933',lavender='#e3caff'
 const anim=(attr,values,times='0;.25;.65;.89;1')=>'<animate attributeName="'+attr+'" values="'+values+'" keyTimes="'+times+'" dur="4s" repeatCount="indefinite"/>'
 const move=(a,b,c,d)=>'<animateTransform attributeName="transform" type="translate" values="'+[a+' '+b,a+' '+b,c+' '+d,c+' '+d,a+' '+b].join(';')+'" keyTimes="0;.25;.65;.89;1" dur="4s" repeatCount="indefinite"/>'
 const reveal=(shape,at=.37)=>'<g>'+anim('opacity','0;0;1;1;0','0;'+(at-.05)+';'+at+';.94;1')+shape+'</g>'
 const cursor=(x,y,u=x,v=y)=>'<g transform="translate('+u+' '+v+')">'+move(x,y,u,v)+'<circle r="10" stroke="'+gold+'" stroke-width="2" fill="none">'+anim('r','1;1;11;14;1','0;.18;.26;.36;1')+anim('opacity','0;1;1;0;0','0;.19;.27;.37;1')+'</circle><path d="M0 0L4 18L8 13L13 21L17 18L11 11H18Z" fill="white" stroke="#13101e" stroke-width="1.4"/></g>'
 const cap='<path fill="url(#steel)" d="M23 6H214V22L190 33H158L144 42H107L96 34H55L23 20Z"/><path d="M23 20L55 34H96L107 42H144L158 33H190L214 22" stroke="#ffe297" stroke-width="2" fill="none"/>'
 const bed='<path d="M18 103H222L208 112H32Z" fill="#69579a"/><path stroke="#bb9bf4" d="M18 103H222"/>'
 const stem=x=>'<path fill="'+lime+'" d="M'+(x-8)+' 103l5-7V48h6v48l5 7Z"/><circle fill="'+lime+'" cx="'+x+'" cy="48" r="3.5"/>'
 const cone=x=>'<path d="M'+(x-3.5)+' 49l3.5-16 3.5 16Z" fill="'+lime+'"/>'
 const dot=(x,y,r=3,c=gold)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+ink+'" stroke-width="1"/>'
 const footing=stem(74)+cone(74),post=stem(174)+cone(174)
 let s=cap+bed
 if(id==='select')s+='<g>'+move(0,0,40,0)+stem(74)+'</g><path fill="'+lime+'" d="M110 49L74 33L117 47Z">'+anim('d','M70 49L74 33L77 47Z;M70 49L74 33L77 47Z;M110 49L74 33L117 47Z;M110 49L74 33L117 47Z;M70 49L74 33L77 47Z')+'</path>'+dot(74,33,4,'#3af7cd')+'<path d="M66 69H126m-5-4 5 4-5 4" stroke="'+gold+'" fill="none" stroke-dasharray="4 2"/>'+cursor(74,69,114,69)
 if(id==='box'||id==='lasso'){
  const rect=id==='box'
  const path=rect?'M52 51H145V88H52Z':'M48 76Q63 33 88 58T134 57Q157 64 134 79T48 76Z'
  const pair=stem(74)+cone(74)+stem(122)+'<path fill="'+lime+'" d="M119 49l3-8 3 8Z"/>'
  s+=pair+post+'<path d="'+path+'" fill="#b79cff" fill-opacity=".19" stroke="#cebaff" stroke-width="2" pathLength="1" stroke-dasharray="1">'+anim('stroke-dashoffset','1;1;0;0;1')+'</path>'+reveal(pair.replaceAll(lime,gold),.72)
  if(rect)s+=cursor(52,51,145,88)
  else s+='<g><animateMotion path="'+path+'" dur="4s" keyPoints="0;0;1;1" keyTimes="0;.25;.65;1" calcMode="linear" repeatCount="indefinite"/><path d="M0 0L4 18L8 13L13 21L17 18L11 11H18Z" fill="white" stroke="#13101e"/></g>'
 }
 if(id==='add')s+=footing+reveal('<path d="M74 89L120 55" stroke="'+lime+'" stroke-width="5"/><path d="M117 56L124 41L123 57Z" fill="'+lime+'"/>'+dot(124,42))+cursor(124,42)
 if(id==='plate')s+=footing+reveal(post+dot(174,33))+cursor(174,33)
 if(id==='remove')s+=footing+'<g>'+anim('opacity','1;1;0;0;1','0;.24;.35;.96;1')+post+'<path stroke="#ff715c" stroke-width="3.5" d="M165 59l18 18m-18 0 18-18"/></g>'+cursor(174,68)
 if(id==='bridge'||id==='stick'){
  const straight=id==='stick'
  s=cap+'<path d="M30 118V100H111L131 90H182L210 102V118Z" fill="url(#steel)"/>'
  const pin=(x,y,t)=>dot(x,y,6)+ '<text x="'+(x+10)+'" y="'+(y+4)+'" font-weight="700" font-size="12" fill="white">'+t+'</text>'
  s+=reveal(pin(85,34,'A'),.22)+reveal(pin(150,90,'B'),.67)+reveal(straight?'<path d="M85 35L150 89" stroke="'+lime+'" stroke-width="3"/>':'<path d="M85 35L98 54 103 49ZM150 89L141 68 134 73Z" fill="'+lime+'"/><path stroke="'+lime+'" d="M100 51L138 71" stroke-width="7" stroke-linecap="round"/>',.77)+cursor(85,34,150,90)
 }
 if(id==='surface'||id==='under'){
  const shape='M34 58Q46 14 115 16Q200 9 204 55Q215 88 166 97L76 102Q19 93 34 58Z'
  const rim=Array.from({length:14},(_,k)=>{
   const a=k*Math.PI/7,x=118+73*Math.cos(a),y=59+33*Math.sin(a)
   return '<rect transform="translate('+x+' '+y+') rotate(45)" x="-3.7" y="-3.7" width="7.4" height="7.4" stroke="'+ink+'" fill="'+gold+'"/>'
  }).join('')
  const fill=[-1,0,1].map(k=>dot(117+32*k,54,4,lavender)+dot(117+32*k,69,4,lavender)).join('')
  const floor='<path d="'+shape+'" fill="url(#steel)"/>'
  if(id==='surface')s=floor+'<path d="M56 62Q118 54 180 57" fill="none" stroke="#138e91" stroke-width="54" stroke-linecap="round" stroke-dasharray="138">'+anim('stroke-dashoffset','137;137;0;0;137')+'</path>'+reveal(rim+fill,.71)+'<g>'+move(56,62,180,57)+'<circle r="27" stroke="#9ef4ef" stroke-width="1.5" fill="none"/></g>'+cursor(56,62,180,57)
  else s='<g>'+anim('opacity','1;1;0;0;1','0;.23;.46;.88;1')+s+footing+post+'</g>'+reveal(floor+rim+fill,.5)+'<path d="M216 99Q241 65 217 22l-1 12m1-12 11 5" stroke="'+gold+'" stroke-width="2" fill="none"/>'
 }
 if(id==='frame')s='<g><animateTransform attributeName="transform" type="translate" values="-120 -35;-120 -35;0 0;0 0;-120 -35" keyTimes="0;.25;.62;.93;1" dur="4s" repeatCount="indefinite"/><g><animateTransform attributeName="transform" type="scale" values="1.65;1.65;1;1;1.65" keyTimes="0;.25;.62;.93;1" dur="4s" repeatCount="indefinite"/>'+s+footing+post+'</g></g><path d="M6 20V6H20M220 6H234V20M234 100V114H220M20 114H6V100" fill="none" stroke="'+gold+'" stroke-width="2"/>'
 if(['translate','rotate','scale','layoutBox'].includes(id)){
  const pair='<g fill="url(#steel)" stroke="#ede5ff"><path d="M-46 0V-38L-28-57L-9-38V0Z"/><rect x="5" y="-31" width="40" height="31" rx="6"/></g>'
  const tween=(kind,values)=>'<animateTransform attributeName="transform" type="'+kind+'" values="'+values+'" dur="4s" repeatCount="indefinite"/>'
  s=bed+'<g transform="translate(120 100)">'
  if(id==='translate')s+='<g>'+move(-36,0,36,0)+pair+'<path d="M-28 -27H60m-10 -6 10 6 -10 6" fill="none" stroke="'+lime+'" stroke-width="3"/></g>'
  if(id==='scale')s+='<g>'+tween('scale','0.8;0.8;1.48;1.48;0.8')+pair+'<rect x="41" y="-36" width="8" height="8" fill="'+lime+'"/></g>'
  if(id==='rotate')s+='<g transform="translate(0 -14)"><g>'+tween('rotate','0 0 -26;0 0 -26;26 0 -26;26 0 -26;0 0 -26')+pair+'</g><ellipse cy="-26" rx="69" ry="25" fill="none" stroke="'+lime+'" stroke-width="2"/></g>'
  if(id==='layoutBox')s+=pair+'<rect x="-66" y="-71" fill="#b9a1ff" fill-opacity=".25" stroke="'+lavender+'">'+anim('width','1;1;128;128;1')+anim('height','1;1;77;77;1')+'</rect>'
  s+='</g>'
  if(id==='layoutBox')s+=cursor(54,29,182,106)
 }
 return '<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="steel" x2=".3" y2="1"><stop stop-color="#e0ddee"/><stop offset="1" stop-color="#88859c"/></linearGradient></defs>'+s+'</svg>'
}
export function installGuide($,showReference){
 const tools=[...$('tools').querySelectorAll('button')],key=b=>b.dataset.layout==='box'?'layoutBox':b.dataset.layout||b.dataset.tool||b.id
 const tip=document.createElement('div')
 tip.id='toolDemo';tip.hidden=true;tip.setAttribute('role','tooltip')
 document.body.append(tip)
 let timer
 function hide(){clearTimeout(timer);tip.hidden=true;tip.replaceChildren()}
 function draw(el,id,full){
  const [k,en,cn,a,b,c,d]=entries[id]
  el.innerHTML='<div class="guideTitle"><strong>'+tr(en,cn)+'</strong><kbd>'+k+'</kbd></div>'+art(id)+'<p>'+tr(a,b)+'</p>'+(full?'<p>'+tr(c,d)+'</p>':'')
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   const svg=el.querySelector('svg');svg.pauseAnimations();svg.setCurrentTime(3.3)
  }
 }
 for(const b of tools){
  b.setAttribute('aria-label',b.title);b.removeAttribute('title')
  const show=()=>{hide();timer=setTimeout(()=>{
   if(!$('busy').hidden||document.querySelector('dialog[open]'))return
   draw(tip,key(b));tip.hidden=false
   const r=b.getBoundingClientRect()
   tip.style.left=r.right+15+'px'
   tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,r.top+r.height/2-tip.offsetHeight/2))+'px'
  },480)}
  b.onpointerenter=e=>{if(!e.buttons)show()}
  b.onfocus=()=>{if(b.matches(':focus-visible'))show()}
  b.onpointerleave=b.onblur=hide
 }
 document.addEventListener('pointerdown',hide,true)
 window.addEventListener('blur',hide)
 document.addEventListener('keydown',hide,true)
 const modal=document.createElement('dialog')
 modal.id='toolGuide'
 document.body.append(modal)
 $('help').onclick=()=>{
  hide()
  modal.innerHTML='<div class="guideTitle"><strong>'+tr('Tool guide','工具指南')+'</strong><button id="guideClose" aria-label="'+tr('Close','关闭')+'">×</button></div><div class="guideGrid"><div id="guideMenu"></div><div id="guideArt"></div></div><footer><button id="guideMore">'+tr('Workflow & shortcuts','工作流程与快捷键')+'</button><button id="guideUse" class="primary">'+tr('Use tool','使用工具')+'</button></footer>'
  modal.showModal()
  function choose(b){
   for(const row of $('guideMenu').children)row.classList.toggle('on',row.dataset.key===key(b))
   draw($('guideArt'),key(b),true)
   $('guideUse').onclick=()=>{modal.close();b.click()}
  }
  const visible=tools.filter(b=>getComputedStyle(b).display!=='none')
  for(const b of visible){
   const row=document.createElement('button')
   row.dataset.key=key(b);row.innerHTML=b.innerHTML+'<kbd>'+entries[key(b)][0]+'</kbd>'
   row.onclick=()=>choose(b);$('guideMenu').append(row)
  }
  choose(visible.find(b=>b.classList.contains('on'))||visible[0])
  $('guideMore').onclick=()=>{modal.close();showReference()}
  $('guideClose').onclick=()=>modal.close()
 }
 modal.onclose=()=>modal.replaceChildren()
}

