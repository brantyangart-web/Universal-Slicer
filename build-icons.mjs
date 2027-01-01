import fs from 'node:fs'
import {Resvg} from '@resvg/resvg-js'
import {Data} from 'resedit'

const root='branding/universal-slicer'
const full=fs.readFileSync(root+'.svg')
const small=fs.readFileSync(root+'-small.svg')
const png=width=>new Resvg(width<=24?small:full,{fitTo:{mode:'width',value:width}}).render().asPng()
const ico=new Data.IconFile()
for(const size of [16,20,24,32,40,48,64,96,128,256]){
 const pixels=png(size)
 ico.icons.push({planes:1,bitCount:32,data:Data.RawIconItem.from(pixels,size,size,32)})
 if(size===256)fs.writeFileSync(root+'.png',pixels)
}
fs.writeFileSync(root+'.ico',Buffer.from(ico.generate()))
fs.writeFileSync(root+'-1024.png',png(1024))

// Standalone wordmark for dark backgrounds, sharing the header palette.
const mark=full.toString().replace('width="128" height="128"','x="0" y="0" width="80" height="80"')
const logo=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 80" width="400" height="80">
${mark}
<text x="96" y="55" fill="#faf8ff" font-family="Segoe UI, Arial, sans-serif" font-size="41" font-weight="700" letter-spacing="-1.4">Universal <tspan fill="#c3f778">Slicer</tspan></text>
</svg>`
fs.writeFileSync(root+'-wordmark.svg',logo)
fs.writeFileSync(root+'-wordmark.png',new Resvg(logo,{fitTo:{mode:'width',value:1600}}).render().asPng())
