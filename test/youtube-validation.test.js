import test from 'node:test';
import assert from 'node:assert/strict';
import { validateYouTube, STAGING } from '../scripts/validate-youtube.mjs';
const revision = 'a'.repeat(40);
const url = 'https://www.youtube.com/watch?v=xyI59gYMNjs';
const health = {ok:true, revision, geminiConfigured:true, version:'1.5.4'};
const complete = {state:'complete',result:{sourceUrl:url,model:'test',analysisMode:'sampled-visual-frames',samplingFps:1,visualDetail:'standard',thinkingLevel:'minimal',outputText:'00:05: presenter\n07:15: closing'}};
function mock(responses) {
  let tick = 0; const calls = [];
  return {calls, dependencies:{
    now:()=>tick, wait:async n=>{tick+=n;}, maxWaitMs:12_000,
    fetchImpl:async (target,init)=>{
      assert.ok(target.startsWith(STAGING+'/'));
      calls.push([target,init.method || 'GET',init.body]);
      const item=responses.shift();
      if(item instanceof Error) throw item;
      return new Response(JSON.stringify(item), {status:200});
    }
  }};
}
test('single staging request records transport, elapsed, flags, and ungraded content', async ()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},{state:'pending'},complete]);
  const r=await validateYouTube({url,revision,durationSeconds:434.6},m.dependencies);
  assert.equal(r.transport,'complete');assert.equal(r.content,'ungraded');assert.equal(r.configurationMatched,true);
  assert.equal(r.elapsedSeconds,8);assert.equal(r.anchorsBeyondReference.length,1);
  assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});
test('revision mismatch makes no model request', async ()=>{
  const m=mock([{...health,revision:'b'.repeat(40)}]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'not_started');assert.equal(m.calls.length,1);
});
test('unknown submit outcome never starts a second request', async ()=>{
  const m=mock([health,new Error('connection lost')]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'unknown');assert.equal(m.calls.length,2);
});
test('pending job stops at bounded deadline, without resubmitting', async ()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},{state:'pending'},{state:'pending'}]);
  const r=await validateYouTube({url,revision},m.dependencies);
  assert.equal(r.transport,'unknown');assert.equal(r.elapsedSeconds,12);
  assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});
test('rejects Shorts before any network access',async()=>{
 const m=mock([]);
 await assert.rejects(validateYouTube({url:'https://www.youtube.com/shorts/xyI59gYMNjs',revision},m.dependencies),/ordinary/);
 assert.equal(m.calls.length,0);
});

test('high-detail probe requires a bounded reference duration', async () => {
 const m=mock([]);
 await assert.rejects(validateYouTube({url,revision,detail:'high',durationSeconds:121},m.dependencies),/at most 120/);
 assert.equal(m.calls.length,0);
});

test('2FPS probe requires bounded duration, standard resolution and exact numeric rate', async () => {
 const m=mock([]);
 for (const args of [{samplingFps:2},{samplingFps:2,durationSeconds:121},{samplingFps:2,durationSeconds:100,detail:'high'},{samplingFps:3}]) {
  await assert.rejects(validateYouTube({url,revision,...args},m.dependencies),/FPS/);
 }
 assert.equal(m.calls.length,0);
});
test('2FPS probe sends requested rate once, flags mismatched response configuration', async () => {
 const m=mock([health,{jobId:'x'.repeat(32)},complete]);
 const r=await validateYouTube({url,revision,samplingFps:2,durationSeconds:100},m.dependencies);
 const payload=JSON.parse(m.calls[1][2]);
 assert.equal(payload.samplingFps,2);assert.equal(payload.referenceDurationSeconds,100);
 assert.equal(r.transport,'complete');assert.equal(r.requestedSamplingFps,2);
 assert.equal(r.configurationMatched,false);
 assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});

test('low-thinking probe is bounded and records matched configuration',async()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,thinkingLevel:'low'}}]);
  const r=await validateYouTube({url,revision,durationSeconds:100,thinkingLevel:'low'},m.dependencies);
  assert.equal(JSON.parse(m.calls[1][2]).thinkingLevel,'low');
  assert.equal(r.thinkingLevel,'low');assert.equal(r.configurationMatched,true);
  assert.equal(m.calls.filter(c=>c[1]==='POST').length,1);
});
test('rejects invalid or unbounded thinking experiments before network access',async()=>{
  const m=mock([]);
  for(const args of [{thinkingLevel:'high'},{thinkingLevel:'low'},{thinkingLevel:'low',durationSeconds:121},{thinkingLevel:'low',durationSeconds:100,detail:'high'},{thinkingLevel:'low',durationSeconds:100,samplingFps:2}]) {
    await assert.rejects(validateYouTube({url,revision,...args},m.dependencies),/thinking/i);
  }
  assert.equal(m.calls.length,0);
});

test('evidence-window probe records distinct requested scope; does not create guessed anchors',async()=>{
  const evidenceWindow={startSeconds:25,endSeconds:30};
  const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-window',evidenceWindow}}]);
  const r=await validateYouTube({url,revision,durationSeconds:100,evidenceWindow},m.dependencies);
  assert.deepEqual(JSON.parse(m.calls[1][2]).evidenceWindow,evidenceWindow);
  assert.equal(r.configurationMatched,true);assert.deepEqual(r.anchors,[]);
  assert.equal(r.content,'ungraded');
});
test('wrong or missing returned window cannot be graded as a matched test',async()=>{
  const m=mock([health,{jobId:'x'.repeat(32)},complete]);
  const r=await validateYouTube({url,revision,durationSeconds:100,evidenceWindow:{startSeconds:25,endSeconds:30}},m.dependencies);
  assert.equal(r.configurationMatched,false);assert.deepEqual(r.anchors,[]);
});
test('window validation rejects missing duration, out-of-duration, or incompatible settings',async()=>{
  const m=mock([]);
  for(const args of [{evidenceWindow:{startSeconds:25,endSeconds:30}},{evidenceWindow:{startSeconds:25,endSeconds:30},durationSeconds:29},{evidenceWindow:{startSeconds:25,endSeconds:30},durationSeconds:100,detail:'high'},{evidenceWindow:{startSeconds:25,endSeconds:26},durationSeconds:100}]){
    await assert.rejects(validateYouTube({url,revision,...args},m.dependencies),/evidence window/i);
  }
  assert.equal(m.calls.length,0);
});

