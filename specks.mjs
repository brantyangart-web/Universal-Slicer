// A 4K pixel count alone doesn't determine pitch. Use the printer's
// measured XY pitch to turn an area in square pixels into mm².
export function filterSettings(j){
 return j.islandFilter||{microns:35,pixels:1}
}
export const areaLimit=f=>f.pixels*(f.microns/1000)**2

// Reconstruct the small section directly from the sliced triangles.
// A coarse scan cell may represent a much smaller physical feature.
// Sum absolute triangle fans about a known interior sample. This bounds
// area from above even for a concave outline or inconsistent winding.
function localArea(part,i,x,y,bounds,limit,adjacent){
 const {raw,bins,g}=part
 if(i<0||i>=g.n)return 0
 const z=(i+.5)*g.layer
 const [l,r,b,t]=bounds
 let area=0,crossings=0
 const ends=new Map()
 function vertex(u,v){
  const key=Math.round(u*1e6)+','+Math.round(v*1e6)
  ends.set(key,(ends.get(key)||0)+1)
 }
 for(const k of bins[i>>4]){
  const a=raw[k+2]>z,c=raw[k+5]>z,d=raw[k+8]>z
  if(a===c&&c===d)continue
  const m=c===d?k:a===d?k+3:k+6
  const n=m===k+6?k:m+3,p=m===k?k+6:m-3
  const f=(z-raw[m+2])/(raw[n+2]-raw[m+2])
  const q=(z-raw[m+2])/(raw[p+2]-raw[m+2])
  const ax=raw[m]+f*(raw[n]-raw[m])-x,ay=raw[m+1]+f*(raw[n+1]-raw[m+1])-y
  const bx=raw[m]+q*(raw[p]-raw[m])-x,by=raw[m+1]+q*(raw[p+1]-raw[m+1])-y
  if((ay>0)!==(by>0)&&ax-ay*(bx-ax)/(by-ay)>0)crossings++
  if(Math.max(ax,bx)<l||Math.min(ax,bx)>r||Math.max(ay,by)<b||Math.min(ay,by)>t)continue
  // Keep any continuation, clipped outline, or uncertain measurement.
  if(adjacent||Math.min(ax,bx)<l||Math.max(ax,bx)>r||Math.min(ay,by)<b||Math.max(ay,by)>t)return Infinity
  if(ax===bx&&ay===by)continue
  area+=Math.abs(ax*by-bx*ay)/2
  if(area>=limit)return Infinity
  vertex(ax,ay);vertex(bx,by)
 }
 if(adjacent)return crossings%2?Infinity:0
 if(!area||!(crossings%2)||[...ends.values()].some(count=>count!==2))return Infinity
 return area
}

export function transient(part,i,cells,pt,limit){
 const {g}=part,{pitch,w}=g
 if(!(limit>0)||cells.length>Math.max(4,Math.ceil(4*limit/(pitch*pitch))))return false
 const cx=pt%w,cy=Math.floor(pt/w)
 let l=0,r=0,b=0,t=0
 for(const k of cells){
  const dx=k%w-cx,dy=Math.floor(k/w)-cy
  l=Math.min(l,dx);r=Math.max(r,dx);b=Math.min(b,dy);t=Math.max(t,dy)
 }
 const rect=[(l-1)*pitch,(r+1)*pitch,(b-1)*pitch,(t+1)*pitch]
 const x=g.x0+(cx+.5)*pitch,y=g.y0+(cy+.5)*pitch
 if(localArea(part,i,x,y,rect,limit,false)>=limit*(1-1e-6))return false
 return !localArea(part,i+1,x,y,rect,limit,true)&&!localArea(part,i-1,x,y,rect,limit,true)
}
