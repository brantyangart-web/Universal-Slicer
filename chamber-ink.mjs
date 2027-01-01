import * as T from 'three'
import {markProjection,markSize} from './chamber-marks.mjs'

// Each batch draws the existing chamber buffer once, even with multiple
// strokes from different viewpoints. No triangle selection or mesh edits.
const capacity=16
function batch(parent){
 const size=markSize*markSize
 const texture=new T.DataArrayTexture(new Uint8Array(size*capacity),markSize,markSize,capacity)
 texture.format=T.RedFormat
 texture.minFilter=texture.magFilter=T.NearestFilter
 const frames=Array.from({length:capacity},()=>new T.Matrix4())
 const material=new T.ShaderMaterial({
  uniforms:{ink:{value:texture},frames:{value:frames},count:{value:0}},
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:`
   varying vec3 plate;
   void main(){
    plate=position;
    gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.0));
   }`,
  fragmentShader:`
   varying vec3 plate;
   uniform highp sampler2DArray ink;
   uniform mat4 frames[${capacity}];
   uniform int count;
   void main(){
    for(int i=0;i<count;i++){
     vec3 p=(frames[i]*vec4(plate,1.)).xyz;
     if(p.z>0.00001||min(p.x,p.y)<0.||max(p.x,p.y)>=1.)continue;
     if(texture(ink,vec3(p.xy,float(i))).r>.5){
      gl_FragColor=vec4(1.,.035,.10,1.);return;
     }
    }
    discard;
   }`
 })
 const mesh=new T.Mesh(parent.geometry,material)
 mesh.renderOrder=3;mesh.raycast=()=>{}
 parent.add(mesh)
 const drawn=[]
 function update(masks){
  material.uniforms.count.value=masks.length
  for(const [i,m] of masks.entries()){
   frames[i].copy(m.matrix)
   if(drawn[i]===m.data)continue
   drawn[i]=m.data
   texture.image.data.set(m.data,i*size)
   texture.addLayerUpdate?.(i);texture.needsUpdate=true
  }
 }
 return {update,dispose(){mesh.removeFromParent();texture.dispose();material.dispose()}}
}
export function chamberInk(shapes,pose){
 const layers=new Map()
 function update(cuts){
  const byId=new Map()
  for(const stroke of cuts){
   const shape=shapes[stroke.id]
   if(!shape?.visible)continue
   const mask=markProjection(stroke,pose)
   if(!mask)continue
   if(!byId.has(stroke.id))byId.set(stroke.id,[])
   byId.get(stroke.id).push(mask)
  }
  for(const id of byId.keys())if(!layers.has(id))layers.set(id,[])
  for(const [id,list] of layers){
   const marks=byId.get(id)||[],n=Math.ceil(marks.length/capacity)
   while(list.length>n)list.pop().dispose()
   while(list.length<n)list.push(batch(shapes[id]))
   list.forEach((layer,i)=>layer.update(marks.slice(i*capacity,(i+1)*capacity)))
  }
 }
 return {update,dispose:()=>update([])}
}
