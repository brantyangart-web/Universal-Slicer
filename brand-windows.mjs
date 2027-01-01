import fs from 'node:fs'
import path from 'node:path'
import {Data,Resource,NtExecutable,NtExecutableResource} from 'resedit'

const {version}=JSON.parse(fs.readFileSync('package.json'))
const destination=path.join('release',version,'Universal Slicer','Universal Slicer.exe')
const exe=NtExecutable.from(fs.readFileSync('node_modules/electron/dist/electron.exe'))
const resources=NtExecutableResource.from(exe)
const icons=Data.IconFile.from(fs.readFileSync('branding/universal-slicer.ico')).icons.map(i=>i.data)
const groups=Resource.IconGroupEntry.fromEntries(resources.entries)
if(!groups.length)throw Error('Missing Windows icon group')
for(const {id,lang} of groups)Resource.IconGroupEntry.replaceIconsForResource(resources.entries,id,lang,icons)
for(const info of Resource.VersionInfo.fromEntries(resources.entries)){
 const [major,minor,patch]=version.split('.').map(Number)
 info.setFileVersion(major,minor,patch,0,1033)
 info.setProductVersion(major,minor,patch,0,1033)
 info.setStringValues({lang:1033,codepage:1200},{
  ProductName:'Universal Slicer',FileDescription:'Universal Slicer',
  OriginalFilename:'Universal Slicer.exe',InternalName:'Universal Slicer',CompanyName:'Universal Slicer'
 })
 info.outputToResourceEntries(resources.entries)
}
resources.outputResource(exe)
fs.writeFileSync(destination,Buffer.from(exe.generate()))
