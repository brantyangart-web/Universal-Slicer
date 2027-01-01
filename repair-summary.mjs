import {tr} from './check-panel.mjs'

export function repairSummary(r){
 if(!r)return ''
 const notes=[]
 if(r.loose)notes.push(tr(r.loose+' loose pieces removed',r.loose+' 个碎片已删除'))
 if(r.union)notes.push(tr('Overlapping solids joined','已合并重叠实体'))
 if(r.welds)notes.push(tr(r.welds+' vertices joined within '+r.tolerance+' mm',r.welds+' 个顶点已合并，公差 '+r.tolerance+' mm'))
 if(r.removed)notes.push(tr(r.removed+' duplicate or collapsed faces removed','已清除 '+r.removed+' 个重复或退化面'))
 if(r.fins)notes.push(tr(r.fins+' dangling faces removed','已删除 '+r.fins+' 个悬空面'))
 if(r.flips)notes.push(tr(r.flips+' faces reoriented','已修正 '+r.flips+' 个面朝向'))
 if(r.splits)notes.push(tr(r.splits+' T-junctions joined','已连接 '+r.splits+' 处 T 形接缝'))
 if(r.patches)notes.push(tr(r.patches+' openings filled','已填补 '+r.patches+' 个开口'))
 if(r.openings)notes.push(tr(r.openings+' openings left open','保留 '+r.openings+' 个开口'))
 if(r.skipped)notes.push(tr(r.skipped+' separate pieces left untouched','保留 '+r.skipped+' 个独立部件'))
 if(r.openings||r.skipped)notes.push(tr('Mesh still needs repair before printing','打印前仍需修复网格'))
 return notes.join(' · ')
}
