import assert from 'node:assert/strict'
import {ConeGeometry} from 'three'
import {newJob,triangles,makePost,project,openProject} from './geometry.mjs'
import {initPlate,assembled} from './plate.mjs'
import {switchPlateProcess} from './processes.mjs'
import {copyModels,pasteModels} from './model-clipboard.mjs'
import {multipart3mf} from './export-3mf.mjs'
import {routeAuto} from './fdm-auto.mjs'
import {unzipSync,strFromU8} from 'three/addons/libs/fflate.module.js'
import fs from 'node:fs'
const raw=triangles(new ConeGeometry(6,12,32).rotateX(-Math.PI/2))
const j=initPlate(newJob('Point & base.stl',raw,5))
j.posts.push({...makePost(j,[0,0,5]),owner:0})
switchPlateProcess(j,'FDM')
Object.assign(j.settings.FDM,{layer:.08,nozzle:.2,tip:.3})
j.forest=routeAuto(j,assembled(j)).forest
const original=j.forest.tips[0].p.slice()
const clip=copyModels(j,[0])
assert.deepEqual(pasteModels(j,clip),[1])
assert.equal(j.forest.tips[0].p[0],original[0]+22)
assert.deepEqual(j.parts[0].config.forest.tips[0].p,original)
j.settings.FDM.tip=.25
assert.equal(j.parts[0].config.settings.FDM.tip,.3)
for(const walls of [1,2]){
 const bytes=multipart3mf(j,assembled(j),walls)
 const files=unzipSync(new Uint8Array(bytes))
 const config=strFromU8(files['Metadata/model_settings.config'])
 assert.equal(config.split('sparse_infill_density').length,3)
 assert.equal(config.split('key="wall_loops" value="'+walls+'"').length,3)
 assert.equal(config.split('subtype="normal_part"').length,5)
 assert(config.includes('Point &amp; base'))
 if(process.argv[2])fs.writeFileSync(process.argv[2]+walls+'.3mf',new Uint8Array(bytes))
}
pasteModels(j,copyModels(j,[0,1]))
const restored=initPlate(openProject(project(j)))
switchPlateProcess(restored,'Resin')
assert.equal(restored.posts.length,4)
assert.equal(new Set(restored.posts.map(p=>p.id)).size,4)
assert.deepEqual(restored.posts.map(p=>p.tip[0]).sort((a,b)=>a-b),[0,22,44,66])
console.log('Copy, paste, process layouts, independent supports, reload and multipart 3MF passed')
