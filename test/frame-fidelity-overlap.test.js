import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareFrame,FIDELITY_SIDE as S,FIDELITY_TILE as T,FIDELITY_LIMITS as L} from '../public/frame-fidelity.js';
const solid=(v=0)=>new Uint8Array(S*S*3).fill(v);
function patch(frame,left,top,w,h,delta,channel=null){
 const b=frame.slice();
 for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
  for(let c=0;c<3;c++)if(channel===null||channel===c){
   const i=(y*S+x)*3+c;b[i]=Math.max(0,Math.min(255,b[i]+delta));
  }
 }
 return b;
}
const reject=(a,b)=>assert.throws(()=>compareFrame(a,b),/differs too much/);
test('small high-contrast defect straddling four old tile corners no longer passes',()=>{const a=solid(80);reject(a,patch(a,6,6,4,4,160));});
test('vertical seam splits narrow high-contrast artifact across two tiles',()=>{const a=solid(0);reject(a,patch(a,7,0,2,8,140));});
test('horizontal seam splits narrow dark artifact across two tiles',()=>{const a=solid(200);reject(a,patch(a,0,7,8,2,-140));});
test('uneven split one pixel off center still detects defect',()=>{const a=solid(0);reject(a,patch(a,5,6,4,4,150));});
test('overlap on last internal row/column boundary is covered',()=>{const a=solid(0);reject(a,patch(a,38,38,4,4,160));});
test('rightmost edge patch checked by last window',()=>{const a=solid(0);reject(a,patch(a,44,6,4,4,160));});
test('bottom edge patch checked by last window',()=>{const a=solid(200);reject(a,patch(a,6,44,4,4,-160));});
test('seam-aligned single color-channel change is detected',()=>{const a=solid(0);reject(a,patch(a,4,4,8,8,90,0));});
test('mixed sign color change is not cancelled by averaging RGB values',()=>{const a=solid(128),b=patch(patch(a,4,4,8,8,40,0),4,4,8,8,-40,2);reject(a,b);});
test('isolated 3x3 saturated patch is detected even though frame mean stays low',()=>{const a=solid(0);reject(a,patch(a,7,7,3,3,255));});
test('uniform compression-level change stays below both existing thresholds',()=>assert.deepEqual(compareFrame(solid(80),solid(84)),{mean:4,peak:4}));
test('small patch below local tolerance stays eligible',()=>{const a=solid(80),r=compareFrame(a,patch(a,6,6,4,4,72));assert.equal(r.peak,18);assert.equal(r.mean,72*16/(S*S));});
test('exact local boundary remains accepted',()=>{const a=solid(80),r=compareFrame(a,patch(a,6,6,4,4,96));assert.equal(r.peak,L.tile);});
test('one increment beyond local boundary is rejected',()=>{const a=solid(80);reject(a,patch(a,6,6,4,4,97));});
test('global mean threshold still rejects many low-level distributed changes',()=>reject(solid(100),solid(109)));
test('global mean boundary remains accepted',()=>assert.deepEqual(compareFrame(solid(100),solid(108)),{mean:L.mean,peak:L.mean}));
test('very tiny single-pixel defect remains below coarse sample threshold; not pixel-perfect',()=>{const a=solid(0),r=compareFrame(a,patch(a,7,7,1,1,255));assert.equal(r.peak,255/(T*T));assert.ok(r.mean>0);});
function oracle(a,b){
 let total=0,peak=0;
 for(let i=0;i<a.length;i++)total+=Math.abs(a[i]-b[i]);
 for(let y=0;y<=S-T;y++)for(let x=0;x<=S-T;x++){
  let t=0;for(let row=y;row<y+T;row++)for(let col=x;col<x+T;col++)for(let c=0;c<3;c++){const i=(row*S+col)*3+c;t+=Math.abs(a[i]-b[i]);}
  peak=Math.max(peak,t/(T*T*3));
 }
 return {mean:total/a.length,peak};
}
test('integral image matches direct exhaustive oracle on seeded irregular smooth color errors',()=>{
 const a=solid(100),b=a.slice();let seed=77;for(let i=0;i<b.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;b[i]+=seed%13-6;}assert.deepEqual(compareFrame(a,b),oracle(a,b));
});
test('integral image matches independent oracle for edge-localized low-amplitude gradient',()=>{
 const a=solid(0),b=a.slice();for(let y=37;y<S;y++)for(let x=0;x<11;x++)for(let c=0;c<3;c++)b[(y*S+x)*3+c]=Math.round((y-36)*x/5)+c;
 const expected=oracle(a,b);assert.ok(expected.peak<=L.tile&&expected.mean<=L.mean);assert.deepEqual(compareFrame(a,b),expected);
});
test('maximum supported 1800 comparisons complete with the same compact signature size',()=>{
 const a=solid(90),b=solid(91);let total=0;
 for(let i=0;i<1800;i++)total+=compareFrame(a,b).mean;
 assert.equal(total,1800);assert.equal(a.byteLength,48*48*3);assert.equal(b.byteLength,a.byteLength);
});
