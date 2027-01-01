import {relation,dims,vec,trunkTop} from './geometry.mjs'
import {baseMode,substantial,contactEnds,tightPosts} from './contact-fit.mjs'
import {needsRebuild} from './fdm-mesh.mjs'

// Consume the same layer buffers as island review, before the next sweep
// overwrites them. Track material and plate contact separately from peel load.
export function layerMetrics(grid){
 const {layer,n,pitch}=grid
 const stats={layer,n,pitch,bed:0,volume:0,peak:0,peakAt:0,combined:0,jump:0,jumpAt:0,first:-1}
 let prev=0
 function measure(i,mask){
  let any=0,model=0
  for(let k=0;k<mask.length;k++){
   if(mask[k])any++
   if(mask[k]===1)model++
  }
  const area=model*pitch*pitch,total=any*pitch*pitch
  if(!i)stats.bed=total
  if(model&&stats.first<0)stats.first=i
  if(area>stats.peak){stats.peak=area;stats.peakAt=i}
  if(model)stats.combined=Math.max(stats.combined,total)
  if(area-prev>stats.jump){stats.jump=area-prev;stats.jumpAt=i}
  stats.volume+=area*layer
  prev=area
 }
 return {measure,stats}
}

// Contacts on a branch count only if a valid stem connects them to the plate.
// The extent test avoids credit for a cluster of anchors in one tiny spot.
export function contactMetrics(j,g,errors=new Map(),links=relation(j),stats=null){
 const s=j.settings[j.mode],r={tight:[],close:[],overlap:[],large:[],short:[],tall:[],anchors:[],heavy:0,ends:0}
 if(j.mode!=='Resin')return r
 r.tight=tightPosts(j,g,errors,links).map(v=>v.id)
 const tied=new Set()
 if(j.bracing)for(const p of j.posts)for(const [id] of p.ties||[]){tied.add(p.id);tied.add(id)}
 const {min,max}=g.boundingBox
 const zone=Math.min(min.z+.38*(max.z-min.z),stats?(stats.peakAt+.5)*stats.layer:Infinity)
 const anchors=new Set()
 for(const {p,d,nearest,top,overlap} of contactEnds(j,links)){
  r.ends++
  if(nearest<.65)r.close.push(p.id)
  if(overlap)r.overlap.push(p.id)
  if(d>.231)r.large.push(p.id)
  if(!top||p.stick)continue
  const width=dims(j,p,links).trunk
  if(vec(p.tip).distanceTo(vec(p.high))-width/2<.45)r.short.push(p.id)
  if(!p.parent&&!p.bridge&&!tied.has(p.id)&&trunkTop(p)[2]-p.low[2]>Math.max(18,width*26))r.tall.push(p.id)
  if(d<.29||p.tip[2]>zone||p.bridge||errors.has(p.id))continue
  const host=p.parent?links.byId.get(p.parent):p
  if(!host||host.bridge||host.parent||errors.has(host.id))continue
  const key=Math.floor((p.tip[0]-min.x)/3)+','+Math.floor((p.tip[1]-min.y)/3)
  if(!anchors.has(key)){anchors.add(key);r.anchors.push(p.id)}
  if(d>=.38)r.heavy++
 }
 return r
}

export function anchorTarget(j,m){
 if(!m||j.mode!=='Resin'||m.first<=0||!substantial(m)&&j.settings.Resin.purpose!==2)return 0
 return Math.max(3,Math.ceil(m.peak/65),Math.ceil(m.volume/2000))
}

