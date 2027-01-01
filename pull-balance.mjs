import {relation,ray,dims,makePost,postShapes,audit} from './geometry.mjs'
import {nearBody} from './solids.mjs'
import {automaticRoute} from './routing.mjs'
import {pullMap} from './pull-map.mjs'
import {allowsPeelAssist} from './peel-assist.mjs'
import {loads} from './resin-load.mjs'
import {baseMode} from './contact-fit.mjs'

function isPatch(g,pt,span){
 const [x,y,z]=pt
 let score=0
 for(const [u,v]of [[span,0],[-span,0],[0,span],[0,-span]]){
  const hit=ray(g,[x+u,y+v,z-.66],[0,0,1],1.32)
  if(hit&&hit.face.normal.z<-.28)score++
 }
 return score
}
const metric=r=>Math.max(0,r.ratio-.88)*2+r.hot.reduce((s,t)=>s+Math.max(0,t.ratio-.95),0)+r.bad/Math.max(1,r.tracks.length)
function safe(j,g,q,links,gap){
 return !audit(j,g,[q],links).size&&!nearBody(g,postShapes(j,q,links),gap)
}
// A new post must reach a genuine downward-facing surface before the at-risk layer.
// Never route an emergency contact to another unsupported patch on the same model.
function neighbor(j,g,post,hot,d,links){
 const s=j.settings.Resin,[x,y,z]=post.tip,[cx,cy,ceiling]=hot.center
 const theta=Math.atan2(cy-y,cx-x)
 let best,score=-Infinity
 for(const r of [1.28,1.88,2.65,3.55])for(let i=0;i<12;i++){
  const a=theta+i*Math.PI/6,xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r
  const hit=ray(g,[xx,yy,z-1.9],[0,0,1],Math.min(3.8,1.9+ceiling-z-.04))
  if(!hit||hit.face.normal.z>-.47||hit.point.z<1.4)continue
  const pt=hit.point.toArray()
  const dist=Math.min(...j.posts.map(p=>Math.hypot(p.tip[0]-xx,p.tip[1]-yy,p.tip[2]-pt[2])))
  if(dist<1.05)continue
  const value=1.1*Math.cos(a-theta)-hit.face.normal.z+.4*Math.min(dist,2)-.45*Math.abs(pt[2]-z)-.25*r
  if(value<=score||isPatch(g,pt,.38)<3)continue
  const q=makePost(j,pt,null,false)
  if(!q)continue
  q.owner=post.owner;q.contact=d;q.reason='Peel'
  const seed=automaticRoute({...j,plateOnly:true},g,q,j.posts,{thorough:false,batch:true,join:false})
  if(!seed||seed.bridge||seed.parent||!safe(j,g,seed,links,s.clearance))continue
  if(j.posts.some(v=>!v.parent&&!v.bridge&&Math.hypot(v.root[0]-seed.root[0],v.root[1]-seed.root[1])<1.15))continue
  score=value;best=seed
 }
 return best
}
// Test the substrate directly under the loaded area's centre and along
// its lever arm. Sample only from the plate so a lower shell blocks the path.
function lever(j,g,p,h,d,links){
 const [x,y,z]=p.tip,[a,b,c]=h.center
 let picked=null,best=-Infinity
 const span=Math.hypot(x-a,y-b),r=Math.max(1.28,Math.min(3.5,span*.25))
 for(const t of [1,.68,.40])for(let k=-1;k<12;k++){
  const xx=x+(a-x)*t+(k<0?0:r*Math.cos(k*Math.PI/6))
  const yy=y+(b-y)*t+(k<0?0:r*Math.sin(k*Math.PI/6))
  const hit=ray(g,[xx,yy,0],[0,0,1],c-.04)
  if(!hit||hit.face.normal.z>-.40||hit.point.z<1.4)continue
  const pt=hit.point.toArray()
  let dist=8
  for(const q of j.posts)dist=Math.min(dist,Math.hypot(pt[0]-q.tip[0],pt[1]-q.tip[1],pt[2]-q.tip[2]))
  if(dist<1.18)continue
  const value=-hit.face.normal.z-.19*Math.hypot(xx-a,yy-b)+.34*Math.min(dist,4)-.04*Math.abs(z-pt[2])
  if(value<=best||isPatch(g,pt,.42)<3)continue
  const q=makePost(j,pt,null,false)
  if(!q)continue
  q.owner=p.owner;q.reason='Peel';q.contact=d
  if(!safe(j,g,q,links,j.settings.Resin.clearance))continue
  if(j.posts.some(v=>!v.parent&&!v.bridge&&Math.hypot(v.root[0]-xx,v.root[1]-yy)<1.35))continue
  picked=q;best=value
 }
 return picked
}
function adjust(j,g,screen,type,base,room,allow){
 const links=relation(j),s=j.settings.Resin
 let changed=0,added=0
 for(const h of screen.hot){
  if(h.ratio<.94)break
  const p=links.byId.get(h.id)
  if(!p||!allow.has(p.id)||p.bridge||p.manual!==false||p.tipLink||p.stick||p.replaces||p.reason==='Surface'||p.reason==='Peel')continue
  const {tip:d,stem}=dims(j,p,links)
  const patch=isPatch(g,p.tip,.36)
  if(type==='neighbors'||type==='lever'){
   const width=base?(type==='lever'?.30:.25):.20
   if(added>=room.count||room.area<width*width||h.ratio<1.07)continue
   const newPost=type==='lever'?lever(j,g,p,h,width,links):neighbor(j,g,p,h,width,links)
   if(newPost){
    j.posts.push(newPost);room.area-=width**2;added++
   }
   continue
  }
  if(patch<2)continue
  const distance=Math.min(...j.posts.filter(q=>q.id!==p.id).map(q=>Math.hypot(...q.tip.map((v,i)=>v-p.tip[i]))))
  if(distance<.48)continue
  const cap=base&&patch>=3&&distance>.82?.375:patch>=3?.25:.225
  let diam=Math.min(cap,.75*stem,.025*Math.ceil(40*d*Math.sqrt(h.ratio/.77)))
  for(;diam>d+.012;diam-=.025){
   const cost=diam**2-d**2
   if(cost>room.area)continue
   const q={...p,contact:diam/p.size}
   if(!safe(j,g,q,links,s.clearance))continue
   p.contact=q.contact;changed++;room.area-=cost
   break
  }
 }
 return {changed,added}
}
export function redistribute(j,g,raw,{style='lever+pads+neighbors',small=.12,large=.28,allow=new Set(j.posts.map(p=>p.id)),burden=null,steps=320,width=208,scenario='reference',screen=null}={}){
 const s=j.settings.Resin
 if(j.mode!=='Resin'||!allowsPeelAssist(s,j.resinTypes)||!j.posts.length)return {changed:0,added:0}
 const params={steps,width,scenario},initial=screen||pullMap(raw,j,params)
 let cur=initial,changed=0,added=0
 const info=()=>({changed,added,before:initial.ratio,after:cur.ratio,peak:initial.peak,id:initial.hot[0]?.id,bad:initial.bad,miss:initial.miss})
 if(initial.ratio<.94||initial.warnings>0)return info()
 const base=baseMode(s,burden||loads(g,j.posts)),links=relation(j)
 let budget=(base?large:small)*j.posts.reduce((a,p)=>a+(p.bridge||p.stick?0:dims(j,p,links).tip**2),0)
 const count=Math.min(14,Math.max(1,Math.floor(j.posts.length*.10)))
 for(const type of style==='paired'?['pads','neighbors']:style.split('+')){
  if(cur.ratio<.94)break
  const trial={...j,posts:j.posts.map(p=>({...p}))},room={area:budget,count:count-added}
  const edit=adjust(trial,g,cur,type,base,room,allow)
  if(!edit.added&&!edit.changed)continue
  if(audit(trial,g).size)continue
  const next=pullMap(raw,trial,params)
  if(next.unmapped>cur.unmapped||next.ratio>cur.ratio+1e-6||metric(next)>=metric(cur)-.002||next.bad>cur.bad||next.miss>cur.miss)continue
  budget=room.area;changed+=edit.changed;added+=edit.added
  j.posts=trial.posts;j.next=trial.next;cur=next
 }
 return info()
}
