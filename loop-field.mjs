import {distances} from './distance-field.mjs'

// Distance from each filled sample to its material boundary in line widths.
// The grid has a clear margin. Seed the inside edge on both sides of a
// material change so one transform handles holes, supports and the model.
export function loopField({w,h,pitch},roles,width){
 if(!(width>0&&Number.isFinite(width))||roles.length!==w*h)throw Error('Invalid perimeter preview.')
 const squared=new Float32Array(w*h)
 for(let i=0;i<roles.length;i++){
  const r=roles[i]
  if(r&&roles[i-1]===r&&roles[i+1]===r&&roles[i-w]===r&&roles[i+w]===r)squared[i]=w*w+h*h
 }
 distances(squared,[w,h,1])
 const field=new Float16Array(w*h),scale=pitch/width
 for(let i=0;i<field.length;i++)if(roles[i])field[i]=(Math.sqrt(squared[i])+.5)*scale
 return new Uint16Array(field.buffer)
}
