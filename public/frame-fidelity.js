// Small, bounded color signatures of every decoded frame. These catch
// large visual changes at the same timestamp, not pixel-exact differences.
export const FIDELITY_SIDE=48;
export const FIDELITY_TILE=8;
const channels=3, pixels=FIDELITY_SIDE**2;
export const FIDELITY_LIMITS=Object.freeze({mean:8,tile:24});
export function compactFrame(rgba){
 if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==pixels*4)throw Error('Invalid frame comparison data.');
 const out=new Uint8Array(pixels*channels);
 for(let i=0,k=0;i<rgba.length;i+=4){out[k++]=rgba[i];out[k++]=rgba[i+1];out[k++]=rgba[i+2];}
 return out;
}
export function compareFrame(expected,actual){
 if(!(expected instanceof Uint8Array)||!(actual instanceof Uint8Array)||expected.length!==pixels*channels||actual.length!==expected.length)throw Error('Invalid frame comparison data.');
 let total=0,peak=0;
 for(let y=0;y<FIDELITY_SIDE;y+=FIDELITY_TILE){
  for(let x=0;x<FIDELITY_SIDE;x+=FIDELITY_TILE){
   let tile=0;
   for(let row=y;row<y+FIDELITY_TILE;row++){
    let start=(row*FIDELITY_SIDE+x)*channels;
    for(let i=start;i<start+FIDELITY_TILE*channels;i++)tile+=Math.abs(expected[i]-actual[i]);
   }
   total+=tile;peak=Math.max(peak,tile/(FIDELITY_TILE**2*channels));
  }
 }
 const mean=total/expected.length;
 if(mean>FIDELITY_LIMITS.mean||peak>FIDELITY_LIMITS.tile)throw Error('A rebuilt frame differs too much in the visual comparison. No download created.');
 return {mean,peak};
}
export function frameSampler(canvas){
 const comparison=canvas.ownerDocument.createElement('canvas');
 comparison.width=comparison.height=FIDELITY_SIDE;
 const ctx=comparison.getContext('2d',{alpha:false,willReadFrequently:true});
 if(!ctx)throw Error('Frame comparison is not available on this device.');
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
 return ()=>{
  ctx.drawImage(canvas,0,0,FIDELITY_SIDE,FIDELITY_SIDE);
  return compactFrame(ctx.getImageData(0,0,FIDELITY_SIDE,FIDELITY_SIDE).data);
 };
}
