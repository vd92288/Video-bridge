import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countPresentedAdvance} from '../public/original-player.js';
test('advancing native frames during paced playback count; first frame cannot establish motion',()=>{
 const a={wall:1000,time:1,frames:30},b={wall:1040,time:1.04,frames:31};
 assert.equal(countPresentedAdvance(null,a),0);assert.equal(countPresentedAdvance(a,b),1);
 for(const x of [{...b,time:1},{...b,time:0},{...b,time:8},{...b,frames:30},{...b,wall:1000},{...b,frames:Infinity},{...b,time:NaN}])assert.equal(countPresentedAdvance(a,x),0);
});

import {clearOriginalDownload,showOriginalDownload} from '../public/original-player.js';
import {FIXTURES,ORIGINALS} from '../public/frame-core.js?v=1.5.100';
const link=()=>({hidden:true,removeAttribute(k){delete this[k];}});
const video=f=>({currentSrc:'blob:https://test.local/valid',duration:f.duration,videoWidth:1280,videoHeight:720});
test('exact original save uses the already-verified local playback URL and approved filename',()=>{
 for(const f of Object.values(ORIGINALS)){
  const a=link(),d={hidden:true,textContent:''},v=video(f);
  showOriginalDownload(a,d,{fixture:f,bytes:f.bytes,url:v.currentSrc},v,f);
  assert.equal(a.href,v.currentSrc);assert.equal(a.download,'video-bridge-'+f.id+'-exact-original.mp4');assert.equal(a.hidden,false);assert.equal(d.hidden,false);assert.ok(d.textContent.includes(f.sha256));assert.ok(d.textContent.includes(f.bytes.toLocaleString('en-US')+' bytes'));
 }
});
test('download cannot show for unverified, different, remote, stale, oversized, or invalid metadata sources',()=>{
 const f=FIXTURES.nasa,v=video(f),a=link(),d={hidden:true,textContent:''},ok={fixture:f,bytes:f.bytes,url:v.currentSrc};
 for(const invalid of [null,{...ok,fixture:FIXTURES.boat},{...ok,fixture:{...f}},{...ok,url:'https://example.test/video.mp4'},{...ok,url:'blob:https://test.local/stale'},{...ok,bytes:0},{...ok,bytes:15_000_001}]){
  showOriginalDownload(a,d,ok,v,f);assert.throws(()=>showOriginalDownload(a,d,invalid,v,f));assert.equal(a.hidden,true);assert.equal(a.href,undefined);assert.equal(a.download,undefined);assert.equal(d.hidden,true);assert.equal(d.textContent,'');
 }
 assert.throws(()=>showOriginalDownload(a,d,ok,{...v,videoWidth:640},f));
 assert.throws(()=>showOriginalDownload(a,d,ok,v,{...f}));
});
test('source reset removes both the save link and hash details',()=>{
 const f=FIXTURES.boat,v=video(f),a=link(),d={hidden:true,textContent:''};
 showOriginalDownload(a,d,{fixture:f,bytes:f.bytes,url:v.currentSrc},v,f);clearOriginalDownload(a,d);
 assert.equal(a.hidden,true);assert.equal(a.href,undefined);assert.equal(a.download,undefined);assert.equal(d.hidden,true);assert.equal(d.textContent,'');
});
