import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURES,wholeSourcePlan,approvedRebuildDestination} from '../public/frame-core.js';
import {wholeCoverage,reviewWholeSections} from '../public/detector.js';
import {rebuildDestination} from '../public/watch-entry.js';
function prep(fixture=FIXTURES.nasa){
 return {sourceFrames:fixture.frames,decoded:fixture.frames,sections:wholeSourcePlan(fixture).map(w=>({...w,frames:w.indices.map(frameIndex=>({frameIndex,timeSeconds:frameIndex*fixture.duration/fixture.frames,data:'test'}))}))};
}
const good=payload=>({analysisMode:'supplied-frame-authenticity',authenticityReview:true,provenanceStatus:'not_checked',model:'fixture',outputText:'No strong cues is not proof',frameEvidence:{frameCount:8,callerOffsetsSeconds:payload.frames.map(f=>f.timeSeconds)}});
test('three exact contiguous source sections with 24 distinct selected frame indices',()=>{
 for(const f of Object.values(FIXTURES)){
  const p=wholeSourcePlan(f);assert.equal(p[0].first,0);assert.equal(p[2].last,f.frames-1);
  assert.equal(p[1].first,p[0].last+1);assert.equal(p[2].first,p[1].last+1);
  assert.equal(new Set(p.flatMap(w=>w.indices)).size,24);
  for(const w of p){assert.equal(w.indices[0],w.first);assert.equal(w.indices.at(-1),w.last);assert.ok((w.last-w.first)*f.duration/f.frames<15);}
 }
 assert.throws(()=>wholeSourcePlan({...FIXTURES.nasa}));
});
test('coverage explicitly states unreviewed intervening frames and actual percent',()=>{
 assert.match(wholeCoverage(prep()),/24 of 365 decoded frames are selected \(6.58%\)/);
 assert.match(wholeCoverage(prep()),/341 intervening frames are NOT reviewed/);
 for(const f of Object.values(FIXTURES))assert.match(wholeCoverage(prep(f)),/beginning to end/);
});
test('reject partial decode, reordered sections, frame index holes and timestamp mismatch',()=>{
 for(const mutate of [p=>p.decoded--,p=>p.sections.reverse(),p=>p.sections[1].first++,p=>p.sections[0].frames[0].frameIndex++,p=>p.sections[1].frames[0].timeSeconds=0,p=>p.sections[0].frames[0].timeSeconds=-.5,p=>p.sections[2].frames.pop()]){
  const p=prep();mutate(p);assert.throws(()=>wholeCoverage(p));
 }
});
test('review sends exactly three sequential requests, eight samples each, without aggregate verdict',async()=>{
 let n=0,active=0,pauses=0;const p=prep();
 const report=await reviewWholeSections(p,async payload=>{assert.equal(active++,0);assert.equal(payload.frames.length,8);assert.equal(payload.frames[0].timeSeconds,p.sections[n++].frames[0].timeSeconds);active--;return good(payload);},()=>{},async()=>pauses++);
 assert.equal(n,3);assert.equal(pauses,2);assert.deepEqual(report.map(w=>w.status),['complete','complete','complete']);
});
test('capacity failure preserves completed sections and never automatically resubmits or sends later sections',async()=>{
 let n=0;const report=await reviewWholeSections(prep(),async payload=>{if(++n===2)throw Error('Provider high demand');return good(payload);},()=>{},async()=>{});
 assert.equal(n,2);assert.deepEqual(report.map(w=>w.status),['complete','failed','not_reviewed']);assert.match(report[1].error,/high demand/);
});
test('incorrect provider offsets stop the review without claiming missing sections were reviewed',async()=>{
 let n=0;const report=await reviewWholeSections(prep(),async payload=>{n++;return {...good(payload),frameEvidence:{frameCount:8,callerOffsetsSeconds:Array(8).fill(0)}};},()=>{},async()=>{});
 assert.equal(n,1);assert.deepEqual(report.map(w=>w.status),['failed','not_reviewed','not_reviewed']);
});
test('Option 2 routes exact verified publisher links to rebuild page, not the original watch page',()=>{
 for(const f of Object.values(FIXTURES))for(const url of [f.url,f.reference]){assert.equal(approvedRebuildDestination(url),'/reconstruction.html?source='+f.id);assert.equal(rebuildDestination(url),'/reconstruction.html?source='+f.id);}
});
test('Option 2 never extracts a social embed or accepts arbitrary URLs merely because public',()=>{
 for(const url of ['https://youtu.be/SHreSTkLR7E','https://www.facebook.com/video/123','https://evil.example/test.mp4',FIXTURES.nasa.url+'?other=1','javascript:alert(1)']){assert.equal(approvedRebuildDestination(url),null);assert.throws(()=>rebuildDestination(url),/not a verified downloadable source/);}
});
