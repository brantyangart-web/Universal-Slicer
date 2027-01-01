import {Ray,DoubleSide} from 'three'
import {vec,arr} from './geometry.mjs'
// Classify broad, connected patches using the same projected samples as
// overhang placement. Reject tiny details and cumulative drift on curves.
function patches(columns,pitch,rim,fill){
  let countPatches=0
  const neighbors=[[0,1],[1,0],[0,-1],[-1,0]]
  for(const column of columns.values())for(const seed of column){
    if(seed.seen)continue
    const members=[seed],{p,n}=seed
    seed.seen=members
    for(const current of members){
      const {x,y}=current
      for(const [a,b] of neighbors){
        const list=columns.get((x+a)+','+(y+b))
        if(!list)continue
        for(const point of list){
          if(point.seen||Math.abs(point.n.dot(n))<.992)continue
          const q=point.p
          if(Math.abs(n.x*(q[0]-p[0])+n.y*(q[1]-p[1])+n.z*(q[2]-p[2]))>.09)continue
          members.push(point);point.seen=members
        }
      }
    }
    if(members.length<12||members.length*pitch*pitch<12)continue
    countPatches++
    for(const point of members){
      point.flat=true
      const {x,y}=point
      let count=0
      for(const [a,b] of neighbors){
        if(columns.get((x+a)+','+(y+b))?.some(q=>q.seen===members))count++
      }
      if(count<2)continue
      if(count<4)rim.push(point.p)
      else fill.push(point.p)
    }
  }
  return countPatches
}

// Shared, model-local underside sampling for resin posts and FDM trees.
export function overhangSamples(g,spacing,threshold,flat=true,progress=()=>{}){
    const box=g.boundingBox
    const pitch=Math.max(.35,Math.min(1,spacing*(flat?.19:.35)),
      Math.sqrt((box.max.x-box.min.x)*(box.max.y-box.min.y)/120000))
    const down=threshold
    const start=box.min.z-.1,dir=vec([0,0,1]),rim=[],fill=[]
    const columns=new Map(),regular=[]
    const nx=Math.max(1,Math.ceil((box.max.x-box.min.x)/pitch)),ny=Math.max(1,Math.ceil((box.max.y-box.min.y)/pitch))
    for(let ix=0;ix<nx;ix++){
      const x=box.min.x+(ix+.5)*(box.max.x-box.min.x)/nx
      for(let iy=0;iy<ny;iy++){
        const y=box.min.y+(iy+.5)*(box.max.y-box.min.y)/ny
        const list=g.boundsTree.raycast(new Ray(vec([x,y,start]),dir),DoubleSide).sort((a,b)=>a.distance-b.distance)
        let last=-1,winding=0
        for(let i=0;i<list.length;i++){
          const hit=list[i],n=hit.face.normal
          if(hit.distance-last<.001)continue
          last=hit.distance
          const outside=winding===0
          winding+=n.z>0?-1:1
          if(!outside&&i!==0)continue
          const nz=Math.abs(n.z)
          if(nz<down&&!(flat&&nz>.8))continue
          const sample={p:arr(hit.point),x:ix,y:iy,n}
          if(flat&&nz>.8){
            const key=ix+','+iy
            if(!columns.has(key))columns.set(key,[])
            columns.get(key).push(sample)
          }
          if(nz>=down)regular.push(sample)
        }
      }
      progress(.64+.31*(x-box.min.x)/(box.max.x-box.min.x))
    }
    const flatCount=flat?patches(columns,pitch,rim,fill):0
    return {pitch,regular,rim,fill,flatCount}
}