// These are geometry review thresholds, not a physical force or cure model.
// Actions carry either a 0-based preview layer or selectable post IDs.
export function risks(j,m,c,errors,islands,zh=false){
 const list=[],s=j.settings[j.mode],resin=j.mode==='Resin',has=j.posts.length||j.forest?.tips.length
 const t=(en,cn)=>zh?cn:en
 function add(key,severe,title,detail,target={}){
  list.push({key,severe,title,detail,...target})
 }
 if(errors.size)add('errors',true,t('Invalid supports','支撑几何异常'),t(
  errors.size+' supports failed contact or collision checks. Inspect orange supports before printing.',
  errors.size+' 根支撑接触或碰撞检查未通过。打印前请检查橙色支撑。'),{ids:[...errors.keys()]})
 if(m){
  const bed=m.bed.toFixed(1),peak=Math.round(m.peak)
  if(m.first<0)add('empty',true,t('Model missing from layers','切层未检测到模型'),t('Check scale, orientation and mesh fill.','请检查比例、朝向和网格填充。'))
  if(!m.bed||m.bed<Math.max(resin?2:4,.05*m.peak)&&m.peak>8)add('bed',true,t('Limited plate contact','平台接触面积不足'),t(
   'First layer '+bed+' mm². Inspect the first layer. Widen the raft or brim, add plate roots or reseat the part.',
   '首层 '+bed+' mm²。检查首层，扩大底筏或裙边，增加落地支柱或重新放置模型。'),{layer:0})
  if(m.first>0&&!has)add('floating',true,t('Part starts above the bed','模型悬空'),t('Add supports or lower the model onto the plate.','请添加支撑或将模型移至平台。'),{layer:m.first})
  if(resin&&m.first>0&&has&&(substantial(m)||s.purpose===2)){
   const goal=anchorTarget(j,m)
   if(c.anchors.length<goal)add('release',true,t('Part may pull off the supports','模型可能从支撑上脱落'),t(
    peak+' mm² peak section. '+c.anchors.length+' early anchor zones with tips ≥0.29 mm, target about '+goal+'. If the raft and stems stay behind, try Base + Refit or tilt the part.',
    '峰值截面 '+peak+' mm²。早期接触直径 ≥0.29 mm 的锚固区有 '+c.anchors.length+' 个，建议约 '+goal+' 个。若底筏与支柱仍在平台上，试用底座模式重新适配或倾斜模型。'),{layer:m.peakAt})
  }
  if(resin&&m.first>0&&(m.jump>Math.max(35,m.peak*.2)||m.peak>=600)){
   const abrupt=m.jump>Math.max(35,m.peak*.2)
   add('peel',false,t('High peel load possible','剥离负载可能过高'),t(
    (abrupt?'Section grows by '+Math.round(m.jump)+' mm² in one layer. ':'Peak model section '+peak+' mm². ')+'Compare angles to reduce the exposed area. Check hollow parts for a vent path.',
    (abrupt?'单层截面增大 '+Math.round(m.jump)+' mm²。':'模型峰值截面 '+peak+' mm²。')+'比较不同角度以减少曝光面积，空心件请检查通气孔。'),{layer:abrupt?m.jumpAt:m.peakAt})
  }
  if(m.warnings)add('outline',false,t('Approximate outlines','轮廓为估算值'),t('Some rows have inconsistent crossings. Inspect thin walls and openings in preview.','部分扫描线交点异常。请在预览中检查薄壁和开口。'))
  if(m.truncated)add('limit',true,t('Island list truncated','孤岛列表未完整显示'),t('Only the first 3,000 starts were reviewed. Resolve them and rescan.','仅检查了前 3000 个起点。请处理后重查。'))
 }
 if(islands)add('islands',resin||s.gap<=0,t('Unsupported starts','悬空起点'),t(
  islands+' unresolved. '+(!resin&&s.gap>0?'Check planned gaps and short bridges in your slicer.':'Open the island list to inspect or add supports.'),
  islands+' 处未解决。'+(!resin&&s.gap>0?'在切片软件中核对预留间隙和短桥。':'打开孤岛列表进行检查或添加支撑。')),{markers:true})
 if(resin){
  if(c.tight.length)add('fusion',true,t('Trunks may fuse to the model','支柱可能与模型粘连'),t(
   c.tight.length+' support bodies enter the '+s.clearance.toFixed(2)+' mm margin. Move the shaft or elbow away, or try Refit. Contact cones are excluded.',
   c.tight.length+' 根支撑进入 '+s.clearance.toFixed(2)+' mm 安全间距。请移开支柱或关节，或重新适配。已排除接触锥。'),{ids:c.tight})
  if(c.close.length)add('crowding',c.overlap.length>0,t('Contacts may tear details','密集接触可能损伤细节'),t(
   c.close.length+' ends within 0.65 mm of another, '+c.overlap.length+' with overlapping diameter envelopes. Space or trim redundant tips, then recheck islands.',
   c.close.length+' 个接触端相距不足 0.65 mm，'+c.overlap.length+' 个直径范围重叠。分散或精简多余接触点，再检查孤岛。'),{ids:[...new Set([...c.overlap,...c.close])]})
  if(c.large.length&&(!m?s.purpose===1:!baseMode(s,m)))add('scars',false,t('Large contact marks','接触痕迹可能较大'),t(
   c.large.length+' tips exceed 0.23 mm. Try Character + Refit on fine details.',
   c.large.length+' 个接触端大于 0.23 mm。精细模型可选角色模式重新适配。'),{ids:c.large})
  if(c.short.length)add('taper',false,t('Little room for cutters','剪切空间不足'),t(
   c.short.length+' joints leave under 0.45 mm of taper. Lengthen tips where space allows.',
   c.short.length+' 处关节外的锥段不足 0.45 mm。空间允许时请延长。'),{ids:c.short})
  if(c.tall.length)add('flex',false,t('Slender unbraced trunks','细长支柱缺少加固'),t(
   c.tall.length+' stems exceed 26 diameters. Enable bracing or widen the stem.',
   c.tall.length+' 根支柱高度超过直径的 26 倍。请启用加固或加粗。'),{ids:c.tall})
 }else{
  if(needsRebuild(j))add('stale',true,t('Tree settings changed','树形参数已更改'),t('Rebuild trees to apply the current nozzle and layer settings.','重建树形支撑以应用当前喷嘴和层高设置。'))
  if(s.layer>.8*s.nozzle)add('nozzle',true,t('Layer height is high','层高过大'),t('Layer height exceeds 80% of nozzle width. Check your extrusion profile.','层高超过喷嘴直径的 80%。检查挤出配置。'))
  const gap=(Math.abs(s.gap)*s.layer).toFixed(2)
  if(has&&s.gap>0)add('gap',s.gap>1,t('Check the air gap','检查支撑间隙'),t(
   gap+' mm separation. Check the first supported paths for sagging. Reduce the gap if they start in air.',
   '间隙 '+gap+' mm。检查首层受支撑路径是否下垂，若路径悬空请减小间隙。'))
  if(has&&s.gap<0)add('padding',s.gap< -2,t('Padding may bond to the part','嵌入可能导致粘连'),t(
   gap+' mm of requested overlap. Review the sliced interface before increasing padding.',
   '设置的重叠深度为 '+gap+' mm。增加嵌入量前请检查切片接触层。'))
 }
 return list.sort((a,b)=>Number(b.severe)-Number(a.severe))
}
