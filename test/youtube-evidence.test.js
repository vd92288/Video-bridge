import {test} from 'node:test';
import assert from 'node:assert/strict';
import {youtubeEvidenceLinks,parseViewerTime,buildEvidenceWindowRequest,requestedWindowLink,validateSegmentWindows,normalizeSegmentObservations,planSegmentWindows,segmentRequestCoverage,buildPlannedSegmentRequest,segmentReviewViewModel,recordedSegmentExample} from '../public/youtube-evidence.js';
const url='https://www.youtube.com/watch?v=-lmhapQ0Glk';
test('builds click-to-verify links from timeline start times without copying model URLs',()=>{
  const text='Summary was at 12:37.\n- **00:05 - 00:20:** ice\n- **00:31:** title\n1. 1:10 — walking\n- **1:10:** duplicate\n- [01:30] credits\n- 01:99 bogus\n- 00:07:88 invalid\n- [link](https://evil.example/00:02)';
  const links=youtubeEvidenceLinks(url,text);
  assert.deepEqual(links.map(l=>l.seconds),[5,31,70,90]);
  assert.equal(links[0].url,url+'&t=5s');
  for(const link of links)assert.equal(new URL(link.url).origin,'https://www.youtube.com');
});
test('rejects spoofed, malformed and noncanonical source links',()=>{
  for(const bad of ['https://youtube.com.evil.test/watch?v=-lmhapQ0Glk','https://www.youtube.com@evil.test/watch?v=-lmhapQ0Glk','https://www.youtube.com/watch?v=bad','https://www.youtube.com/shorts/-lmhapQ0Glk','javascript:alert(1)',null]){
    assert.deepEqual(youtubeEvidenceLinks(bad,'- 00:05: text'),[]);
  }
});
test('limits excessive timestamps and accepts hour-form playback time',()=>{
  const text=['- 1:02:03: observation',...Array.from({length:25},(_,i)=>'- 00:'+String(i).padStart(2,'0')+': detail')].join('\n');
  const links=youtubeEvidenceLinks(url,text);assert.equal(links.length,20);assert.equal(links[0].seconds,3723);
});

test('links the representative observation time, not its approximate scene boundary',()=>{
  const text='- **00:42:** underwater view (approximate scene range 00:35–00:49)\n- **00:26:** title card (approximate scene range 00:23–00:31)';
  const links=youtubeEvidenceLinks(url,text);
  assert.deepEqual(links.map(l=>l.seconds),[42,26]);
  assert.equal(links[0].url,url+'&t=42s');
});

test('viewer times accept whole seconds and mm:ss/h:mm:ss without ambiguity',()=>{
  assert.equal(parseViewerTime('26'),26);assert.equal(parseViewerTime('0:26'),26);assert.equal(parseViewerTime('1:02:03'),3723);
  for(const bad of ['',null,'-1','0:60','1:70:05','2.5','10e2','12:00:01'])assert.equal(parseViewerTime(bad),null);
});
test('viewer window builds a bounded claim request and rejects invalid inputs',()=>{
  const p=buildEvidenceWindowRequest(url,'0:26','29','1:43',' title card ');
  assert.deepEqual(p.evidenceWindow,{startSeconds:26,endSeconds:29});assert.equal(p.referenceDurationSeconds,103);assert.equal(p.evidenceClaim,'title card');assert.equal(buildEvidenceWindowRequest('https://youtu.be/-lmhapQ0Glk?t=5','26','29','103').url,url);
  for(const args of [[url,'26','27','103'],[url,'26','50','103'],[url,'26','29','28'],['https://youtube.com.evil.test/watch?v=-lmhapQ0Glk','26','29','103'],[url,'26','29','103','x'.repeat(501)],['https://www.youtube.com/shorts/-lmhapQ0Glk','26','29','103']]){
    assert.throws(()=>buildEvidenceWindowRequest(...args));
  }
});
test('requested moment link uses the viewer time and canonical returned source',()=>{
  assert.equal(requestedWindowLink(url,26),url+'&t=26s');
  assert.equal(requestedWindowLink('https://evil.test/',26),null);assert.equal(requestedWindowLink(url,-1),null);
});

