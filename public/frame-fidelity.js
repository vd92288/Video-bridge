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
 // An integral image of absolute RGB error allows every overlapping 8x8
 // region to be checked. Fixed, nonoverlapping tiles diluted a localized
 // error across tile borders. Keep the same 48x48 retained frame signature;
 // this temporary table is only 49x49 32-bit integers per comparison.
 const stride=FIDELITY_SIDE+1,integral=new Uint32Array(stride*stride);
 for(let y=1;y<=FIDELITY_SIDE;y++){
  let row=0;
  for(let x=1;x<=FIDELITY_SIDE;x++){
   const i=((y-1)*FIDELITY_SIDE+x-1)*channels;
   row+=Math.abs(expected[i]-actual[i])+Math.abs(expected[i+1]-actual[i+1])+Math.abs(expected[i+2]-actual[i+2]);
   integral[y*stride+x]=integral[(y-1)*stride+x]+row;
  }
 }
 let peak=0;
 for(let y=0;y<=FIDELITY_SIDE-FIDELITY_TILE;y++){
  for(let x=0;x<=FIDELITY_SIDE-FIDELITY_TILE;x++){
   const bottom=y+FIDELITY_TILE,right=x+FIDELITY_TILE;
   const sum=integral[bottom*stride+right]-integral[y*stride+right]-integral[bottom*stride+x]+integral[y*stride+x];
   peak=Math.max(peak,sum/(FIDELITY_TILE**2*channels));
  }
 }
 const mean=integral[integral.length-1]/expected.length;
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
