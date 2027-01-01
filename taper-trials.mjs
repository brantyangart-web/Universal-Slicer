import fs from 'node:fs'
import {BoxGeometry} from 'three'
import {newJob,triangles,join,stl,index} from './geometry.mjs'
import {initPlate} from './plate.mjs'
import {grow} from './fdm-plan.mjs'
import {treeDefaults,forestMesh} from './fdm-mesh.mjs'
import {starts} from './fdm-paths.mjs'
import check from './check-slice.cjs'
import assert from 'node:assert/strict'

export function sample(height,tilt,offset,reinforce,layer=.1,block=false){
 const roof=triangles(new BoxGeometry(5,5,1).translate(0,0,height+.5))
 const raw=block?join([roof,triangles(new BoxGeometry(1,4,18).translate(1.59,0,12))]):roof
 const job=initPlate(newJob('Taper',raw,height))
 job.mode='FDM'
 Object.assign(job.settings.FDM,{layer,tip:.6})
 job.treeOptions={...treeDefaults,tilt,reinforce}
 job.forest=grow(raw,job,{action:'add',point:[0,0,height],solo:true})
 if(offset)job.forest=grow(raw,job,{action:'offset',id:0,offset:[offset,0]})
 return {raw,job}
}
if(process.argv.includes('--slice'))for(const layer of [.1,.08])for(const on of [false,true]){
 const positions=[[-40,10,35,0],[-15,40,35,0],[10,40,35,10],[35,40,55,10]]
 const pieces=[],samples=[]
 for(const [x,h,t,d] of positions){
  const {raw,job}=sample(h,t,d,on,layer)
  const f=job.forest,stem=f.parts.find(p=>p.kind==='stem'),branch=f.parts.find(p=>p.kind==='branch')
  const piece=process.argv.includes('--roof')?join([raw,forestMesh(f)]):forestMesh(f).slice()
  for(let i=0;i<piece.length;i+=3){piece[i]+=100+x;piece[i+1]+=100}
  pieces.push(piece)
  const range=branch?[branch.rows[0][2]+.3,branch.rows.at(-1)[2]-.3]:[1,h-2]
  samples.push({x,h,t,d,range,base:stem.rows[1][3],elbow:branch?.rows[0][3],areas:[],coverage:[]})
 }
 const file=stl(join(pieces))
 if(layer===.1&&!process.argv.includes('--roof')&&process.argv.includes('--save')){
  fs.mkdirSync('FDM tests/Trunks',{recursive:true})
  fs.writeFileSync('FDM tests/Trunks/'+(on?'Reinforced':'Original')+' trunks.stl',new Uint8Array(file))
 }
 const {bytes,warning}=await check.checkSlice(file,layer,new AbortController().signal)
 const result=starts(bytes,[100,100],(z,mask,prev,active,scale,w)=>{
  for(const p of samples){
   if(z<p.range[0]||z>p.range[1])continue
   let n=0,k=0
   for(const v of active){
    const x=(v%w-40)/scale-100
    if(x<p.x-5||x>p.x+15)continue
    n++;if(prev[v])k++
   }
   p.areas.push(k/(scale*scale))
   p.coverage.push(n?k/n:0)
  }
 })
 if(!process.argv.includes('--roof'))assert(!warning&&!result.spots.length)
 const median=a=>a.sort((a,b)=>a-b)[a.length>>1]
 console.log({layer,on,warning,starts:result.spots.length,spots:result.spots.map(p=>p[0]),layers:result.layers})
 for(const {x,h,t,d,base,elbow,areas,coverage} of samples){
  console.log(h,t,d,...[base,elbow||0,median(areas),Math.min(...areas),median(coverage)].map(x=>x.toFixed(3)))
  assert(Math.min(...areas)>0)
 }
}
