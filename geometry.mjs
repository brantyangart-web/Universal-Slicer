import {validateTypes as validateFdmTypes,validateContact,types as fdmTypes} from './fdm-types.mjs'
import {checkGap} from './fdm-gap.mjs'
import {connector,connectorIssue,bridgeBody} from './fdm-connectors.mjs'
import {validateForest,forestMesh,loft} from './fdm-mesh.mjs'
import {buildVolume} from './printers.mjs'
import {linkPoint,validateLinks,withConnectors} from './anchors.mjs'
import {configFor,defaultSupportLift} from './models.mjs'
import {hull,raftProfile,raftMesh,easyReleaseRaft,legacyRaft} from './raft.mjs'
export {raftMesh}
import {supportObstruction} from './interior.mjs'
import {pieces,surface,strut} from './solids.mjs'
import * as T from 'three'
import {MeshBVH, acceleratedRaycast} from 'three-mesh-bvh'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'

export const vec=a=>new T.Vector3(...a),arr=v=>v.toArray()
export const profiles=()=>({
  Resin:{purpose:0,clearance:.35,smart:1,peelAssist:0,tones:1,...easyReleaseRaft,layer:.05,tip:.20,stem:.80,minStem:.4,minBridge:.25,joinDistance:6,bite:.12,gap:0,nozzle:.4,spacing:3.6,angle:40,low:.3,band:20,scale:1},
  FDM:{layer:.16,tip:.4,stem:1.2,minStem:.4,joinDistance:8,bite:0,gap:1,nozzle:.4,spacing:2.4,angle:40,low:0,band:0,scale:1}
})
export function join(arrays){
  const out=new Float32Array(arrays.reduce((n,a)=>n+a.length,0))
  let offset=0
  for(const a of arrays){out.set(a,offset);offset+=a.length}
  return out
}
export function triangles(g){
  let raw=g.index?g.toNonIndexed():g
  return new Float32Array(raw.getAttribute('position').array)
}
export function clean(data){
  // Keep the source coordinate frame, disconnected components and open edges.
  let n=0
  for(let i=0;i+8<data.length;i+=9){
    const x=data[i+3]-data[i],y=data[i+4]-data[i+1],z=data[i+5]-data[i+2]
    const a=data[i+6]-data[i],b=data[i+7]-data[i+1],c=data[i+8]-data[i+2]
    const area=(y*c-z*b)**2+(z*a-x*c)**2+(x*b-y*a)**2
    if(!Number.isFinite(area)||area===0)continue
    if(i!==n)data.copyWithin(n,i,i+9)
    n+=9
  }
  if(!n)throw Error('No usable triangles found in this file.')
  return n===data.length?data:data.slice(0,n)
}
export function readMesh(buffer,name){
  if(/\.obj$/i.test(name)){
    const pieces=[]
    new OBJLoader().parse(new TextDecoder().decode(buffer)).traverse(o=>{if(o.isMesh)pieces.push(triangles(o.geometry))})
    return clean(join(pieces))
  }
  if(!/\.stl$/i.test(name))throw Error('Choose a binary or ASCII STL, OBJ, or .uslice project.')
  if(buffer.byteLength>=84){
    const view=new DataView(buffer),n=view.getUint32(80,true)
    if(n&&84+n*50<=buffer.byteLength){
      const a=new Float32Array(9*n)
      for(let i=0;i<n;i++)for(let j=0;j<9;j++)a[9*i+j]=view.getFloat32(96+i*50+j*4,true)
      return clean(a)
    }
  }
  if(!/solid/i.test(new TextDecoder().decode(buffer.slice(0,100))))throw Error('STL data is truncated.')
  return clean(triangles(new STLLoader().parse(buffer)))
}
export function stl(data){return stlChunks([data])}
// Write the combined plate directly into one binary STL. Concatenating the
// float buffers first would duplicate every model just to append its supports.
export function stlChunks(arrays){
  const n=arrays.reduce((n,a)=>n+a.length,0)/9,buffer=new ArrayBuffer(84+n*50),v=new DataView(buffer)
  v.setUint32(80,n,true)
  const a=new T.Vector3(),b=a.clone(),c=a.clone()
  let p=84
  for(const data of arrays)for(let k=0;k<data.length;k+=9,p+=50){
    a.fromArray(data,k);b.fromArray(data,k+3);c.fromArray(data,k+6)
    b.sub(a).cross(c.sub(a)).normalize()
    v.setFloat32(p,b.x,true);v.setFloat32(p+4,b.y,true);v.setFloat32(p+8,b.z,true)
    for(let j=0;j<9;j++)v.setFloat32(p+12+j*4,data[k+j],true)
  }
  return buffer
}
export function meshGeometry(a){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(a,3))
  g.computeBoundingBox()
  return g
}
export function world(raw,pose){
  const g=meshGeometry(raw.slice())
  g.applyMatrix4(new T.Matrix4().fromArray(pose))
  return g.attributes.position.array
}
export function newJob(name,raw,lift=defaultSupportLift){
  const b=meshGeometry(raw).boundingBox
  return {name,raw,pose:new T.Matrix4().makeTranslation(0,0,lift-b.min.z).toArray(),
    mode:'Resin',settings:profiles(),supportLift:defaultSupportLift,posts:[],raft:null,autoRaft:true,next:1,trees:true,plateOnly:false,bracing:true,flat:true,flatVersion:1}
}
export function project(job){
  const {raw,...layout}=job
  const extras=[]
  if(job.parts?.some(p=>p.alternateRaw))layout.parts=job.parts.map(({alternateRaw,...part})=>{
    if(alternateRaw){extras.push(alternateRaw);part.alternateLength=alternateRaw.length}
    return part
  })
  const version=extras.length?3:job.parts?.some(p=>p.other||p.config?.forest)||job.forest?2:1
  const json=new TextEncoder().encode(JSON.stringify({version,layout}))
  const start=(12+json.length+3)&~3
  const b=new Uint8Array(start+raw.byteLength+extras.reduce((n,a)=>n+a.byteLength,0))
  b.set(new TextEncoder().encode('USLICE01'))
  new DataView(b.buffer).setUint32(8,json.length,true)
  b.set(json,12)
  let cursor=start
  for(const a of [raw,...extras]){
    b.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),cursor)
    cursor+=a.byteLength
  }
  return b.buffer
}
export function openProject(b){
  const d=new TextDecoder()
  if(d.decode(b.slice(0,8))!=='USLICE01')throw Error('Not a Universal Slicer project.')
  const n=new DataView(b).getUint32(8,true)
  const {version,layout:j}=JSON.parse(d.decode(b.slice(12,12+n)))
  const numbers=(a,l)=>Array.isArray(a)&&a.length===l&&a.every(Number.isFinite)
  const start=(12+n+3)&~3
  if(![1,2,3].includes(version)||!numbers(j.pose,16)||typeof j.name!=='string'||!Array.isArray(j.posts)
    ||!['Resin','FDM'].includes(j.mode)||start>=b.byteLength||(b.byteLength-start)%36)throw Error('Invalid project or newer format.')
  if(j.islandFilter){
    const {microns,pixels}=j.islandFilter
    if(!Number.isFinite(microns)||microns<1||microns>500||!Number.isFinite(pixels)||pixels<0||pixels>100)throw Error('Invalid island threshold.')
  }
  const defaults=profiles(),oldBridges=new WeakSet()
  function validateProfile(c){
    if(!Object.hasOwn(c.settings.Resin,'minBridge'))oldBridges.add(c.settings.Resin)
    validateForest(c.forest)
    if(c.forest&&c.mode!=='FDM')throw Error('Invalid process profile.')
    if(c.treeOptions){
      if(c.treeOptions.stability!==undefined&&!['','anchors','braces','balanced','strong','selective','hybridWall','sturdy','automatic'].includes(c.treeOptions.stability))throw Error('Invalid stability preset.')
      if(c.treeOptions.earlyStarts!==undefined&&typeof c.treeOptions.earlyStarts!=='boolean')throw Error('Invalid early support setting.')
      if(c.treeOptions.reinforce!==undefined&&typeof c.treeOptions.reinforce!=='boolean')throw Error('Invalid trunk reinforcement setting.')
      if(c.treeOptions.noWalls!==undefined&&typeof c.treeOptions.noWalls!=='boolean')throw Error('Invalid support walls setting.')
      const {limit,side,tilt}=c.treeOptions
      if(!Number.isInteger(limit)||limit<1||limit>16||!Number.isFinite(side)||side<0||side>5||!Number.isFinite(tilt)||tilt<10||tilt>60)throw Error('Invalid FDM tree settings.')
    }
    if(c.mode!==undefined&&!['Resin','FDM'].includes(c.mode))throw Error('Invalid print mode.')
    if(!j.flatVersion)c.flat=true
    for(const [k,v] of Object.entries(legacyRaft))c.settings.Resin[k]??=v
    if(c.settings.Resin.shelfPercent<1||c.settings.Resin.shelfPercent>100)throw Error('Invalid raft shelf.')
    for(const mode of ['Resin','FDM']){
      const s=c.settings[mode]
      // Older version-one projects may predate individual profile controls.
      if(mode==='FDM'&&!('gap' in s))s.gap=0
      for(const [k,value] of Object.entries(defaults[mode]))if(!(k in s))s[k]=value
      s.minStem??=.4;s.joinDistance??=6
      if(mode==='Resin'&&(s.minBridge<connectorMinimum||s.minBridge>15))throw Error('Invalid bridge minimum.')
      if(s.minStem<.1||s.minStem>15)throw Error('Invalid minimum trunk.')
      for(const k of Object.keys(defaults[mode]))if(!Number.isFinite(s[k]))throw Error('Invalid print profile.')
      if(mode==='Resin'&&(![0,1,2].includes(s.purpose)||![0,1].includes(s.peelAssist)||s.clearance<0||s.clearance>2))throw Error('Invalid resin contact settings.')
      if(mode==='FDM'){checkGap(s.gap);validateFdmTypes(s)}
      if(s.layer>1)s.layer=defaults[mode].layer
      if(s.layer<.01||s.spacing<.1||s.nozzle<=0||s.joinDistance<.1)throw Error('Invalid print scale.')
    }
    if(c.raft?.outline&&(!Array.isArray(c.raft.outline)||!c.raft.outline.length||!c.raft.outline.every(a=>numbers(a,2))))throw Error('Invalid raft.')
    if(c!==j&&c.raft&&!c.raft.outline)throw Error('Missing model raft outline.')
    // Retain manually fitted outlines in projects saved before auto fitting.
    c.autoRaft??=!c.raft
    c.plateOnly??=false
    if(typeof c.plateOnly!=='boolean')throw Error('Invalid plate support setting.')
    c.bracing??=false
    if(typeof c.bracing!=='boolean')throw Error('Invalid bracing setting.')
    if(typeof c.autoRaft!=='boolean')throw Error('Invalid automatic raft setting.')
    c.supportLift??=defaultSupportLift
    if(!Number.isFinite(c.supportLift)||c.supportLift<.1||c.supportLift>500)throw Error('Invalid support lift.')
  }
  validateProfile(j)
  if(j.resinTypes!==undefined)validateTypes(j.resinTypes)
  buildVolume(j)
  for(const bed of Object.values(j.beds||{}))buildVolume(bed)
  for(const p of j.parts||[]){
    if(p.config)validateProfile(p.config)
    for(const mode of ['Resin','FDM']){
      const trace=p.traceSettings?.[mode]
      if(trace)for(const [key,lo,hi] of [['area',.2,50000],['spacing',.35,30],['rimSpacing',.35,30]]){
        const n=trace[key]
        if(n!==undefined&&(!Number.isFinite(n)||n<lo||n>hi))throw Error('Invalid overhang setting.')
      }
      const settings=p.brushSettings?.[mode]
      if(!settings)continue
      for(const [key,lo,hi] of [['diameter',.5,30],['spacing',.35,30],['rimSpacing',.35,30],['angle',0,75]]){
        const n=settings[key]
        if(n!==undefined&&(!Number.isFinite(n)||n<lo||n>hi))throw Error('Invalid brush setting.')
      }
    }
  }
  j.flatVersion=1
  const ids=new Set()
  const groups=[j.posts]
  for(const [i,part] of (j.parts||[]).entries())if(part.other){
    const v=part.other,c=part.config||j
    if(!v.config||v.config.mode===c.mode||!['Resin','FDM'].includes(v.config.mode)||!numbers(v.pose,16)||
      !Array.isArray(v.posts)||v.posts.some(p=>p.owner!==i))throw Error('Invalid process profile.')
    validateProfile({...v.config,settings:c.settings})
    groups.push(v.posts)
  }
  for(const posts of groups)for(const p of posts){
    if(p.fdmPreset){
      if(!p.bridge||!p.fdmPads||!fdmTypes.includes(p.fdmPreset.name))throw Error('Invalid FDM connector preset.')
      validateContact(p.fdmPreset)
    }
    if(!Number.isSafeInteger(p.id)||ids.has(p.id)||!numbers(p.tip,3)||!numbers(p.root,3)||!numbers(p.high,3)||!numbers(p.low,3)||!Number.isFinite(p.size))throw Error('Invalid support record.')
    if(p.bend!==undefined&&(!numbers(p.bend,3)||p.parent||p.bridge))throw Error('Invalid plate bend.')
    if(p.stick&&(!p.bridge||p.parent))throw Error('Invalid stick endpoints.')
    if(p.ties&&(!Array.isArray(p.ties)||p.ties.length>32||p.ties.some(t=>!numbers(t,4)||!Number.isSafeInteger(t[0])||
      t[1]<0||t[1]>1||t[2]<0||t[2]>1||t[3]<=0||t[3]>2)))throw Error('Invalid trunk brace.')
    if(p.bridgeTip!==undefined&&(!p.bridge||!Number.isFinite(p.bridgeTip)||p.bridgeTip<.04||p.bridgeTip>5))throw Error('Invalid bridge tip.')
    if(p.contactDepth!==undefined&&(!Number.isFinite(p.contactDepth)||p.contactDepth<0||p.contactDepth>1))throw Error('Invalid contact depth.')
    if(p.taperBase!==undefined&&(!Number.isFinite(p.taperBase)||p.taperBase<=0||p.taperBase>20))throw Error('Invalid taper diameter.')
    if(p.fixedShaft!==undefined&&typeof p.fixedShaft!=='boolean')throw Error('Invalid shaft sizing.')
    if(p.wideBase!==undefined&&(!Number.isFinite(p.wideBase)||p.wideBase<=0||p.wideBase>20))throw Error('Invalid trunk base.')
    // Pin old bridge widths in both stored layouts. New bridges can use
    // the independent floor without silently altering an existing print.
    const resin=configFor(j,p.owner).settings.Resin
    const process=posts===j.posts?configFor(j,p.owner).mode:j.parts[p.owner].other.config.mode
    if(process!=='FDM'&&p.bridge&&!p.stick&&oldBridges.has(resin)){
      const prior=p.ResinDiameter||Math.min(resin.stem*p.size,Math.max(.15*p.size*1.5,(p.tip[2]-p.root[2])*.22*p.size))
      p.ResinDiameter=Math.max(resin.minStem,prior)
    }
    ids.add(p.id)
  }
  for(const posts of groups)validateLinks({posts})
  j.next=Math.max(0,...ids)+1
  // A v3 file stores independent process geometry as binary blocks
  // after the current plate. Work backwards to preserve legacy framing.
  let end=b.byteLength
  for(const p of [...(j.parts||[])].reverse()){
    if('alternateRaw' in p)throw Error('Invalid alternate mesh.')
    const n=p.alternateLength
    if(n===undefined)continue
    if(version!==3||!Number.isSafeInteger(n)||n<=0||n%9||n>=(end-start)/4)throw Error('Invalid alternate mesh length.')
    end-=4*n
    p.alternateRaw=new Float32Array(b,end,n)
    if(!p.alternateRaw.every(Number.isFinite))throw Error('Invalid alternate coordinates.')
    delete p.alternateLength
  }
  j.raw=clean(new Float32Array(b,start,(end-start)/4))
  if(j.raft&&!j.raft.outline)j.raft=raftFit(j)
  return j
}
export function index(a){
  const g=meshGeometry(a)
  g.boundsTree=new MeshBVH(g,{indirect:true,maxLeafTris:12})
  g.computeVertexNormals()
  return g
}
export function ray(g,p,d,dist=Infinity){
  return g.boundsTree.raycastFirst(new T.Ray(vec(p),vec(d).normalize()),T.DoubleSide,0,dist)
}
export function below(g,p){
  const h=ray(g,[p[0],p[1],p[2]-.015],[0,0,-1],p[2])
  return h&&h.point.z>.01?arr(h.point):null
}
export function closest(g,p,max=Infinity){
  const hit=g.boundsTree.closestPointToPoint(vec(p),{},0,max)
  return hit&&hit.distance<=max?hit:null
}
export function surfaceMesh(g,m){
  const o=new T.Mesh(g,m)
  o.raycast=acceleratedRaycast
  return o
}

