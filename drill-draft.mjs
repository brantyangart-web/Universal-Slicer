// An immutable list of proposed bores. Editing never touches the project
// until the worker's preview is accepted. A scrub or drag is one undo step.
export function drillDraft(){
 const past=[],future=[]
 let holes=[],selected=-1,gesture
 const snapshot=()=>({holes,selected})
 function restore(state){
  ;({holes,selected}=state)
  gesture=null
 }
 function change(next,i,token){
  if(!token||gesture!==token){
   past.push(snapshot())
   if(past.length>100)past.shift()
  }
  future.length=0
  holes=next;selected=i;gesture=token
 }
 function select(i){
  if(i===-1||holes[i])selected=i
  gesture=null
 }
 function undo(redo=false){
  const [from,to]=redo?[future,past]:[past,future]
  if(!from.length)return
  to.push(snapshot());restore(from.pop())
 }
 return {
  get holes(){return holes},get selected(){return selected},
  get canUndo(){return !!past.length},get canRedo(){return !!future.length},
  select,undo,
  add(h){if(holes.length<64)change([...holes,h],-1)},
  edit(h,token){if(holes[selected])change(holes.with(selected,h),selected,token)},
  remove(i){
   if(!holes[i])return
   change(holes.filter((_,k)=>k!==i),selected===i?-1:selected>i?selected-1:selected)
  },
  clear(){if(holes.length)change([],-1)},
  reset(){past.length=future.length=0;restore({holes:[],selected:-1})}
 }
}
