import { test } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../server.js';

test('job API returns promptly, then exposes completion or honest failure without repeating requests', async t => {
  const realFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalRevision = process.env.RENDER_GIT_COMMIT;
  process.env.GEMINI_API_KEY = 'fake-test-key';
  process.env.RENDER_GIT_COMMIT = 'a'.repeat(40);
  let requests = 0, nextResponse;
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    requests++;
    return await nextResponse;
  };
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(async () => {
    globalThis.fetch=realFetch;
    if(originalKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=originalKey;
    if(originalRevision===undefined)delete process.env.RENDER_GIT_COMMIT;else process.env.RENDER_GIT_COMMIT=originalRevision;
    await new Promise(resolve=>server.close(resolve));
  });
  const base = 'http://127.0.0.1:'+server.address().port;
  const url = base+'/api/analyze-youtube/jobs';
  const post = (source,settings={}) => realFetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:source,...settings})});
  const health = await (await realFetch(base+'/api/health')).json();
  assert.equal(health.version,'1.5.13');
  assert.equal(health.revision,'a'.repeat(40));
  assert.ok(health.features.includes('youtube-analysis-jobs'));
  assert.ok(health.features.includes('youtube-sampled-visual-frames'));
  assert.equal((await post('https://example.com/video')).status,400);
  assert.equal(requests,0);
  assert.equal((await realFetch(url+'/not-a-valid-id')).status,404);

  let finish;
  nextResponse = new Promise(resolve => { finish=resolve; });
  const start = await post('https://youtu.be/jNQXAC9IVRw');
  assert.equal(start.status,202);
  const job = await start.json();
  assert.equal(job.state,'pending');
  assert.equal((await (await realFetch(url+'/'+job.jobId)).json()).state,'pending');
  assert.equal(requests,1);
  finish({ok:true,status:200,json:async()=>({output_text:'00:03: visible detail'})});
  await new Promise(resolve=>setImmediate(resolve));
  const complete = await (await realFetch(url+'/'+job.jobId)).json();
  assert.equal(complete.state,'complete');
  assert.equal(complete.result.outputText,'00:03: visible detail');
  assert.equal(complete.result.model,'gemini-3.5-flash-lite');
  assert.equal(complete.result.analysisMode,'sampled-visual-frames');
  assert.equal(complete.result.visualDetail,'standard');
  assert.equal(requests,1);

  nextResponse = Promise.resolve({ok:false,status:403,json:async()=>({error:{message:'Permission denied'}})});
  const errorJob = await (await post('https://youtu.be/jNQXAC9IVRw')).json();
  await new Promise(resolve=>setImmediate(resolve));
  const failed = await (await realFetch(url+'/'+errorJob.jobId)).json();
  assert.equal(failed.state,'failed');
  assert.match(failed.error,/Permission denied/);
  assert.equal(requests,2);
  // The endpoint limits the experiment before making the provider request.
  assert.equal((await post('https://youtu.be/jNQXAC9IVRw',{samplingFps:2})).status,400);
  assert.equal(requests,2);
  nextResponse=Promise.resolve({ok:true,status:200,json:async()=>({output_text:'00:04: visible detail'})});
  const motionJob=await (await post('https://youtu.be/jNQXAC9IVRw',{samplingFps:2,referenceDurationSeconds:100})).json();
  await new Promise(resolve=>setImmediate(resolve));
  const motion=await (await realFetch(url+'/'+motionJob.jobId)).json();
  assert.equal(motion.state,'complete');assert.equal(motion.result.samplingFps,2);
  assert.equal(requests,3);
  // Five POSTs have used the local limiter. Use a fake clock only in this
  // mock test to prove the next window resets, without changing runtime policy.
  assert.equal((await post('https://youtu.be/jNQXAC9IVRw',{thinkingLevel:'low'})).status,429);
  const realNow=Date.now;
  const timeMock=t.mock.method(Date,'now',()=>realNow()+61_000);
  assert.equal((await post('https://youtu.be/jNQXAC9IVRw',{thinkingLevel:'low'})).status,400);
  assert.equal(requests,3);
  const thoughtJob=await (await post('https://youtu.be/jNQXAC9IVRw',{thinkingLevel:'low',referenceDurationSeconds:100})).json();
  await new Promise(resolve=>setImmediate(resolve));
  const thought=await (await realFetch(url+'/'+thoughtJob.jobId)).json();
  assert.equal(thought.state,'complete');assert.equal(thought.result.thinkingLevel,'low');
  assert.equal(requests,4);
  assert.equal((await post('https://youtu.be/jNQXAC9IVRw',{evidenceWindow:{startSeconds:25,endSeconds:30},referenceDurationSeconds:29})).status,400);
  assert.equal(requests,4);
  const windowJob=await (await post('https://youtu.be/jNQXAC9IVRw',{evidenceWindow:{startSeconds:25,endSeconds:30},referenceDurationSeconds:100})).json();
  await new Promise(resolve=>setImmediate(resolve));
  const windowResult=await (await realFetch(url+'/'+windowJob.jobId)).json();
  assert.equal(windowResult.state,'complete');assert.equal(windowResult.result.analysisMode,'sampled-visual-window');
  assert.deepEqual(windowResult.result.evidenceWindow,{startSeconds:25,endSeconds:30});
  assert.equal(requests,5);
  assert.match(windowResult.result.outputText,/Audio and dialogue were not analyzed/);
  nextResponse=Promise.resolve({ok:true,status:200,json:async()=>({output_text:JSON.stringify({assessment:'inconclusive',observations:'Text is blurry.',limitations:'Only selected frames.'})})});
  const claimJob=await (await post('https://youtu.be/jNQXAC9IVRw',{evidenceWindow:{startSeconds:25,endSeconds:30},referenceDurationSeconds:100,evidenceClaim:'Title card'})).json();
  await new Promise(resolve=>setImmediate(resolve));
  const assessed=await (await realFetch(url+'/'+claimJob.jobId)).json();
  assert.equal(assessed.state,'complete');assert.equal(assessed.result.claimAssessment.assessment,'inconclusive');
  assert.equal(requests,6);
  timeMock.mock.restore();
  const page = await realFetch(base+'/');
  const markup=await page.text();
  assert.match(markup,/id="youtubeEvidenceLinks"/);
  assert.match(markup,/id="windowReviewForm"/);
  assert.match(markup,/id="windowReviewBtn"/);
  assert.match(markup,/id="windowReviewResult" hidden/);
  assert.match(markup,/Exact frame timing and model assessments are not independently verified/);
  assert.match(markup,/Audio and dialogue are not analyzed/);
  const helper = await realFetch(base+'/youtube-evidence.js');
  assert.equal(helper.status,200);
  assert.match(helper.headers.get('content-type'),/javascript/);
  const review = await realFetch(base+'/api/reviews',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    sourceUrl:'https://youtu.be/jNQXAC9IVRw',frames:[],analysisMode:'sampled-visual-frames',analysisText:'- **00:05:** <script>alert(1)</script>'
  })});
  assert.equal(review.status,201);
  const saved=await review.json();
  const rendered=await (await realFetch(base+saved.url)).text();
  assert.match(rendered,/youtube\.com\/watch\?v=jNQXAC9IVRw&amp;t=5s/);
  assert.match(rendered,/Check approximate times against the original video/);
  assert.match(rendered,/Audio and dialogue were not analyzed/);
  assert.match(rendered,/&lt;script&gt;alert/);
  assert.doesNotMatch(rendered,/<script>alert/);
});
