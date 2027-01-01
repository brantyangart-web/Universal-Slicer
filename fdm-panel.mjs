import {typeSettings} from './fdm-type-panel.mjs'
import {activePosts} from './models.mjs'
import {automaticOptions,treeDefaults,needsRebuild,treeSettings} from './fdm-mesh.mjs'
export function treePanel(j,id,ui,left=0){
 const {button,field,check,setting}=ui
 const f=j.forest,o={...treeDefaults,...j.treeOptions},s=treeSettings(j),tip=f?.tips[-id-1]
 const compare=button('compareFdm','rotate-3d','Compare FDM poses','wide','Test different angles and support layouts. Preview the result before applying.')
 const ribs=activePosts(j).filter(p=>p.rib&&p.graze)
 const webs=f?.parts.filter(p=>p.kind==='web').length||0
 const zh=document.documentElement.lang==='zh-CN'
 const tapered=f?.parts.filter(p=>p.tapered).length
 const counts=f?.stability?[f.tips.filter(t=>t.anchor&&!t.early).length,...['brace','reinforced','flared','fin'].map(role=>f.parts.filter(p=>p.role===role).length)]:null
 const extra=counts&&[[counts[0],'low anchor','个底部触点'],[counts[1],'diagonal','根斜撑'],[counts[2]+counts[3],'widened post','根加粗支柱'],[counts[4],'tapered fin','个底部翼板']]
  .filter(([n])=>n).map(([n,en,cn])=>n+' '+(zh?cn:en+(n===1?'':'s'))).join(' · ')
 const first=f?.tips.length&&f.tips.reduce((a,b)=>b.p[2]<a.p[2]?b:a).p
 const early=f?.tips.filter(t=>t.early).length
 const backup=first&&f.tips.filter(t=>{
  const d=Math.hypot(t.p[0]-first[0],t.p[1]-first[1])
  return d>=Math.max(.24,s.tip*.75,s.nozzle)&&d<=2.6
 }).sort((a,b)=>a.p[2]-b.p[2])[0]
 const delay=backup?Math.max(0,Math.floor(backup.p[2]/s.layer)-Math.floor(first[2]/s.layer)):Infinity
 const timing=!backup?(zh?'最低点附近没有第二个支撑目标，请检查角度。':'No second support target near the lowest point. Check the angle.'):
  delay===0?(zh?'最低点附近同层还有支撑目标。':'Another nearby tip targets the first layer of this feature.'):
  (zh?'最低点附近的第二个支撑目标约在 '+delay+' 层后。':'Next support target near the lowest point in about '+delay+' layers.')
 const summary=f?`<div class="treeStats"><span>${f.tips.length} tips</span><span>${f.roots} trunks</span><span>${f.bases} ${f.bases===1?'base':'bases'}</span></div>
 ${f.tips.some(t=>t.exit==='Cut')?'<p class="hint"><b>'+f.tips.filter(t=>t.exit==='Cut').length+'</b> <span>plate routes may need cutting</span></p>':''}
 <p class="hint">${f.tips.filter(t=>t.stick).length} sticks · ${f.ties} ${f.ties===1?'cut tie':'cut ties'} · ${f.blocked} blocked targets</p>
 ${tapered?'<p class="hint">'+(zh?'\u52a0\u56fa\u652f\u6491\u6bb5':'Reinforced sections')+' '+tapered+'</p>':''}
 ${early?'<p class="hint" id="earlyCount">'+(zh?'尖端加固触点 '+early:'Extra tips at downward points · '+early)+'</p>':''}
 ${extra?'<p class="hint">'+extra+'</p>':''}
 ${needsRebuild(j)?'<p class="warn">Trees need rebuilding. Saved geometry still uses the previous settings or mesh.</p>':''}
 <div class="pair">${button('rebuildTrees','refresh-cw','Rebuild trees')}${button('clearTrees','trash-2','Clear trees')}</div>`:''
 const selected=tip?`<div id="selection"><h3>Tree tip #${-id}<span>${tip.exit==='Cut'?'Cut to remove':tip.exit}</span></h3>
 <p class="hint">Drag the selected tip onto the model. The app checks the new route on release.</p>
 <div class="pair">${button('snapIsland','magnet','<span>Snap here</span>')}${button('del','trash-2','Delete','danger')}</div>
 <p id="snapIslandNote" class="snapNote warn" hidden></p>
 <details><summary>Trunk offset</summary>
 ${field('treeX','Offset X',tip.offset?.[0]||0,-30,30,.1)}${field('treeY','Offset Y',tip.offset?.[1]||0,-30,30,.1)}
 ${button('setOffset','move','Apply offset','wide')}
 <p class="hint">Set both offsets to zero to allow automatic merging.</p></details></div>`:''
 return `${selected}<div class="group" data-pane="auto"><h3>FDM trees<span>Ø ${+s.tip.toFixed(2)} mm</span></h3>
 ${check('keepHeight','Keep current height','Add manual and automatic supports without raising this model. Turn off to use support lift.',ui.locked)}
 ${ui.seated?'<p class="hint">'+(ui.locked?'Tree feet avoid the base. Blocked overhangs stay unsupported.':'Supports will lift this model. Enable Keep current height to leave it on the plate.')+'</p>':''}
 <div class="pair segment routeMode">${button('fdmShared',null,'Plate + trees','bare '+(!o.plateOnly?'on':''))}${button('fdmPlate',null,'Plate only','bare '+(o.plateOnly?'on':''))}</div>
 ${o.plateOnly||o.hybrid?check('earlyStarts',zh?'加固朝下尖端':'Brace downward points',zh?'在路径畅通时，自动为尖端及其上方约 6 mm 范围内的侧面添加支撑。':'Auto adds early contacts and braces the widening sides up to about 6 mm above a point where routes are clear.',o.earlyStarts):''}
 ${button('auto','wand-sparkles',o.plateOnly?'Build plate trunks':'Grow trees & check','wide primary','Regenerate organic FDM trees and scan the active model. Keep edited tips and individual supports.')}
 ${left>=10?'<p class="warn">Several islands remain. Try other print angles.</p>'+compare:''}
 ${summary}
 ${first&&first[2]>1.5&&!ui.seated&&!needsRebuild(j)&&(early||delay>10)?'<p id="backupDelay" class="'+(delay>10?'warn':'hint')+'">'+timing+'</p>':''}
 ${f&&!o.plateOnly&&o.hybrid?button('checkPaths','scan-line','Check sliced paths','wide','Test the active part locally in Bambu Studio. Try extra contacts and compare before applying.'):''}
 ${webs?'<p class="hint"><b>'+webs+'</b> <span>connecting walls. Cut before removal.</span></p>':''}
 ${ribs.length?'<p class="warn"><b>'+ribs.length+'</b> <span>ribs may mark the surface. Check short contacts before printing.</span></p>'+button('focusRib','scan','Inspect next rib','wide'):''}
 <div class="pair">${button('addTree','circle-plus','Add tree tip')}${button('fdmFoot','arrow-down-to-line','Add to plate')}</div>
 ${s.gap===0?'<p class="hint">Zero gap can leave marks. Use one layer for more separation.</p>':''}
 </div>${typeSettings(j.settings.FDM,field)}<div class="group" data-pane="size"><h3>${document.documentElement.lang==='zh-CN'?'树状支撑':'Tree routing'}</h3>
 ${o.plateOnly?'<p class="hint">Each contact gets its own foot. No automatic bridges or shared trunks.</p>':check('treeSticks','Fill gaps with sticks','Try short branches for small island starts.',o.sticks)}
 ${!o.plateOnly&&o.sticks?check('useRibs','Rescue missed islands','Use short nozzle-width ribs from nearby branches or lower surfaces, then rescan.',o.ribs):''}
 ${!o.plateOnly?check('supportWalls',zh?'支撑墙':'Support walls',zh?'自动连接邻近支柱以减少回抽。拆除支撑前先剪开连接墙。':'Connect nearby trunks to reduce retractions. Cut the walls before removal.',!o.noWalls):''}
 ${check('treeConnected','Connect feet','Join tree feet with low strips and thinner cut ties.',o.connected)}
 ${setting('spacing','Support spacing',.35,30,.1,'mm','Smaller distances produce denser coverage.')}
 ${setting('stem','Trunk diameter',.1,15)}
 ${check('treeReinforce',zh?'\u52a0\u56fa\u7ec6\u957f\u652f\u6491':'Reinforce slender supports',zh?'\u52a0\u7c97\u957f\u652f\u67f1\u5e95\u90e8\u548c\u659c\u679d\uff0c\u4fdd\u7559\u89e6\u70b9\u3002':'Widen tall trunks near the base and strengthen angled branches where clearance allows. Rebuild to apply.',o.reinforce)}
 ${s.trunkFloor?'<p class="hint">'+(zh?'加固模式下树干直径至少为 1.2 mm。支撑墙保留完整树干。重建树状支撑后生效。':'Reinforced trunks are at least 1.2 mm wide, including inside support walls. Rebuild trees to apply.')+'</p>':''}
 ${setting('tip',zh?'当前接触直径':'Applied tip diameter',.04,5,.01)}
 <details id="treeAdvanced" ${document.getElementById('treeAdvanced')?.open?'open':''}><summary>Tree settings</summary>
 ${check('treeDetail','Detail sampling','Check offset grids and keep branches printable almost to the contact.',o.detail)}
 ${left<10?compare:''}
 ${!o.plateOnly&&o.sticks&&o.ribs?check('allowGraze','Allow slight edge contact','Let short ribs touch sloping faces near the ends. Keep the central path clear.',o.relief):''}
 ${o.plateOnly?'':check('treeHybrid','Allow cut-away routes','Use offset plate routes when the whole tree cannot slide out. These may need cutting.',o.hybrid)}
 ${check('lineTip','Short line contacts','Stretch the contact along one axis to help thin tips survive slicing.',o.line)}
 ${check('treeRetry','Retry blocked paths','Search nearby faces for clear alternatives.',o.retry)}
 ${field('treeTilt','Maximum branch tilt',o.tilt,10,60,1,'°','Measured from vertical. Larger angles reach farther sideways.')}
 ${field('treeLimit','Tips per trunk',o.limit,1,16,1,'')}
 ${field('treeSide','Side clearance',o.side,0,5,.05)}
 ${setting('joinDistance','Join distance',.4,20,.25)}
 <p class="hint">Rebuild after changing settings. Inspect separate manual supports before printing.</p>
 </details></div>`
}
export function bindTree($,j,bind,change,number,tree,tool,clear){
 if(j.mode!=='FDM')return
 const mode=plateOnly=>change(()=>{j.treeOptions={...treeDefaults,...j.treeOptions,plateOnly}})
 bind('fdmShared',()=>mode(false))
 bind('fdmPlate',()=>mode(true))
 bind('fdmFoot',()=>tool('plate'))
 if($('supportWalls'))$('supportWalls').onchange=e=>{
  const noWalls=!e.target.checked
  change(()=>j.treeOptions={...automaticOptions(j),noWalls})
 }
 const settings={earlyStarts:'earlyStarts',treeReinforce:'reinforce',treeDetail:'detail',useRibs:'ribs',allowGraze:'relief',treeHybrid:'hybrid',treeSticks:'sticks',treeConnected:'connected',lineTip:'line',treeRetry:'retry',treeTilt:'tilt',treeLimit:'limit',treeSide:'side'}
 for(const [id,key] of Object.entries(settings))if($(id))$(id).onchange=e=>{
  let value=e.target.type==='checkbox'?e.target.checked:number(e.target)
  if(key==='limit')value=Math.round(value)
  change(()=>j.treeOptions={...treeDefaults,...j.treeOptions,[key]:value})
 }
 bind('addTree',()=>tool('tree'))
 bind('clearTrees',clear)
 bind('rebuildTrees',()=>tree({action:'rebuild'}))
}

