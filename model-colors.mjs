// A project annotation, shared by both process layouts. Only palette
// values reach the renderer, even when opening an external project.
export const modelColors=[
 ['red','#ff545e','红色'],['orange','#ff933d','橙色'],
 ['yellow','#ffd641','黄色'],['green','#4ed880','绿色'],
 ['cyan','#35d9e9','青色'],['blue','#548fff','蓝色'],
 ['purple','#b77bff','紫色'],['pink','#ff79b9','粉色']
]
export function modelSwatch(part){
 const entry=modelColors.find(([id])=>id===part.colorTag)
 if(!entry)return null
 const [id,color,cn]=entry
 const swatch=document.createElement('i')
 swatch.className='modelSwatch'
 swatch.style.backgroundColor=color
 swatch.title=document.documentElement.lang==='zh-CN'?cn:id[0].toUpperCase()+id.slice(1)
 swatch.setAttribute('role','img')
 swatch.setAttribute('aria-label',swatch.title)
 return swatch
}
