import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIDELITY_SIDE,FIDELITY_TILE,compactFrame,compareFrame} from '../public/frame-fidelity.js';
const n=FIDELITY_SIDE**2*3;
const rgb=v=>new Uint8Array(n).fill(v);
test('frame comparison accepts exact and small encoding differences, keeping RGB rather than alpha',()=>{
 const rgba=new Uint8ClampedArray(FIDELITY_SIDE**2*4).fill(21);
 for(let i=3;i<rgba.length;i+=4)rgba[i]=255;
 const frame=compactFrame(rgba);
 assert.deepEqual(compareFrame(frame,rgb(21)),{mean:0,peak:0});
 assert.deepEqual(compareFrame(frame,rgb(23)),{mean:2,peak:2});
});
test('visual guard rejects whole-frame color changes and substituted black or white frames',()=>{
 for(const v of [0,20,255])assert.throws(()=>compareFrame(rgb(100),rgb(v)),/differs too much/);
});
test('visual guard rejects localized tile changes even if global average is small',()=>{
 const a=rgb(50),b=rgb(50);
 for(let y=0;y<FIDELITY_TILE;y++)for(let x=0;x<FIDELITY_TILE;x++)b.fill(150,(y*FIDELITY_SIDE+x)*3,(y*FIDELITY_SIDE+x)*3+3);
 assert.throws(()=>compareFrame(a,b),/differs too much/);
});
test('malformed or missing frame signatures cannot pass verification',()=>{
 for(const val of [null,new Uint8Array(0),new Uint8Array(n-1),new Float32Array(n)])assert.throws(()=>compareFrame(rgb(0),val),/Invalid frame/);
 assert.throws(()=>compactFrame(new Uint8ClampedArray(3)),/Invalid frame/);
});
