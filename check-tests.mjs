import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {newJob,index,triangles,makePost,join,relation,audit,project,openProject,postShapes} from './geometry.mjs'
import {initPlate} from './plate.mjs'
import {layerMetrics,contactMetrics,risks} from './print-check.mjs'
import {refit,baseMode,tightPosts} from './contact-fit.mjs'
import {grid,engine} from './slice.mjs'
import {agentSession,compare} from './agent-pass.mjs'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {grow} from './fdm-plan.mjs'

const box=(x,y,z,h,c=0)=>triangles(new BoxGeometry(x,y,z).translate(c,0,h+z/2))
const raw=join([box(12,8,2,10),box(2,4,7,3,1.74)]),g=index(raw)
const j=initPlate(newJob('air channel',raw,3)),p=makePost(j,[0,0,10])
j.posts=[p];p.owner=0
const s=j.settings.Resin
assert.equal(audit(j,g).size,0)
assert.equal(tightPosts(j,g).length,1)
s.clearance=.08
assert.equal(tightPosts(j,g).length,0)
s.clearance=.35
const fixed=p.tip.slice()
assert.equal(refit(j,g).moved,1)
assert.deepEqual(p.tip,fixed)
assert.equal(tightPosts(j,g).length,0)
assert.equal(p.contact,.2)
assert.equal(postShapes(j,p,relation(j)).find(x=>x.kind==='Upper taper').r0,.4)
assert.deepEqual(openProject(project(j)).posts,j.posts)
const tall=box(32,30,16,4),G=index(tall)
const model=initPlate(newJob('heavy',tall))
for(const x of [-10,0,10])for(const y of [-10,0,10])model.posts.push({...makePost(model,[x,y,4]),owner:0})
const layout=grid([tall],.05,.1),{measure,stats}=layerMetrics(layout)
engine([tall],layout).scan(undefined,null,null,measure)
assert.equal(stats.bed,0)
assert(Math.abs(stats.peak-960)<.01)
assert.equal(stats.first,80)
assert(baseMode(s,stats))
const e=new Map()
const check=(job,g,m=stats)=>risks(job,m,contactMetrics(job,g,e,undefined,m),e,0).map(q=>q.key)
assert(check(model,G).includes('bed'))
assert(check(model,G).includes('release'))
assert(!check(model,G,{...stats,bed:900}).includes('bed'))
assert(refit(model,G).base)
assert(model.posts.every(p=>p.contact===.4))
model.settings.Resin.purpose=1
assert(!refit(model,G).base)
assert(model.posts.every(p=>p.contact===.2))
const f=initPlate(newJob('test FDM',box(8,6,4,5),5))
f.mode='FDM'
for(const layer of [.08,.10]){
 const t=f.settings.FDM;t.layer=layer;t.gap=2
 f.posts=[{...makePost(f,[0,0,5]),owner:0}]
 assert(check(f,null).includes('gap'))
 t.gap=-3
 assert(check(f,null).includes('padding'))
 assert(!check(f,null).includes('fusion'))
 t.gap=0
 f.posts=[];f.forest=null
 f.forest=grow(f.raw,f,{action:'add',point:[0,0,5]})
 const session=agentSession(project(f))
 assert.equal(session.inspect({section:'supports'}).rows[0].id,-1)
 assert.equal(session.propose({edits:[{op:'remove',id:-1}]}).after.islands,1)
 assert.equal(session.inspect().score.islands,0)
}
const input=readFileSync('Examples/Scout.uslice'),session=agentSession(new Uint8Array(input).buffer)
const first=session.inspect()
const result=session.propose({edits:[{op:'add',island:1}]})
assert(result.after.islands<first.score.islands)
assert.equal(result.comparison.verdict,'better')
const next=session.propose({candidate:result.candidate,edits:[{op:'remove',id:result.added[0]}]})
assert.equal(next.comparison.verdict,'worse')
assert.equal(next.vsOriginal.verdict,'unchanged')
assert.equal(compare(first.score,{...first.score,islands:0,fusion:1000}).verdict,'mixed')
assert.throws(()=>session.propose({edits:[{op:'move',id:1,delta:[.1,0,0]},{op:'remove',id:999999}]}))
assert.throws(()=>session.propose({edits:[{op:'resize',id:1,contact:4}]}))
assert.deepEqual(session.inspect(),first)
const a=session.propose({edits:[{op:'refit',style:'character'},{op:'resize',id:1,contact:.16}]})
const reopened=agentSession(session.bytes(a.candidate).data)
assert.deepEqual(reopened.inspect().score,a.after)
assert.equal(reopened.inspect({section:'supports',id:1}).rows[0].contact,.16)
function run(args,lines){
 const input=lines.map(v=>JSON.stringify(v)).join('\n')+'\n'
 const r=spawnSync(process.execPath,['agent-server.mjs','--project','Examples/Scout.uslice',...args],{input,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 return r.stdout.trim().split('\n').map(s=>JSON.parse(s))
}
const frames=run(['--mcp'],[
 {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}},
 {jsonrpc:'2.0',method:'notifications/initialized'},
 {jsonrpc:'2.0',id:2,method:'tools/list'},
 {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'inspect_supports',arguments:{}}},
 {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'propose_supports',arguments:{edits:[{op:'add',island:1}]}}}
])
assert.equal(frames.length,4)
assert.equal(frames[1].result.tools.length,3)
const contact=session.inspect({section:'islands',limit:1}).rows[0].tip
assert(session.probe({from:contact}).distance<.001)
const hit=session.probe({from:contact.map((x,i)=>i===2?x-.25:x),directions:[[0,0,1]]})
assert(Math.abs(hit.hits[0].distance-.25)<.001)
assert.deepEqual(JSON.parse(frames[2].result.content[0].text).score,first.score)
assert.equal(JSON.parse(frames[3].result.content[0].text).comparison.verdict,'better')
assert.equal(run([],[{tool:'save_candidate',arguments:{candidate:1}}])[0].ok,false)
console.log('Print checks, resin clearance, stronger anchors, FDM trees, agent isolation, comparison, reload and MCP transport passed')

import {strength} from './strength.mjs'
const adjusted=structuredClone(model)
adjusted.resinTypes=structuredClone(strength)
adjusted.resinTypes.Light.contact=.17
adjusted.resinTypes.Heavy.contact=.36
assert(!refit(adjusted,G).base)
assert(adjusted.posts.every(p=>p.contact===.17))
adjusted.settings.Resin.purpose=2
assert(refit(adjusted,G).base)
assert(adjusted.posts.every(p=>p.contact===.36))
assert(model.posts.every(p=>p.contact===.2))
console.log('Custom Character and Base targets remain separate and preserve other models')
