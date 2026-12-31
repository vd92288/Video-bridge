import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURES,nativeSampleIndices,verifySourceHash,fetchBounded} from '../public/frame-core.js';
import {buildYoutubeScreening,buildFrameScreening,validatedResult,sampleCoverage,validatedFrameResult} from '../public/detector.js';
import {server} from '../server.js';
test('shared frame engine chooses eight distinct native indices within the review duration limit',()=>{
 for(const f of Object.values(FIXTURES)){const a=nativeSampleIndices(f);assert.equal(a.length,8);assert.equal(new Set(a).size,8);assert.equal(a[0],0);assert.ok(a.at(-1)<f.frames);assert.ok(a.at(-1)*f.duration/f.frames<=14.5);}
});
test('detector inputs are bounded and distinguish raw-frame and YouTube review scopes',()=>{
 const p=buildYoutubeScreening('https://youtu.be/SHreSTkLR7E?x=1',12.2);assert.equal(p.url,'https://www.youtube.com/watch?v=SHreSTkLR7E');assert.equal(p.authenticityReview,true);
 for(const bad of ['https://www.facebook.com/foo/videos/1234567/','https://www.youtube.com/shorts/SHreSTkLR7E','https://evil.test/'])assert.throws(()=>buildYoutubeScreening(bad,12));
 assert.throws(()=>buildYoutubeScreening('https://youtu.be/SHreSTkLR7E',121));
 const frames=Array.from({length:8},(_,i)=>({timeSeconds:i,data:'fake-test',frameIndex:i,label:'do not send'}));
 const payload=buildFrameScreening(frames);assert.equal(payload.frames.length,8);assert.deepEqual(Object.keys(payload.frames[0]),['timeSeconds','data']);assert.throws(()=>buildFrameScreening([]));
 assert.throws(()=>validatedResult({analysisMode:'sampled-visual-frames'},'sampled-visual-authenticity'));
 assert.match(validatedResult({analysisMode:'supplied-frame-authenticity',authenticityReview:true,provenanceStatus:'not_checked',model:'test',outputText:'Inconclusive'},'supplied-frame-authenticity'),/Inconclusive/);
});
test('two separate staging entry points share the same server; viewing entry point invokes no AI script',async t=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 const viewer=await (await fetch(base+'/viewer.html')).text();assert.match(viewer,/public-player\.html/);assert.match(viewer,/reconstruction\.html/);assert.match(viewer,/watch-entry\.js/);assert.doesNotMatch(viewer,/app\.js|detector\.js/);
 const detector=await (await fetch(base+'/detector.html')).text();assert.match(detector,/Prepare 8 frames/);assert.match(detector,/Review with Gemini/);assert.match(detector,/detector\.js/);assert.match(detector,/has missed known AI-generated clips/);assert.match(detector,/Old or blurry video\? Be careful/);assert.match(detector,/Low resolution, old film, and compression/);assert.match(detector,/clean-looking result does not prove/);assert.match(detector,/Check the original before rebuilding/);
 const reconstruction=await (await fetch(base+'/reconstruction.js')).text();const detectorJS=await (await fetch(base+'/detector.js')).text();assert.match(reconstruction,/frame-core\.js/);assert.match(detectorJS,/frame-core\.js/);
});

test('shared fixture integrity rejects changed bytes before reconstruction or analysis',async t=>{
 const bytes=new TextEncoder().encode('abc');
 assert.equal(await verifySourceHash(bytes,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 await assert.rejects(verifySourceHash(bytes,'0'.repeat(64)),/publisher test file has changed/);
 await assert.rejects(verifySourceHash(new Uint8Array(),'0'.repeat(64)),/Invalid source integrity/);
 for(const f of Object.values(FIXTURES))assert.match(f.sha256,/^[a-f0-9]{64}$/);
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async()=>new Response(bytes,{headers:{'content-type':'video/mp4'}});
 await assert.rejects(fetchBounded(FIXTURES.boat),/publisher test file has changed/);
 await assert.rejects(fetchBounded({...FIXTURES.boat}),/verified publisher source/);
});

test('sample count is not full-video coverage and API result must match selected offsets',()=>{
 const prepared={sourceFrames:552,decoded:552,frames:nativeSampleIndices(FIXTURES.boat).map(frameIndex=>({frameIndex,timeSeconds:frameIndex/30,data:'sample'}))};
 assert.match(sampleCoverage(prepared),/8 of 552 decoded frames are selected \(1\.45%\)/);
 assert.match(sampleCoverage(prepared),/544 source frames are not selected/);
 assert.match(sampleCoverage(prepared),/116 after the last sample/);
 assert.throws(()=>sampleCoverage({...prepared,decoded:551}));
 assert.throws(()=>sampleCoverage({...prepared,frames:prepared.frames.map(()=>({frameIndex:0}))}));
 const valid={analysisMode:'supplied-frame-authenticity',authenticityReview:true,provenanceStatus:'not_checked',model:'test',outputText:'Inconclusive',frameEvidence:{frameCount:8,callerOffsetsSeconds:prepared.frames.map(x=>x.timeSeconds)}};
 assert.match(validatedFrameResult(valid,prepared),/Inconclusive/);
 for(const frameEvidence of [null,{frameCount:7,callerOffsetsSeconds:valid.frameEvidence.callerOffsetsSeconds},{frameCount:8,callerOffsetsSeconds:[0,1,2,3,4,5,6,7]}])assert.throws(()=>validatedFrameResult({...valid,frameEvidence},prepared),/scope does not match/);
});
