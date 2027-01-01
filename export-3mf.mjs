import {Zip,ZipDeflate,strToU8} from 'three/addons/libs/fflate.module.js'
import {supports} from './geometry.mjs'
import {configFor} from './models.mjs'
import {buildVolume} from './printers.mjs'
import {Box3} from 'three'

const xml='<?xml version="1.0" encoding="UTF-8"?>'
const escape=s=>s.replace(/[\x00-\x1f]/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const meta=(key,value)=>'<metadata key="'+key+'" value="'+value+'"/>'

// Stream XML in bounded chunks so large support meshes need no giant string.
function writeMesh(write,raw,id,name){
 write('<object id="'+id+'" type="model" name="'+name+'"><mesh><vertices>')
 const vertices=new Map(),faces=new Uint32Array(raw.length/3)
 for(let i=0;i<raw.length;i+=3){
  const x=raw[i],y=raw[i+1],z=raw[i+2],key=x+','+y+','+z
  let v=vertices.get(key)
  if(v===undefined){
   v=vertices.size;vertices.set(key,v)
   write('<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>')
  }
  faces[i/3]=v
 }
 vertices.clear()
 write('</vertices><triangles>')
 for(let i=0;i<faces.length;i+=3)write('<triangle v1="'+faces[i]+'" v2="'+faces[i+1]+'" v3="'+faces[i+2]+'"/>')
 write('</triangles></mesh></object>')
}
export function multipart3mf(j,raw,walls=2){
 if(j.mode!=='FDM'||![1,2].includes(walls))throw Error('Invalid FDM export settings.')
 const chunks=[]
 const zip=new Zip((error,data)=>{if(error)throw error;chunks.push(data)})
 function entry(path){
  const file=new ZipDeflate(path,{level:3})
  zip.add(file)
  let text=''
  return (s,final=false)=>{
   text+=s
   if(final||text.length>262144){file.push(strToU8(text),final);text=''}
  }
 }
 entry('[Content_Types].xml')(xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/octet-stream"/></Types>',true)
 entry('_rels/.rels')(xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',true)
 const write=entry('3D/3dmodel.model')
 write(xml+'<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">Universal Slicer</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>')
 let config=xml+'<config>',build='',instances='',id=0
 const [w,h]=buildVolume(j)||[256,256],box=new Box3().setFromArray(raw)
 const dx=(w-box.min.x-box.max.x)/2,dy=(h-box.min.y-box.max.y)/2
 for(const [i,part] of j.parts.entries()){
  const name=escape(part.name.replace(/\.(stl|obj)$/i,'')),model=raw.subarray(part.offset,part.offset+part.length)
  const extra=supports({...configFor(j,i),parts:undefined,posts:j.posts.filter(p=>p.owner===i)})
  let components='',parts=''
  for(const mesh of extra.length?[model,extra]:[model]){
   const label=mesh===model?name:name+' - Supports'
   writeMesh(write,mesh,++id,label)
   components+='<component objectid="'+id+'"/>'
   parts+='<part id="'+id+'" subtype="normal_part">'+meta('name',label)+
    (mesh===extra?meta('wall_loops',walls)+meta('sparse_infill_density','0%'):'')+
    '<mesh_stat face_count="'+mesh.length/9+'" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>'
  }
  write('<object id="'+(++id)+'" name="'+name+'" type="model"><components>'+components+'</components></object>')
  build+='<item objectid="'+id+'" transform="1 0 0 0 1 0 0 0 1 '+dx+' '+dy+' 0" printable="1"/>'
  config+='<object id="'+id+'">'+meta('name',name)+parts+'</object>'
  instances+='<model_instance>'+meta('object_id',id)+meta('instance_id',0)+meta('identify_id',i+1)+'</model_instance>'
 }
 write('</resources><build>'+build+'</build></model>',true)
 entry('Metadata/model_settings.config')(config+'<plate>'+meta('plater_id',1)+meta('locked','false')+instances+'</plate></config>',true)
 zip.end()
 const output=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0))
 let offset=0
 for(const c of chunks){output.set(c,offset);offset+=c.length}
 return output.buffer
}
