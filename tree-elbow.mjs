import {clearRows} from './fdm-clearance.mjs'

// Contact order is shared by tipSlices and the tree selection IDs. A stick
// has no free elbow, and its start point is itself a contact.
export function treeElbow(forest,index){
 if(!forest||index<0)return
 for(const part of forest.parts){
  if(part.kind!=='tip'&&part.kind!=='stick')continue
  if(index--===0){
   if(part.kind==='tip'&&part.rows[0][2]>0)return part.rows[0].slice(0,3)
   return
  }
 }
}

// Copy only incident parts. Keep row indices stable for linked bridges.
export function moveTreeElbow(forest,from,to,g){
 const at=row=>from.every((v,i)=>Math.abs(row[i]-v)<.00001)
 const changed=[]
 for(const [i,part] of forest.parts.entries()){
  if(!['tip','branch','stem'].includes(part.kind))continue
  const rows=part.rows,first=at(rows[0]),last=part.kind!=='tip'&&at(rows.at(-1))
  if(!first&&!last)continue
  const moved=rows.map((row,k)=>{
   // Distribute the displacement across organic branch samples.
   const t=part.kind==='branch'?k/(rows.length-1):k===0?0:k===rows.length-1?1:null
   if(t===null)return row
   const weight=first?1-t:t
   return weight?row.map((v,d)=>d<3?v+(to[d]-from[d])*weight:v):row
  })
  for(let k=1;k<moved.length;k++){
   if(moved[k]===rows[k]&&moved[k-1]===rows[k-1])continue
   if(moved[k][2]<=moved[k-1][2]+.001)return {error:'Too little height'}
   if(!clearRows(g,[moved[k-1],moved[k]],0,forest.yaw))return {error:'Shaft intersects model'}
  }
  changed.push([i,{...part,rows:moved}])
 }
 const parts=forest.parts.slice()
 for(const [i,part] of changed)parts[i]=part
 return {forest:{...forest,parts},preview:{parts:changed.map(([,part])=>part),yaw:forest.yaw}}
}
