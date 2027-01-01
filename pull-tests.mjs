import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {pullMap,pressureCut} from './pull-map.mjs'
import {reviewBalance,padArea} from './pull-review.mjs'
import {choosePullPose,introducesHighRisk} from './pull-setup.mjs'
import {index,newJob,makePost,triangles,audit,project,openProject} from './geometry.mjs'
import {initPlate} from './plate.mjs'
import {workingJob} from './models.mjs'
import {resinAngles} from './resin-pose.mjs'
const shape=triangles(new BoxGeometry(18,16,4).translate(0,0,8))
const plate=initPlate(newJob('Load coupon',shape,6)),j=workingJob(plate)
const params={steps:320,width:208,visual:true}
const run=(scenario,job=j)=>pullMap(shape,job,{...params,scenario})
const empty=run('reference')
assert.equal(empty.hot.length,0)
assert(empty.miss>0&&empty.peak>0)
const sites=[[-3,0],[3,0],[-3,4],[3,4],[-3,-4],[3,-4]]
j.posts=sites.map(([x,y],i)=>({...makePost(j,[x,y,6],null,false),owner:0,manual:i===0}))
const before=structuredClone(j)
const ref=run('reference')
assert(ref.ratio>1&&ref.combined>1&&ref.deficit>0)
assert(Math.abs(ref.volume-1152)<1)
assert(ref.ratio>run('gentle').ratio)
assert(ref.ratio<run('stiff').ratio)
assert(ref.peak<=run('parallel').peak+.001)
assert.equal(ref.miss,0)
assert(ref.projection.values.some(n=>n>0))
assert.equal(ref.stride,1)
assert.deepEqual(j,before)
const invalid=pullMap(shape,j,{...params,errors:new Map(j.posts.map(p=>[p.id,'collision']))})
assert.equal(invalid.hot.length,0)
assert.equal(invalid.miss,empty.miss)
assert.throws(()=>run('reference',{...j,mode:'FDM'}))
assert.throws(()=>run('unknown'))
for(const patch of [{purpose:1},{tip:.17},{smart:0}]){
 const q=structuredClone(j)
 Object.assign(q.settings.Resin,patch)
 assert.equal(reviewBalance(shape,q,params),null)
}
const manual=structuredClone(j)
for(const p of manual.posts)p.manual=true
assert.equal(reviewBalance(shape,manual,params),null)
assert.deepEqual(manual.posts[0],before.posts[0])
const result=reviewBalance(shape,structuredClone(j),params)
assert(result&&result.after<result.before&&result.newBad<=result.bad)
assert.deepEqual(result.posts[0].tip,before.posts[0].tip)
assert.equal(result.posts[0].contact,before.posts[0].contact)
assert(!result.ids.includes(before.posts[0].id))
const applied={...j,posts:result.posts,next:result.next}
assert.equal(audit(applied,index(shape)).size,0)
assert(padArea(applied)>padArea(j))
assert.equal(reviewBalance(shape,applied,params),null)
const loaded=openProject(project({...plate,posts:applied.posts,next:applied.next}))
assert.equal(loaded.posts.length,applied.posts.length)
assert.deepEqual(loaded.posts.map(p=>p.contact),applied.posts.map(p=>p.contact))
const q={combined:1.3,deficit:20,errors:0,warnings:0,urgent:0,unmapped:0,miss:0,near:1,posts:24,bridges:2,islands:0,area:1,force:3,ratio:1.7,bad:30,samples:200,cup:0}
const better={...q,ratio:.82,bad:0}
assert.equal(choosePullPose([q,better]),1)
assert(introducesHighRisk([{ratio:.62},{ratio:1.84}]))
assert(!introducesHighRisk(null))
assert(!introducesHighRisk([{ratio:1.2},{ratio:1.84}]))
assert(!introducesHighRisk([{ratio:.3},{ratio:1}]))
for(const patch of [{deficit:21},{combined:1.5},{errors:1},{islands:1},{area:1.7},{force:6},{urgent:1},{miss:5},{warnings:1}])assert.equal(choosePullPose([q,{...better,...patch}]),0)
const comparison=resinAngles(shape,structuredClone(j),6,55,()=>{},{steps:100,width:100,scenario:'gentle'})
assert(Number.isFinite(comparison.info.pull.force)&&comparison.attempts[0].info.pull)
if(comparison.choice)assert.equal(comparison.high.length,2)
assert.deepEqual(j,before)
const pixels=new Uint8Array(4*49).fill(250),roles=new Uint8Array(49).fill(1)
roles[23]=2;pixels[24*4]=255
pressureCut({w:7,h:7,pitch:.1},{roles,pixels},'reference')
assert.equal(pixels[23*4],250);assert.equal(pixels[24*4],255)
assert.notEqual(pixels[25*4],250)
console.log('Peel preview, exclusions, risk, consent, persistence and angle checks passed')