test('claim probe distinguishes model assessment from independent grading',async()=>{
  const evidenceWindow={startSeconds:25,endSeconds:30},evidenceClaim='Title card';
  const claimAssessment={assessment:'contradicted',observations:'Scene is water.',limitations:'Sampled only.'};
  const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-window',evidenceWindow,evidenceClaim,claimAssessment}}]);
  const r=await validateYouTube({url,revision,durationSeconds:100,evidenceWindow,evidenceClaim},m.dependencies);
  assert.equal(JSON.parse(m.calls[1][2]).evidenceClaim,evidenceClaim);
  assert.equal(r.configurationMatched,true);assert.equal(r.content,'ungraded');assert.deepEqual(r.anchors,[]);
  assert.deepEqual(r.claimAssessment,claimAssessment);
});
test('claim probe flags missing assessment and rejects claim without window',async()=>{
  const evidenceWindow={startSeconds:25,endSeconds:30},evidenceClaim='Title card';
  const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-window',evidenceWindow,evidenceClaim}}]);
  const r=await validateYouTube({url,revision,durationSeconds:100,evidenceWindow,evidenceClaim},m.dependencies);
  assert.equal(r.configurationMatched,false);
  const b=mock([]);
  await assert.rejects(validateYouTube({url,revision,evidenceClaim},b.dependencies),/Evidence claim/);assert.equal(b.calls.length,0);
});

test('segment probe verifies exact ranges and results without generating time links',async()=>{
 const evidenceWindows=[{segmentId:'segment-1',startSeconds:10,endSeconds:14},{segmentId:'segment-2',startSeconds:22,endSeconds:26}];
 const segmentCoverage={referenceDurationSeconds:100,requestedSeconds:8,requestedPercent:8,gaps:[{startSeconds:0,endSeconds:10},{startSeconds:14,endSeconds:22},{startSeconds:26,endSeconds:100}]};
 const segmentObservations=evidenceWindows.map((w,i)=>({...w,observations:'Scene '+i,limitations:'Sampled.'}));
 const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-segments',evidenceWindows,segmentObservations,segmentCoverage}}]);
 const r=await validateYouTube({url,revision,durationSeconds:100,evidenceWindows},m.dependencies);
 assert.equal(r.configurationMatched,true);assert.equal(r.content,'ungraded');assert.deepEqual(r.anchors,[]);
 const bad=mock([health,{jobId:'x'.repeat(32)},complete]);
 assert.equal((await validateYouTube({url,revision,durationSeconds:100,evidenceWindows},bad.dependencies)).configurationMatched,false);
});

test('authenticity probe records qualitative result as ungraded, no model links',async()=>{
 const authenticityAssessment={assessment:'inconclusive',modelAssessment:'inconclusive',visualSummary:'Image is blurry.',cues:[],limitations:'Sparse visual samples.'};
 const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-authenticity',authenticityReview:true,authenticityAssessment,provenanceStatus:'not_checked'}}]);
 const r=await validateYouTube({url,revision,durationSeconds:20,authenticityReview:true},m.dependencies);
 assert.equal(r.configurationMatched,true);assert.equal(r.content,'ungraded');assert.deepEqual(r.anchors,[]);
 assert.deepEqual(r.authenticityAssessment,authenticityAssessment);
 assert.equal(JSON.parse(m.calls[1][2]).authenticityReview,true);
});
test('authenticity probe rejects invalid or incompatible settings before calling server',async()=>{
 const m=mock([]);
 for(const args of [{durationSeconds:31,samplingFps:2},{durationSeconds:20,evidenceWindow:{startSeconds:0,endSeconds:4},evidenceClaim:'test claim'},{durationSeconds:121},{durationSeconds:20,detail:'high'},{}]){
   await assert.rejects(validateYouTube({url,revision,authenticityReview:true,...args},m.dependencies),/authenticity review/);
 }
 assert.equal(m.calls.length,0);
});

test('bounded authenticity window has an explicit scope and suppresses generated links',async()=>{
 const evidenceWindow={startSeconds:10,endSeconds:14};
 const authenticityAssessment={assessment:'inconclusive',modelAssessment:'inconclusive',visualSummary:'Image is blurry.',cues:[],limitations:'Sparse.'};
 const m=mock([health,{jobId:'x'.repeat(32)},{...complete,result:{...complete.result,analysisMode:'sampled-visual-authenticity',evidenceWindow,authenticityReview:true,authenticityAssessment,provenanceStatus:'not_checked'}}]);
 const r=await validateYouTube({url,revision,durationSeconds:180,authenticityReview:true,evidenceWindow},m.dependencies);
 assert.equal(r.configurationMatched,true);assert.deepEqual(r.anchors,[]);assert.equal(r.content,'ungraded');
 assert.deepEqual(JSON.parse(m.calls[1][2]).evidenceWindow,evidenceWindow);
});