test('segment validation requires ordered bounded nonoverlapping windows',()=>{
 const w=validateSegmentWindows([{startSeconds:1,endSeconds:5},{startSeconds:8,endSeconds:12}],20);
 assert.deepEqual(w.map(x=>x.segmentId),['segment-1','segment-2']);
 for(const bad of [[],[{startSeconds:0,endSeconds:5}],[{startSeconds:0,endSeconds:16},{startSeconds:20,endSeconds:24}],[{startSeconds:5,endSeconds:9},{startSeconds:8,endSeconds:10}],[{startSeconds:0,endSeconds:4},{startSeconds:18,endSeconds:22}]])assert.throws(()=>validateSegmentWindows(bad,20));
});
test('segment observations map only to known ids exactly once',()=>{
 const w=validateSegmentWindows([{startSeconds:1,endSeconds:5},{startSeconds:8,endSeconds:12}],20);
 const a={segmentId:'segment-1',observations:'Title.',limitations:'Sampled.'},b={segmentId:'segment-2',observations:'Map.',limitations:'Sampled.'};
 assert.deepEqual(normalizeSegmentObservations(w,[b,a]).map(x=>x.observations),['Title.','Map.']);
 for(const rows of [[a],[a,a],[a,{...b,segmentId:'other'}],[a,{...b,limitations:''}]])assert.throws(()=>normalizeSegmentObservations(w,rows));
});

test('planned segments are deterministic and fully cover integer durations up to 60s, beyond that show gaps',()=>{
 for(let n=4;n<=120;n++){
  const windows=planSegmentWindows(n);
  assert.deepEqual(windows,planSegmentWindows(n));
  const coverage=segmentRequestCoverage(windows,n);
  assert.equal(coverage.requestedSeconds,Math.min(n,60));assert.equal(coverage.gaps.length===0,n<=60);
  assert.equal(coverage.requestedSeconds+coverage.gaps.reduce((sum,g)=>sum+g.endSeconds-g.startSeconds,0),n);
 }
});
test('fractional tails and skipped ranges remain explicit, invalid durations rejected',()=>{
 const w=planSegmentWindows(17.65),c=segmentRequestCoverage(w,17.65);
 assert.equal(c.requestedSeconds,17);assert.equal(c.requestedPercent,96.3);
 assert.deepEqual(c.gaps,[{startSeconds:17,endSeconds:17.65}]);
 const x=segmentRequestCoverage([{startSeconds:10,endSeconds:14},{startSeconds:22,endSeconds:26}],72.12);
 assert.deepEqual(x.gaps,[{startSeconds:0,endSeconds:10},{startSeconds:14,endSeconds:22},{startSeconds:26,endSeconds:72.12}]);
 for(const invalid of [null,NaN,3.99,120.1,'80'])assert.throws(()=>planSegmentWindows(invalid));
});

test('planned visual UI model constructs canonical source links and rejects mismatched evidence',()=>{
 const p=buildPlannedSegmentRequest('https://youtu.be/-lmhapQ0Glk?t=7','1:33');
 assert.equal(p.url,url);assert.equal(p.evidenceWindows.length,4);
 const coverage=segmentRequestCoverage(p.evidenceWindows,p.referenceDurationSeconds),result={analysisMode:'sampled-visual-segments',sourceUrl:p.url,samplingFps:1,visualDetail:'standard',thinkingLevel:'minimal',evidenceWindows:p.evidenceWindows,segmentCoverage:coverage,segmentObservations:p.evidenceWindows.map(w=>({...w,observations:'Visible object',limitations:'Sampled only'}))};
 const view=segmentReviewViewModel(p,result);assert.equal(view.coverage.requestedSeconds,60);
 assert.equal(view.segments[0].sourceLink,url+'&t=0s');assert.equal(view.segments[3].sourceLink,url+'&t=78s');
 assert.throws(()=>segmentReviewViewModel(p,{...result,sourceUrl:'https://www.youtube.com/watch?v=Z72Sji4sykE'}));
 assert.throws(()=>segmentReviewViewModel(p,{...result,segmentCoverage:{...coverage,requestedSeconds:93}}));
 assert.throws(()=>segmentReviewViewModel(p,{...result,segmentObservations:result.segmentObservations.slice(0,2)}));
 assert.throws(()=>buildPlannedSegmentRequest(url,'2:01'));
});

test('recorded example is valid and exposes actual requested coverage without inference',()=>{
 const example=recordedSegmentExample(),view=segmentReviewViewModel(example.payload,example.result);
 assert.equal(example.elapsedSeconds,5.38);assert.equal(view.segments.length,4);assert.equal(view.coverage.requestedSeconds,17);assert.equal(view.coverage.referenceDurationSeconds,102.84);assert.equal(view.segments[0].sourceLink,url+'&t=19s');
});
