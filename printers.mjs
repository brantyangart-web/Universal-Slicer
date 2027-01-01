// Manufacturer print volumes in XYZ order, mm. Source links are in README.
export const printers=[
 {name:'Elegoo Mars 4 Ultra',size:[153.36,77.76,165],mode:'Resin'},
 {name:'Elegoo Mars 5 Ultra',size:[153.36,77.76,165],mode:'Resin'},
 {name:'Elegoo Saturn 3 Ultra',size:[218.88,122.88,260],mode:'Resin'},
 {name:'Elegoo Saturn 4 Ultra 12K',size:[218.88,122.88,220],mode:'Resin'},
 {name:'Elegoo Saturn 4 Ultra 16K',size:[211.68,118.37,220],mode:'Resin'},
 {name:'Elegoo Jupiter SE',size:[277.848,156.264,300],mode:'Resin'},
 {name:'Anycubic Photon Mono 4',size:[153.4,87,165],mode:'Resin'},
 {name:'Anycubic Photon Mono 4 Ultra',size:[153.4,87,165],mode:'Resin'},
 {name:'Anycubic Photon Mono X 6Ks',size:[195.84,122.4,200],mode:'Resin'},
 {name:'Anycubic Photon Mono M7 Pro',size:[223.64,126.48,230],mode:'Resin'},
 {name:'Anycubic Photon Mono M7 Max',size:[297.5,164,300],mode:'Resin'},
 {name:'Creality HALOT R6',size:[130.56,82.62,160],mode:'Resin'},
 {name:'Creality HALOT-MAGE PRO',size:[228,128,230],mode:'Resin'},
 {name:'Creality HALOT-MAGE S',size:[223,126,230],mode:'Resin'},
 {name:'Phrozen Sonic Mini 8K S',size:[165,72,170],mode:'Resin'},
 {name:'Creality Ender-3 V3 SE',size:[220,220,250],mode:'FDM'},
 {name:'Creality K1 Max',size:[300,300,300],mode:'FDM'},
 {name:'Bambu Lab A1 mini',size:[180,180,180],mode:'FDM'},
 {name:'Bambu Lab A1',size:[256,256,256],mode:'FDM'},
 {name:'Bambu Lab P1S',size:[256,256,256],mode:'FDM'}
]
export function buildVolume(job){
 const p=job.printer
 if(p==='custom'){
  if(!Array.isArray(job.customVolume)||job.customVolume.length!==3||!job.customVolume.every(n=>Number.isFinite(n)&&n>=1&&n<=5000))throw Error('Invalid build volume.')
  return job.customVolume
 }
 if(!p)return null
 const printer=printers.find(item=>item.name===p)
 if(!printer)throw Error('Unknown printer preset.')
 return printer.size
}
// XY zero is the middle of the bed. Use the rendered solid extents, including
// the raft lip, shoulder joints and braces, without tessellating them again.
export function outsideVolume(volume,boxes){
 if(!volume)return []
 const [x,y,z]=volume
 const limits=[[-x/2,x/2],[-y/2,y/2],[0,z]]
 return ['x','y','z'].filter((axis,i)=>boxes.some(({min,max})=>
  min[axis]<limits[i][0]-.001||max[axis]>limits[i][1]+.001)).map(a=>a.toUpperCase())
}

// Center rows of actual footprints, keeping support edits and Z positions.
// Calculate all offsets before moving anything. A failed fit leaves the job alone.
export function arrange(volume,boxes,gap=3){
 if(!volume||!boxes.length)return null
 const [width,depth]=volume
 const parts=boxes.map(({min,max},i)=>({i,w:max.x-min.x,h:max.y-min.y,
  x:(max.x+min.x)/2,y:(max.y+min.y)/2})).sort((a,b)=>b.h-a.h||b.w-a.w)
 const rows=[]
 for(const item of parts){
  if(item.w>width)return null
  let row=rows.find(r=>r.w+gap+item.w<=width)
  if(!row){row={w:0,h:item.h,parts:[]};rows.push(row)}
  row.w+=item.w+(row.parts.length?gap:0);row.parts.push(item)
 }
 const height=rows.reduce((n,row)=>n+row.h+gap,-gap)
 if(height>depth)return null
 let y=-height/2
 const offsets=[]
 for(const row of rows){
  let x=-row.w/2
  for(const p of row.parts){
   offsets[p.i]=[x+p.w/2-p.x,y+row.h/2-p.y]
   x+=p.w+gap
  }
  y+=row.h+gap
 }
 return offsets
}
