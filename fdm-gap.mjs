// Use a single signed layer count for both inputs. The physical pad
// follows a layer-height change without accumulating previous edits.
export const maxPaddingLayers=12
export const padDepth=s=>Math.max(0,-s.gap)*s.layer
export const gapFromPadding=(mm,layer)=>-Math.min(maxPaddingLayers,Math.max(0,Math.round(mm/layer+1e-9)))
export function checkGap(layers){
 if(!Number.isInteger(layers)||layers< -maxPaddingLayers||layers>8)throw Error('Invalid FDM contact gap.')
}
