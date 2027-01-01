// Use the same comparison in the orientation study and the desktop app.
// Compare fresh layouts only. The current working project is never rotated here.
function score(p,base){
 const relative=(v,u)=>Math.log(1+v/Math.max(.01,u))
 const rate=p.bad/Math.max(1,p.samples)
 return 3.2*Math.log1p(Math.max(0,p.ratio-.72))+5*rate+.6*relative(p.force,base.force)+
  .8*relative(p.area,base.area)+.15*relative(p.posts,base.posts)+.12*Math.min(30,p.islands)+
  .04*Math.min(20,p.bridges)+.09*Math.min(30,p.near)+.45*Math.log1p(p.cup/20)+
  2*p.miss/Math.max(1,p.samples)
}
// Compare only the proposed winner against the baseline. An aggregate
// deficit cannot be fixed merely by transferring load between its tips.
export function coversPull(base,choice){
 if(!base||!choice)return false
 if(choice.deficit>base.deficit)return false
 if(choice.deficit/Math.max(1,choice.samples)>base.deficit/Math.max(1,base.samples)+1e-8)return false
 return !choice.deficit||choice.combined<=base.combined+1e-6
}
export function choosePullPose(records){
 let best=0
 const base=records[0]
 if(!base)return 0
 let bound=score(base,base)-.08
 for(let i=1;i<records.length;i++){
  const q=records[i]
  if(!q||q.errors>base.errors||q.urgent>base.urgent||q.islands>base.islands||
      q.warnings>base.warnings||q.unmapped>base.unmapped+2||q.miss>base.miss+2||
      q.area>base.area*1.22+.08||q.force>Math.max(base.force*1.35,1.25)||
      q.ratio>Math.max(base.ratio,.82)||q.bad/Math.max(1,q.samples)>base.bad/Math.max(1,base.samples))continue
  const s=score(q,base)
  if(s<bound){best=i;bound=s}
 }
 return best&&!coversPull(base,records[best])?0:best
}

// Reject a newly overloaded layout even if the milder scenario prefers
// it. If both are overloaded, expose the tradeoff for manual review.
export function introducesHighRisk(high){
 return !!high&&high[0].ratio<=1&&high[1].ratio>1
}
