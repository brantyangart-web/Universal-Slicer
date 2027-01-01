// Optional local regression with saved miniature layouts. Reads only and
// serializes in memory so the source projects remain available for testing.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {openProject,project,index,relation,dims,vec,audit} from './geometry.mjs'
import {initPlate,assembled,assignOwners} from './plate.mjs'
import {refineTapers} from './tapers.mjs'
import {workingJob} from './models.mjs'
import {updateSupports} from './planner.mjs'
import {reinforce} from './bracing.mjs'

const stats={layouts:0,supports:0,lengthened:0,shortBefore:0,shortAfter:0,flagsBefore:0,flagsAfter:0}
for(const dir of ['Examples','Resin tests']){
 for(const file of fs.readdirSync(dir,{recursive:true}).filter(x=>x.endsWith('.uslice'))){
  const j=initPlate(openProject(new Uint8Array(fs.readFileSync(dir+'/'+file)).buffer))
  const raw=assembled(j),g=index(raw)
  assignOwners(j,g)
  const before=audit(j,g),tips=j.posts.map(p=>p.tip.slice())
  const shortTips=()=>{
   const links=relation(j)
   return j.posts.filter(p=>!p.stick&&vec(p.high).distanceTo(vec(p.tip))-dims(j,p,links).trunk/2<.75).length
  }
  stats.shortBefore+=shortTips()
  const count=refineTapers(j,g,j.posts.filter(p=>p.manual||p.stick),j.posts.filter(p=>!p.manual&&!p.stick))
  reinforce(j,g)
  const after=audit(j,g)
  stats.layouts++;stats.supports+=j.posts.length;stats.lengthened+=count
  stats.shortAfter+=shortTips();stats.flagsBefore+=before.size;stats.flagsAfter+=after.size
  assert.deepEqual(j.posts.map(p=>p.tip),tips)
  assert.equal([...after.keys()].filter(x=>!before.has(x)).length,0,file)
  const copy=initPlate(openProject(project(j)))
  assert.deepEqual(copy.posts,j.posts)
  if(file.includes('witch_body')&&(file.includes('Sticks')||file.includes('Branches'))){
   const result=updateSupports(raw,workingJob(j))
   assert(result)
   if(file.includes('Sticks'))assert(result.posts.some(p=>p.stick))
   if(file.includes('Branches'))assert(result.posts.some(p=>p.parent))
  }
  console.log(file,count,'longer tapers')
 }
}
assert(stats.shortAfter<stats.shortBefore)
console.log(stats)
