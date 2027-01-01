import {build} from 'esbuild'
import fs from 'node:fs'
import './build-icons.mjs'
await build({entryPoints:['app.mjs','worker.mjs','live-worker.mjs'],outdir:'dist',bundle:true,minify:true,target:'chrome135'})
await build({entryPoints:['mesh-worker.mjs'],outdir:'dist',bundle:true,minify:true,target:'chrome135',format:'esm',external:['node:module'],loader:{'.wasm':'binary'}})
await build({entryPoints:['agent-server.mjs'],outfile:'dist/slicer-agent.cjs',platform:'node',target:'node20',format:'cjs',bundle:true,minify:true})
for(const f of ['index.html','style.css','preload.cjs','main.cjs','check-slice.cjs','live-bridge.cjs','slicer-live.cjs'])fs.copyFileSync(f,'dist/'+f)
for(const name of ['universal-slicer.png','universal-slicer.svg'])fs.copyFileSync('branding/'+name,'dist/'+name)
fs.writeFileSync('dist/package.json',JSON.stringify({name:'universal-slicer',version:JSON.parse(fs.readFileSync('package.json','utf8')).version,main:'main.cjs'}))
