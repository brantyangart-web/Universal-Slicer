import {Vector3,Vector4} from 'three'
import {resin} from './placement.mjs'

// A new material on the original pick mesh. Color only the surface inside
// the cutter, including folds and slanted rims. No mesh edits while moving.
// One extra slot is reserved for the cursor.
const limit=65
export function drillSurface(clip){
 const material=resin(0xbdbec4)
 material.clippingPlanes=[clip]
 const entries=Array.from({length:limit},()=>new Vector4())
 const axes=Array.from({length:limit},()=>new Vector4())
 const uniforms={boreEntries:{value:entries},boreAxes:{value:axes},boreCount:{value:0},
  boreSelected:{value:-1},boreHover:{value:-1}}
 const setup=material.onBeforeCompile
 material.onBeforeCompile=shader=>{
  setup(shader)
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader='varying vec3 borePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nborePoint=position;')
  shader.fragmentShader=`
   varying vec3 borePoint;
   uniform vec4 boreEntries[${limit}],boreAxes[${limit}];
   uniform int boreCount,boreSelected,boreHover;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 dx=dFdx(borePoint),dy=dFdy(borePoint);
   for(int i=0;i<boreCount;i++){
    vec4 entry=boreEntries[i],bore=boreAxes[i];
    vec3 d=borePoint-entry.xyz;
    float z=dot(d,bore.xyz);
    if(z < -max(.4,1.2*entry.w) || z>abs(bore.w))continue;
    vec3 radial=d-z*bore.xyz;
    float r2=dot(radial,radial);
    if(r2>entry.w*entry.w)continue;
    bool picked=i==boreSelected,hover=i==boreHover;
    float r=sqrt(r2);
    vec3 unit=radial/max(.00001,r);
    float pixel=length(vec2(dot(dx,unit),dot(dy,unit)));
    float line=clamp(pixel*((picked||hover)?2.4:1.25),.018*entry.w,.26*entry.w);
    float rim=1.-smoothstep(.5*line,1.5*line,entry.w-r);
    vec3 edge=picked?vec3(1.,.57,.025):hover?vec3(.73,1.,.27):vec3(.69,.54,1.);
    if(bore.w<0.&&!picked)edge=vec3(1.,.08,.12);
    vec3 inset=vec3(.011,.007,.019)+vec3(.10,.085,.15)*smoothstep(.63,1.,r/entry.w);
    outgoingLight=mix(inset,edge,rim);
    if(picked)break;
   }
   #include <opaque_fragment>
  `)
 }
 function set(i,p){
  const m=p.transform
  axes[i].set(m[8],m[9],m[10],p.status==='open'?p.reach:-p.reach)
  entries[i].set(m[12]+m[8]*p.lead,m[13]+m[9]*p.lead,m[14]+m[10]*p.lead,p.diameter*.5)
 }
 let count=0
 function update(list,selected){
  count=list.length
  for(let i=0;i<count;i++)set(i,list[i].path)
  uniforms.boreSelected.value=selected
  hover()
 }
 function hover(p,index=-1){
  if(p)set(count,p)
  uniforms.boreCount.value=count+(p?1:0)
  uniforms.boreHover.value=p?count:index
 }
 // Match the visible footprint. A small screen tolerance makes tiny
 // holes easier to pick. Test the first visible surface, including an
 // exposed exit on the far side of a through-hole.
 const diff=new Vector3()
 function markerAt(hit,pixel){
  if(!hit)return -1
  let best=Infinity,found=-1
  for(let i=0;i<count;i++){
   const a=axes[i],c=entries[i]
   diff.copy(hit.point).sub(c)
   const z=diff.dot(a)
   if(z < -Math.max(.4,c.w*1.2)||z>Math.abs(a.w))continue
   const r=diff.addScaledVector(a,-z).length()
   if(r>Math.max(c.w,5*pixel))continue
   const score=r/c.w+Math.abs(z)*.01
   if(score<best){found=i;best=score}
  }
  return found
 }
 return {material,update,set,hover,markerAt}
}
