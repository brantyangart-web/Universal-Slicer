import {cutPlane} from './cut-plane-ui.mjs'
import * as T from 'three'
import {agentView} from './agent-view.mjs'
import {join,world} from './geometry.mjs'

export async function splitDialog($,ask,raw,pose,pieces){
 const loose=!!pieces,viewer=agentView(world(loose?join(pieces.map(p=>p.raw)):raw,pose))
 const dialog=$('dialog'),panel=$('dialogContent')
 dialog.classList.add('splitReview')
 const prompt=ask(loose?'Separate '+pieces.length+' pieces?':'Split by plane',
  'Pieces stay in place as independent models. Supports, rafts and island records for this model will be cleared in both processes. Ctrl+Z restores them.',
  loose?'Separate pieces':'Split model')
 let result,cleanup
 try{
  panel.insertAdjacentHTML('beforeend',`
   ${loose?'':`<div class="cutToolbar"><div class="segment pair"><button id="cut_translate">Move</button><button id="cut_rotate">Rotate</button><button id="cut_scale">Scale</button></div>
    <label>Width <input type="number" id="cutWidth" min=".001" step=".1"></label>
    <label>Height <input type="number" id="cutHeight" min=".001" step=".1"></label>
    <button id="cutFit">Fit plane</button></div>
    <div class="hint">Drag the handles. Cover a complete section inside the blue rectangle. Middle drag orbits the view.</div>`}
   <div id="splitCanvas"></div>
   ${loose?'':`<div class="splitControls">
    <div class="segment pair">${['X','Y','Z'].map(k=>'<button id="split'+k+'">'+k+'</button>').join('')}</div>
    <input type="range" id="splitSlide" aria-label="Cut position" min="0" max="1000" value="500">
    <label>From minimum <input type="number" id="splitDistance" step="0.1"> mm</label>
   </div>
   <label class="setting">Seal cut faces<input type="checkbox" id="splitSeal" checked></label>`}
   <div class="hint" id="splitHint"></div>`)
  $('splitCanvas').append(viewer.canvas)
  const view=viewer.inspectMesh(),{model,draw}=view
  const mat=model.material
  mat.color.setHex(0xffffff)
  if($('wireframe').classList.contains('on')){
   const wires=new T.Mesh(model.geometry,new T.MeshBasicMaterial({color:0x211735,wireframe:true,transparent:true,opacity:.65}))
   model.add(wires);mat.polygonOffset=true;mat.polygonOffsetFactor=1;mat.polygonOffsetUnits=1
   mat.addEventListener('dispose',()=>wires.material.dispose())
  }
  if(loose){
   const colors=new Uint8Array(model.geometry.attributes.position.count*3)
   const palette=[0xaca1ee,0x8cea9a,0xffbe59,0x67d7ff,0xf48e9c,0xe3a1ff]
   let k=0
   pieces.forEach((p,i)=>{
    const c=new T.Color(palette[i%palette.length])
    const end=k+p.raw.length
    while(k<end){colors[k++]=255*c.r;colors[k++]=255*c.g;colors[k++]=255*c.b}
   })
   model.geometry.setAttribute('color',new T.BufferAttribute(colors,3,true))
   mat.vertexColors=true
   $('splitHint').textContent='Each connected piece becomes a model. Colors are for preview only.'
   result=true
  }else{
   cleanup=cutPlane($,viewer,view,pose,value=>result=value)
  }
  mat.needsUpdate=true;draw()
  if(await prompt)return result
 }finally{
  cleanup?.();$('confirm').disabled=false;dialog.classList.remove('splitReview');viewer.dispose()
 }
}
