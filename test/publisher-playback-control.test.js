import test from 'node:test';
import assert from 'node:assert/strict';
import {togglePublisherPlayback} from '../public/publisher-original.js';
const url='/api/publisher-play?token=known';
function fakeVideo(){
 return {src:'',paused:true,plays:0,pauses:0,
  getAttribute(k){return k==='src'?this.src:null;},
  async play(){this.plays++;this.paused=false;},
  pause(){this.pauses++;this.paused=true;}};
}
test('one explicit watch click loads verified URL and requests play, then pauses and resumes without loading again',async()=>{
 const v=fakeVideo();let loads=0,errors=0;const click=()=>togglePublisherPlayback(v,url,()=>true,()=>loads++,()=>errors++);
 assert.equal(v.src,'');assert.equal(v.plays,0);
 await click();assert.equal(v.src,url);assert.equal(v.plays,1);assert.equal(v.paused,false);
 await click();assert.equal(v.pauses,1);assert.equal(v.paused,true);
 await click();assert.equal(v.plays,2);assert.equal(loads,1);assert.equal(errors,0);assert.equal(v.src,url);
});
test('unverified or stale action creates no playback request',async()=>{
 const v=fakeVideo();const fail=()=>assert.fail('unexpected callback');
 await togglePublisherPlayback(v,null,()=>true,fail,fail);
 await togglePublisherPlayback(v,url,()=>false,fail,fail);
 assert.equal(v.src,'');assert.equal(v.plays,0);
});
test('rejected play is retryable on the same verified source',async()=>{
 const v=fakeVideo();let errors=0,loads=0;v.play=async()=>{throw Error('policy');};
 await togglePublisherPlayback(v,url,()=>true,()=>loads++,()=>errors++);
 assert.equal(v.src,url);assert.equal(loads,1);assert.equal(errors,1);
 v.play=async()=>{v.paused=false;};await togglePublisherPlayback(v,url,()=>true,()=>loads++,()=>errors++);
 assert.equal(loads,1);assert.equal(errors,1);assert.equal(v.paused,false);
});
test('late rejection after a source reset or a newer action cannot change status',async()=>{
 const v=fakeVideo();let reject,active=true;v.play=()=>new Promise((_,r)=>reject=r);
 const p=togglePublisherPlayback(v,url,()=>active,()=>{},()=>assert.fail('stale update'));
 active=false;reject(Error('cancelled'));await p;
});