export function makePost(j,tip,base=null,manual=true,allowShort=false){
  const s=j.settings[j.mode],root=base||[tip[0],tip[1],0]
  const span=tip[2]-root[2]-Math.max(0,s.gap)*s.layer
  if(span<(allowShort?.001:.08))return null
  const reach=Math.min(1.4,span*.28)
  return {id:j.next++,tip:[...tip],root:[...root],high:[tip[0],tip[1],tip[2]-reach-Math.max(0,s.gap)*s.layer],
    low:[root[0],root[1],root[2]+(base?reach:Math.min(.68,span*.25))],
    size:manual?s.scale:1,manual,bridge:!!base,parent:0,...(base&&j.mode==='FDM'?{fdmPads:true}:{})}
}
export function relation(j){
  const byId=new Map(j.posts.map(p=>[p.id,p])),load=new Map()
  for(const p of j.posts)if(p.parent)load.set(p.parent,(load.get(p.parent)||0)+1)
  return {byId,load}
}
// Branches and braces land on the upright portion below the optional bend.
export const trunkTop=p=>p.bend||p.high
export function startPoint(p,links){
  const trunk=links.byId.get(p.parent)
  return trunk?arr(vec(trunk.low).lerp(vec(trunkTop(trunk)),p.fraction)):p.root
}
// Straight two-contact sticks have no load-bearing trunk. Keep their center
// independent of stem sizing, manual scale, branch load and post height.
export function stickSize(mode,s,diameter,contact=.15){
  const min=mode==='FDM'?Math.max(.2,s.nozzle):connectorMinimum,stem=Math.max(min,diameter||.3)
  const tip=mode==='FDM'?s.nozzle:Math.min(stem,contact)
  return {min,tip,stem,trunk:stem,foot:0}
}
import {shaftMinimum,validateTypes,connectorMinimum} from './strength.mjs'
export function dims(j,p,links){
  const config=configFor(j,p.owner),mode=config.mode||j.mode
  const s=config.settings[mode]
  if(p.stick){
    const size=stickSize(mode,s,p[mode+'Diameter'],p.bridgeTip)
    if(mode==='FDM'&&p.fdmPreset){
     size.tip=p.fdmPreset.tip
     size.trunk=size.stem=Math.max(size.stem,size.tip)
    }
    return size
  }
  const f=mode==='FDM',n=links.load.get(p.id)||0
  const tip=f?(p.fdmPreset?.tip??Math.max(Math.min(s.tip,s.nozzle),s.tip*p.size)):p.bridge?(p.bridgeTip??.15*p.size):(p.contact||s.tip)*p.size
  let stem=Math.max(tip,p[mode+'Diameter']||s.stem*p.size)
  if(p.bridge&&!p[mode+'Diameter'])stem=Math.max(tip,Math.min(stem,Math.max(tip*1.5,(p.tip[2]-p.root[2])*(f?.22:.15)*p.size)))
  if(!f&&p.parent&&p.fineBranch&&!p.ResinDiameter){
    const run=vec(p.high).distanceTo(vec(startPoint(p,links)))
    stem=Math.max(tip,Math.min(stem,Math.max(.8,.67*stem,run/10)))
  }
  const explicit=!f&&p.bridge&&p.manual&&p.fixedShaft&&p.ResinDiameter
  stem=Math.max(explicit?connectorMinimum:shaftMinimum(s,p.bridge,mode),stem)
  if(f)stem=Math.max(stem,2.25*s.nozzle,(p.tip[2]-startPoint(p,links)[2])/20)
  const trunk=n&&(f||!p.fixedShaft)?Math.max(f?6*s.nozzle:0,stem*Math.sqrt(1+(f?.58:.32)*n)):stem
  const foot=Math.max(trunk*1.8,f?trunk+4.5*s.nozzle:2*p.size)
  const baseTrunk=!f&&config.bracing&&!p.parent&&!p.bridge&&p.wideBase?
    Math.max(trunk,Math.min(foot*.82,p.wideBase)):trunk
  return {tip,stem,trunk,baseTrunk,foot}
}
export function postShapes(j,p,links){
  const local=configFor(j,p.owner)
  const mode=local.mode||j.mode
  if(mode==='FDM'&&p.bridge&&p.fdmPads)return connector(p,dims(j,p,links),local)
  return pieces(p,startPoint(p,links),dims(j,p,links),local.settings[mode],local.raft&&raftProfile({mode,settings:local.settings}),mode==='FDM')
}
export function braceShapes(j,p,links,errors){
  if(!p.ties||p.parent||p.bridge)return []
  const config=configFor(j,p.owner)
  if(!config.bracing||config.mode!=='Resin')return []
  const shapes=[]
  for(const [id,t,u,d] of p.ties){
    const q=links.byId.get(id)
    if(!q||q.parent||q.bridge||q.owner!==p.owner||errors?.has(id))continue
    const a=vec(p.low).lerp(vec(trunkTop(p)),t),b=vec(q.low).lerp(vec(trunkTop(q)),u)
    const tie=strut('Brace',a,b,d/2,d/2)
    if(tie)shapes.push(tie)
  }
  return shapes
}
export function connectorMesh(shapes){
  const shape=shapes[0]
  if(!shape.padRows)return loft(shape.rows)
  const mesh=join([...bridgeBody(shapes).map(g=>g.attributes.position.array),...shape.padRows.filter(Boolean).map(rows=>loft(rows))])
  mesh.rows=shape.rows
  return mesh
}
export function postMesh(j,p,links,errors){
  const shapes=postShapes(j,p,links)
  if(shapes[0]?.rows)return connectorMesh(shapes)
  return surface(shapes.concat(braceShapes(j,p,links,errors)))
}
export function raftFit(j,id=j.active,{feetOnly=false,links=relation(j)}={}){
  const pts=[]
  for(const p of j.posts){
    if(p.parent||p.bridge||j.parts&&(p.owner??j.active)!==id)continue
    const r=dims(j,p,links).foot/2
    for(const dx of [-r,r])for(const dy of [-r,r])pts.push([p.root[0]+dx,p.root[1]+dy])
  }
  if(!pts.length&&!feetOnly&&j.raw){
    // Reduce chunks first to avoid sorting every model vertex at once.
    const parts=j.parts?[j.parts[id]]:[{pose:j.pose,offset:0,length:j.raw.length}]
    for(const part of parts){
      const a=world(j.raw.subarray(part.offset,part.offset+part.length),part.pose)
      for(let i=0;i<a.length;i+=30000){
        const chunk=[]
        for(let k=i;k<Math.min(a.length,i+30000);k+=3)chunk.push([a[k],a[k+1]])
        for(const p of hull(chunk))pts.push(p)
      }
    }
  }
  return pts.length?{outline:hull(pts)}:null
}
// A fitted raft is derived only from this model's plate roots. Check the
// clearance envelope only on low models, before raising any of their feet.
export function syncAutoRaft(j,g,links=relation(j)){
  if(!j.autoRaft)return false
  let next=raftFit(j,j.active,{feetOnly:true,links})
  if(next){
    const {height,lip}=raftProfile(j)
    if(g.boundingBox.min.z<=height+lip){
      const bounds=new T.Box3().setFromArray(raftMesh({...j,raft:next}))
      if(g.boundsTree.intersectsBox(bounds,new T.Matrix4()))next=null
    }
  }
  const old=j.raft?.outline,pts=next?.outline
  if(old===pts||old&&pts&&old.length===pts.length&&old.every(([x,y],i)=>x===pts[i][0]&&y===pts[i][1]))return false
  j.raft=next
  return true
}
export function rafts(j){
  const meshes=[]
  for(let i=0;i<(j.parts?.length||1);i++){
    const c=configFor(j,i)
    if(c.forest)meshes.push(forestMesh(c.forest))
    if(c.raft)meshes.push(raftMesh({raft:c.raft,settings:c.settings,raftShapes:c.raftShapes,mode:c.mode||j.mode}))
  }
  return meshes
}
export function supports(j){
  const links=relation(j),all=j.posts.map(p=>postMesh(j,p,links))
  all.push(...rafts(j))
  return join(all)
}
export function audit(j,g,posts=j.posts,links=relation(j)){
  const result=new Map()
  for(const p of posts){
    const start=startPoint(p,links)
    function attached(key){
      const ref=p[key+'Link']
      return ref?linkPoint(j,links,ref,p.owner)?.distanceToSquared(vec(p[key]))<1e-8:closest(g,p[key],.055)
    }
    if(!attached('tip')||p.bridge&&!attached('root')){
      result.set(p.id,'Contact off surface');continue
    }
    const lo=p.parent?start:p.low
    const config=configFor(j,p.owner),s=config.settings[config.mode||j.mode]
    if(p.bridge&&p.fdmPads&&(config.mode||j.mode)==='FDM'){
      const issue=connectorIssue(g,p,postShapes(j,p,links),config)
      if(issue)result.set(p.id,issue)
      continue
    }
    if(p.stick){
      const shapes=postShapes(j,p,links),top=shapes[1]
      if(!top||top.kind!=='Stick'||top.length<.025){
        result.set(p.id,'Pick two distinct points');continue
      }
      if((config.mode||j.mode)==='FDM'&&!p.tipLink&&(top.axis.z<=0||top.a.z+top.r0*Math.hypot(top.axis.x,top.axis.y)>p.tip[2]-Math.max(0,s.gap)*s.layer+.0001)){
        result.set(p.id,'Too little height for the FDM gap');continue
      }
      const issue=supportObstruction(j,g,p,links,shapes)
      if(issue)result.set(p.id,issue)
      continue
    }
    if((!(p.tipLink&&p.rootLink)&&trunkTop(p)[2]<=lo[2])||(p.bend&&p.bend[2]>=p.high[2])||(!p.tipLink&&p.tip[2]-Math.max(0,s.gap)*s.layer<=p.high[2])){
      result.set(p.id,'Too little height');continue
    }
    const problem=supportObstruction(j,g,p,links,postShapes(j,p,links).concat(braceShapes(j,p,links)))
    if(problem)result.set(p.id,problem)
  }
  return result
}

// Exclude flagged geometry from the scan. The separate contact check can
// still recognize an explicitly accepted tip without counting its shaft.
export function checkedSupports(j,errors){
 if(!errors.size)return supports(j)
 const links=relation(j)
 const invalid=withConnectors(j.posts,errors.keys())
 const valid=j.posts.filter(p=>!invalid.has(p.id)&&!invalid.has(p.parent))
 const arrays=valid.map(p=>postMesh(j,p,links,errors))
 arrays.push(...rafts(j))
 return join(arrays)
}
