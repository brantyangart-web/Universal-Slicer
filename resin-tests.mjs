import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,makePost,index,triangles,world,join,supports,audit,relation,dims,openProject,project,syncAutoRaft} from './geometry.mjs'
import {generate} from './planner.mjs'
import {initPlate,activate,addModels,moveModel,assembled} from './plate.mjs'
import {workingJob,ownPosts} from './models.mjs'
import {validateLinks} from './anchors.mjs'
import {loads} from './resin-load.mjs'
import {resinAngles} from './resin-pose.mjs'
import {translate} from './i18n.mjs'
const box=(x,y,z,h)=>triangles(new BoxGeometry(x,y,z).translate(0,0,h+z/2))
const bent=initPlate(newJob('short shoulder',box(2,2,1,7),7))
const rod=makePost(bent,[0,0,7],null,false)
rod.owner=0;rod.bend=[.01,0,rod.high[2]-.0082]
bent.posts=[rod]
const lifted=bent.pose.slice();lifted[14]+=5
moveModel(bent,lifted)
assert(Math.abs(bent.posts[0].high[2]-rod.high[2]-5)<1e-9)
assert(Math.abs(bent.posts[0].bend[2]-rod.bend[2]-5)<1e-9)
const shell=join([box(20,16,13,9),box(8,8,1,4)])
const s=initPlate(newJob('load',shell,4)),g=index(shell)
const heavy=loads(index(box(20,16,20,4)),[])
const thin=loads(index(box(20,16,.5,4)),[])
assert(Math.abs(heavy.volume-6400)<.001)
assert(Math.abs(thin.volume-160)<.001)
assert(heavy.volume>35*thin.volume)
const manual=makePost(s,[0,0,4])
manual.owner=0;manual.ResinDiameter=.72
s.posts=[manual]
const before=structuredClone(s)
const gen=generate(shell,workingJob(s))
assert.deepEqual(s,before)
assert.deepEqual(gen.posts[0],manual)
assert(gen.posts.some(p=>p.grade==='Heavy'))
assert(gen.posts.some(p=>p.parent||p.rootLink))
s.posts=gen.posts;s.next=gen.next
syncAutoRaft(s,g)
const links=relation(s)
for(const p of s.posts){
 if(!p.stick)assert(dims(s,p,links).stem>=(p.bridge?s.settings.Resin.minBridge:s.settings.Resin.minStem))
 if(p.parent)assert(links.byId.has(p.parent))
}
validateLinks(s)
assert.equal(audit(s,g).size,0)
const copy=initPlate(openProject(project(s)))
assert.deepEqual(supports(copy),supports(s))
assert.equal(copy.settings.Resin.smart,1)
const floor=generate(shell,{...workingJob(s),plateOnly:true})
assert(floor.posts.every(p=>p.manual||!p.parent&&!p.bridge&&!p.rootLink))
const j=structuredClone(s)
j.settings.Resin.smart=0
const normal=generate(shell,workingJob(j))
assert(!normal.posts.some(p=>p.grade))
const fixed=structuredClone(s.posts)
addModels(s,[{name:'second',raw:shell}])
s.settings.Resin.tones=0
s.settings.Resin.stem=.86
s.settings.Resin.layer=.03
const job=workingJob(s),plan=generate(world(shell,job.pose),job)
s.posts.push(...ownPosts(s,plan.posts))
s.next=plan.next
assert.deepEqual(s.posts.filter(p=>!p.owner),fixed)
const next=s.pose.slice();next[12]+=.253;next[14]+=1.1
moveModel(s,next)
validateLinks(s)
assert.deepEqual(s.posts.filter(p=>!p.owner),fixed)
activate(s,0)
assert.equal(s.settings.Resin.tones,1)
assert.equal(s.settings.Resin.layer,.05)
assert.equal(s.settings.Resin.stem,.8)
const saved=structuredClone(s)
const best=resinAngles(shell,workingJob(s),4,55)
assert(best.info.left<=best.attempts[0].info.left)
assert(best.attempts.every(c=>c.up[2]>=Math.cos(55*Math.PI/180)-1e-8))
assert.deepEqual(s,saved)
assert(audit({...s,posts:best.posts},index(world(shell,best.pose))).size===0)
assert.equal(translate('Smart resin supports'),'智能树脂支撑')
assert.equal(translate('Compare resin angles'),'比较树脂打印角度')
assert.deepEqual(assembled(s),assembled(initPlate(openProject(project(s)))))
console.log('Resin grades, original widths, plate only, manual anchors, angle comparison, model isolation, saved layouts and translation passed')
