export const directions=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)])
export const diagonals=directions.map(([x,y])=>{
 const c=Math.cos(Math.PI/12),s=Math.sin(Math.PI/12)
 return [x*c-y*s,y*c+x*s]
})
export const landingRadii=thorough=>thorough?[.8,1.45,2.2,3,3.9,5,6.3,7.8,9.5,12,15]:[1.5,2.6,3.9,5.5,7.5,10]
