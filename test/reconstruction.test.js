import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SOURCE,FIXTURES,pickFixture,MAX_BYTES,CHAT_TARGET_BYTES,chooseMime,outputName,validateSource,validateOutput,measureFrame,verifyExactCounts,exportBitrate,compareFrameTiming,sampledLumaDifference} from '../public/reconstruction.js';
test('reconstruction prototype selects the fixed publisher-direct silent source and supported video format',()=>{
 assert.equal(new URL(SOURCE).hostname,'assets.science.nasa.gov');
 assert.equal(chooseMime(x=>x==='video/mp4'),'video/mp4');
 assert.equal(chooseMime(x=>x==='video/webm;codecs=vp8'),'video/webm;codecs=vp8');
 assert.equal(chooseMime(()=>false),'');
 assert.equal(outputName('video/mp4;codecs=avc1'),'VideoBridge-rebuilt-NASA.mp4');
 assert.equal(outputName('video/webm;codecs=vp8'),'VideoBridge-rebuilt-NASA.webm');
});
test('reconstruction rejects unexpected dimensions/duration and undersampled or oversized output',()=>{
 assert.doesNotThrow(()=>validateSource({duration:12.178833,videoWidth:1280,videoHeight:720}));
 for(const m of [{duration:0,videoWidth:1280,videoHeight:720},{duration:999,videoWidth:1280,videoHeight:720},{duration:12,videoWidth:1920,videoHeight:1080}])assert.throws(()=>validateSource(m));
 assert.doesNotThrow(()=>validateOutput(3_279_433,365));
 for(const [bytes,frames] of [[0,365],[MAX_BYTES+1,365],[200_000,2],[1000,NaN]])assert.throws(()=>validateOutput(bytes,frames));
});


test('second publisher test source is distinct, explicitly bounded, and not a social URL',()=>{
 assert.equal(pickFixture('boat'),FIXTURES.boat);
 assert.notEqual(FIXTURES.boat.url,FIXTURES.nasa.url);
 assert.match(FIXTURES.boat.url,/boat_near_sacramento\.mp4$/);
 for(const invalid of ['https://evil.test/', 'constructor','__proto__','facebook'])assert.equal(pickFixture(invalid),null);
 assert.doesNotThrow(()=>validateSource({duration:18.4,videoWidth:1280,videoHeight:720},FIXTURES.boat));
 assert.throws(()=>validateSource({duration:12.178833,videoWidth:1280,videoHeight:720},FIXTURES.boat));
 assert.throws(()=>validateOutput(1_000_000,100,FIXTURES.boat));
 assert.doesNotThrow(()=>validateOutput(4_000_000,500,FIXTURES.boat));
 assert.equal(outputName('video/mp4','boat'),'VideoBridge-rebuilt-USGS-boat.mp4');
});


test('same-canvas pixel analysis and exact count checks reject dropped frames',()=>{
 const black=measureFrame(new Uint8Array([0,0,0,255,0,0,0,255]));
 const white=measureFrame(new Uint8Array([255,255,255,255,255,255,255,255]),black.values);
 assert.equal(black.mean,0);assert.ok(Math.abs(white.mean-255)<.001);assert.ok(Math.abs(white.change-255)<.001);
 const again=measureFrame(new Uint8Array([255,255,255,255,255,255,255,255]),white.values);assert.ok(again.change<.001);
 assert.doesNotThrow(()=>verifyExactCounts(FIXTURES.boat,552,552,552,18.4));
 assert.throws(()=>verifyExactCounts(FIXTURES.boat,552,551,551,18.4));
 assert.throws(()=>verifyExactCounts(FIXTURES.boat,552,552,552,18.8));
});

test('pinned codec bundle is served safely; arbitrary dependency paths remain inaccessible',async t=>{
 const {server}=await import('../server.js');
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const origin='http://127.0.0.1:'+server.address().port;
 const bundle=await fetch(origin+'/mediabunny-1.66.8.js');
 assert.equal(bundle.status,200);assert.match(bundle.headers.get('content-type'),/javascript/);
 assert.match((await bundle.text()).slice(0,250),/Mozilla Public/);
 assert.equal((await fetch(origin+'/mediabunny-unknown.js')).status,404);
 assert.equal((await fetch(origin+'/node_modules/mediabunny/package.json')).status,404);
});


