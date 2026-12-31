import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURES,nativeSampleIndices} from '../public/frame-core.js';
import {buildYoutubeScreening,buildFrameScreening,validatedResult} from '../public/detector.js';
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
 const viewer=await (await fetch(base+'/viewer.html')).text();assert.match(viewer,/public-player\.html/);assert.match(viewer,/reconstruction\.html/);assert.doesNotMatch(viewer,/<script/);
 const detector=await (await fetch(base+'/detector.html')).text();assert.match(detector,/Prepare 8 frames/);assert.match(detector,/Review with Gemini/);assert.match(detector,/detector\.js/);assert.match(detector,/has missed known AI-generated clips/);
 const reconstruction=await (await fetch(base+'/reconstruction.js')).text();const detectorJS=await (await fetch(base+'/detector.js')).text();assert.match(reconstruction,/frame-core\.js/);assert.match(detectorJS,/frame-core\.js/);
});
