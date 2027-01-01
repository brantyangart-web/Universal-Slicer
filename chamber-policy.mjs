// The same decision drives both previews and the final Boolean subtraction.
// Explicit choices take precedence over the automatic volume cutoff.
export function keepChamber(volume,index,{chamber,choices}){
 return choices?.[index]??volume>=chamber
}
export function chamberGroups(parts,settings){
 const kept=[],filled=[]
 for(const [i,c] of parts.entries())(keepChamber(c.volume,i,settings)?kept:filled).push(i)
 return {kept,filled}
}
// Savings refer only to the proposed voids. Supports, bores and liquid left inside are excluded.
export function savingFraction(removed,solid,ambiguous){
 return !ambiguous&&solid>removed&&removed>0?removed/solid:null
}