test('website downloads are independent of chat upload limits and identify empty or oversized output',()=>{
 assert.equal(CHAT_TARGET_BYTES,5_000_000);assert.equal(MAX_BYTES,25_000_000);
 assert.doesNotThrow(()=>validateOutput(11_219_441,552,FIXTURES.boat));
 assert.throws(()=>validateOutput(0,552,FIXTURES.boat),/empty video/);
 assert.throws(()=>validateOutput(MAX_BYTES+1,552,FIXTURES.boat),/above the 25 MB/);
 assert.throws(()=>verifyExactCounts(FIXTURES.boat,552,551,551,18.4));
});


test('higher fidelity is a bounded bitrate choice, not an enhancement',()=>{
 assert.equal(exportBitrate(FIXTURES.boat,'compact'),FIXTURES.boat.bitrate);assert.equal(exportBitrate(FIXTURES.nasa,'fidelity'),4_500_000);assert.equal(exportBitrate(FIXTURES.boat,'fidelity'),6_000_000);
 assert.throws(()=>exportBitrate({id:'boat'},'fidelity'));assert.throws(()=>exportBitrate(FIXTURES.boat,'unknown'));
});
test('corresponding frame timing rejects reordering, dropped duration and meaningful frame offsets',()=>{
 const expected={time:1,duration:1/30};assert.ok(compareFrameTiming(expected,1.001,1/30,.97)<.002);
 for(const [time,duration,previous] of [[1.04,1/30,.97],[1,0,.97],[1,.09,.97],[1,1/30,1],[NaN,1/30,.97]])assert.throws(()=>compareFrameTiming(expected,time,duration,previous));
 assert.equal(sampledLumaDifference([0,100],[0,100]),0);assert.equal(sampledLumaDifference([0,100],[10,90]),10);assert.throws(()=>sampledLumaDifference([0],[0,1]));
});

import {pairedFrameIndices,measurePairedRGB,verifyFramePairs} from '../public/reconstruction.js';
test('paired frame selection is bounded and picks first, middle and last native index on both sources',()=>{
 assert.deepEqual(pairedFrameIndices(FIXTURES.boat),[0,275,551]);
 assert.deepEqual(pairedFrameIndices(FIXTURES.nasa),[0,182,364]);
 assert.throws(()=>pairedFrameIndices({id:'boat',frames:999}),/Unsupported/);
});
const sample=(rgba,width=1,height=1)=>({data:new Uint8ClampedArray(rgba),width,height});
test('paired RGB metric distinguishes identical RGB from alpha-only differences',()=>{
 assert.deepEqual(measurePairedRGB(sample([10,20,30,0]),sample([10,20,30,255])),{mean:0,changedPercent:0,max:0});
});
test('paired RGB metric counts changed pixels, channel mean and maximum separately',()=>{
 const a=sample([0,0,0,255,5,10,20,255],2,1),b=sample([0,0,0,255,8,19,17,255],2,1);
 assert.deepEqual(measurePairedRGB(a,b),{mean:2.5,changedPercent:50,max:9});
});
test('paired metrics reject dimension mismatch and malformed pixel buffers',()=>{
 for(const a of [null,sample([0,0,0,255],2,1),sample([],0,0),{width:1,height:1,data:new Uint8Array(4)}])assert.throws(()=>measurePairedRGB(a,sample([0,0,0,255])),/dimensions/);
});
test('verified pair list is index ordered regardless of insertion, rejects missing, wrong index or mismatched time',()=>{
 const source=FIXTURES.boat;
 const pixels={width:1280,height:720,data:new Uint8ClampedArray(1280*720*4)};
 const frames=pairedFrameIndices(source).reverse().map(index=>[index,{index,original:pixels,rebuilt:pixels,sourceTime:index/30,outputTime:index/30+.001,metrics:{mean:0,changedPercent:0,max:0}}]);
 const pairs=new Map(frames);assert.deepEqual(verifyFramePairs(source,pairs).map(x=>x.index),[0,275,551]);
 const missing=new Map(pairs);missing.delete(275);assert.throws(()=>verifyFramePairs(source,missing),/Missing/);
 const wrong=new Map(pairs);wrong.set(275,{...pairs.get(275),index:276});assert.throws(()=>verifyFramePairs(source,wrong),/incomplete/);
 const drift=new Map(pairs);drift.set(275,{...pairs.get(275),outputTime:9.5});assert.throws(()=>verifyFramePairs(source,drift),/incomplete/);
});
