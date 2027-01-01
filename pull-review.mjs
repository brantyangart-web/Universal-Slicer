import {index,relation,audit,dims,syncAutoRaft} from './geometry.mjs'
import {syncLinks} from './anchors.mjs'
import {reinforce} from './bracing.mjs'
import {allowsPeelAssist} from './peel-assist.mjs'
import {tightPosts} from './contact-fit.mjs'
import {redistribute} from './pull-balance.mjs'
import {coversPull} from './pull-setup.mjs'
import {pullMap} from './pull-map.mjs'

export function padArea(j){
 const links=relation(j)
 return j.posts.reduce((n,p)=>n+Math.PI*dims(j,p,links).tip**2/4*((p.tipLink?0:1)+(p.bridge&&!p.rootLink?1:0)),0)
}
// Runs on a worker copy. Updating a project always needs a separate explicit Apply.
export function reviewBalance(raw,j,params,progress=()=>{}){
 if(j.mode!=='Resin'||!allowsPeelAssist(j.settings.Resin,j.resinTypes)||j.posts.some(p=>p.peelReview))return null
 const g=index(raw),errors=audit(j,g)
 if(errors.size)return null
 const area=padArea(j),before=pullMap(raw,j,{...params,progress:x=>progress(.23*x)})
 const old=new Map(j.posts.map(q=>[q.id,q.contact]))
 const near=new Set(tightPosts(j,g,errors,relation(j)).map(t=>t.id))
 const change=redistribute(j,g,raw,{...params,screen:before})
 progress(.77)
 if(!change.added&&!change.changed)return null
 const links=relation(j)
 syncAutoRaft(j,g,links);syncLinks(j,links);reinforce(j,g,links)
 const flags=audit(j,g)
 if(flags.size||tightPosts(j,g,flags,links).some(t=>!near.has(t.id)))return null
 const after=pullMap(raw,j,{...params,progress:x=>progress(.77+.23*x)})
 if(!coversPull({...before,samples:before.tracks.length},{...after,samples:after.tracks.length}))return null
 if(after.bad>before.bad||after.ratio>before.ratio+.000001||after.miss>before.miss||after.unmapped>before.unmapped)return null
 const ids=[]
 for(const p of j.posts)if(!old.has(p.id)||p.contact!==old.get(p.id)){ids.push(p.id);p.peelReview=true}
 return {posts:j.posts,next:j.next,ids,area,newArea:padArea(j),bad:before.bad,newBad:after.bad,...change,after:after.ratio}
}
