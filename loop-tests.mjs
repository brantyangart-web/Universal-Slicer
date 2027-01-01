import assert from 'node:assert/strict'
import {loopField} from './loop-field.mjs'
const grid={w:103,h:69,pitch:.05}
const roles=new Uint8Array(grid.w*grid.h)
const idx=(x,y)=>x+y*grid.w
for(let y=3;y<=65;y++)for(let x=3;x<99;x++)roles[idx(x,y)]=x<51?1:2
roles[idx(20,30)]=0
const original=roles.slice()
const run=width=>new Float16Array(loopField(grid,roles,width).buffer)
const f=run(.4),large=run(.8)
assert.deepEqual(roles,original)
assert.equal(f[idx(20,30)],0)
assert.equal(f[idx(21,30)],.0625)
assert.equal(f[idx(50,35)],.0625)
assert.equal(f[idx(51,35)],.0625)
for(let x=51;x<75;x++){
 assert.equal(f[idx(x,35)],(x-51+.5)/8)
 assert.equal(f[idx(x,35)],2*large[idx(x,35)])
}
assert.throws(()=>run(0))
console.log('Nozzle pitch, adjacent materials, holes and unchanged picking mask passed')
