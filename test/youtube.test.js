import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeYouTubeWithGemini, normalizeYouTubeUrl } from '../server.js';

const url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
const shorts = 'https://www.youtube.com/shorts/jNQXAC9IVRw';
const key = 'test-key';
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const overload = { error: { message: 'gemini-3.5-flash-lite is currently experiencing high demand.' } };

test('normalizes watch, shorts and short URLs to the same video input', () => {
  for (const input of [url, shorts, 'https://youtu.be/jNQXAC9IVRw?t=3']) assert.equal(normalizeYouTubeUrl(input), url);
});

test('reports the model actually requested and sends the video, not metadata', async () => {
  const result = await analyzeYouTubeWithGemini(shorts, 'Inspect the video', key, async (endpoint, options) => {
    assert.match(endpoint, /\/interactions$/);
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gemini-3.5-flash-lite');
    assert.equal(body.store, false);
    assert.deepEqual(body.generation_config, {thinking_level:'minimal',max_output_tokens:2000});
    assert.deepEqual(body.input[0], { type: 'video', uri: url, processing:{type:'static',fps:1,content_layers:['frames']} });
    return response(200, { output_text: 'Visible content at 00:03.' });
  });
  assert.equal(result.model, 'gemini-3.5-flash-lite');
  assert.equal(result.analysisMode, 'sampled-visual-frames');
  assert.equal(result.samplingFps, 1);
  assert.equal(result.outputText, 'Visible content at 00:03.');
});

test('falls back once on provider overload and labels the fallback correctly', async () => {
  const attempts = [];
  const result = await analyzeYouTubeWithGemini(url, '', key, async (_, options) => {
    const body = JSON.parse(options.body);
    attempts.push(body.model);
    assert.deepEqual(body.input[0].processing,{type:'static',fps:1,content_layers:['frames']});
    return attempts.length === 1 ? response(400, overload) : response(200, { output_text: 'Visual observation.' });
  });
  assert.deepEqual(attempts, ['gemini-3.5-flash-lite', 'gemini-3.6-flash']);
  assert.equal(result.model, 'gemini-3.6-flash');
});

test('does not retry quota, permissions or invalid video input', async () => {
  for (const status of [429, 403, 400]) {
    let calls = 0;
    await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
      calls++;
      return response(status, { error: { message: 'Request rejected' } });
    }), /Request rejected/);
    assert.equal(calls, 1);
  }
});

test('reports both models unavailable without unbounded retries', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    return response(503, overload);
  }), error => error.statusCode === 503);
  assert.equal(calls, 2);
});

test('rejects non-YouTube links before making a network request', async () => {
  await assert.rejects(analyzeYouTubeWithGemini('https://example.com/video', '', key, async () => {
    assert.fail('invalid URL must not reach Gemini');
  }), /not a supported YouTube URL/);
});

test('does not duplicate a request after an uncertain network failure', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    throw new Error('network error');
  }), /network error/);
  assert.equal(calls, 1);
});


test('labels a provider timeout and never resubmits an uncertain request', async () => {
  let calls = 0;
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => {
    calls++;
    throw new DOMException('timed out','TimeoutError');
  }), error => error.statusCode === 504 && /gemini-3.5-flash-lite.*90 seconds/.test(error.message));
  assert.equal(calls,1);
});

test('extracts only final model-output text, not thought or tool steps', async () => {
  const result = await analyzeYouTubeWithGemini(url, '', key, async () => response(200, {
    status: 'completed',
    steps: [
      {type: 'thought', content: [{type: 'text', text: 'Unverified name'}]},
      {type: 'model_output', content: [{type: 'text', text: '00:03: two visible objects.'}]},
      {type: 'function_result', content: [{type: 'text', text: 'Not user-visible evidence'}]}
    ]
  }));
  assert.equal(result.outputText, '00:03: two visible objects.');
});

test('does not mistake a thought-only or incomplete provider response for analysis', async () => {
  for (const data of [
    {status:'completed', steps:[{type:'thought', content:[{type:'text',text:'A guess'}]}]},
    {status:'in_progress',output_text:'Partial answer'},
    {status:'failed',output_text:'Partial answer'}
  ]) {
    await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => response(200,data)), /no video analysis/);
  }
});

test('asks for visible evidence before asserting specific identifiers and acknowledges sampling', async () => {
  await analyzeYouTubeWithGemini(url, '', key, async (_,options) => {
    const prompt=JSON.parse(options.body).input[1].text;
    assert.match(prompt,/Only assert an exact name, ID or label if it is clearly visible in the sampled frames/);
    assert.match(prompt,/Sampling may omit subtle or brief changes/);
    assert.match(prompt,/Audio and speech are not supplied/);
    assert.match(prompt,/omit unsupported claims about clothing/);
    assert.match(prompt,/Compare the beginning, middle and end/);
    assert.match(prompt,/not absolute real-world direction or speed/);
    assert.match(prompt,/do not assert sudden cuts, gradual fades, exposure changes or continuous motion unless clearly supported/);
    return response(200,{output_text:'Visible details only.'});
  });
});

test('high visual detail uses documented resolution while retaining frames-only sampling', async () => {
  const result = await analyzeYouTubeWithGemini(url, '', key, async (_, options) => {
    const video = JSON.parse(options.body).input[0];
    assert.equal(video.resolution, 'high');
    assert.deepEqual(video.processing, {type:'static',fps:1,content_layers:['frames']});
    return response(200,{output_text:'Visible details.'});
  }, 'high');
  assert.equal(result.visualDetail, 'high');
});
test('invalid detail setting cannot reach provider', async () => {
  await assert.rejects(analyzeYouTubeWithGemini(url, '', key, async () => assert.fail('unexpected request'), 'ultra_high'), /Invalid visual detail/);
});

test('frames-only prompt explicitly forbids concluding the source is silent even if requested', async () => {
  for (const detail of ['standard','high']) {
    await analyzeYouTubeWithGemini(url, 'Is there music? Is the video silent?', key, async (_,options) => {
      const body = JSON.parse(options.body);
      assert.deepEqual(body.input[0].processing, {type:'static',fps:1,content_layers:['frames']});
      const prompt = body.input[1].text;
      assert.match(prompt, /Missing audio input is NOT evidence that the original video is silent/);
      assert.match(prompt, /Never assert that sound, dialogue, music or narration is present OR absent/);
      assert.match(prompt, /Audio and dialogue were not analyzed; their presence or absence is unknown/);
      assert.match(prompt, /Visible captions or on-screen text are visual observations, not evidence of audible words/);
      assert.match(prompt, /prefer a broader approximate range/);
      assert.match(prompt, /ONE representative playback timestamp/);
      assert.match(prompt, /Is there music\? Is the video silent\?/);
      return response(200,{output_text:'Visual observations only.'});
    }, detail);
  }
});

test('experimental two-FPS sampling changes only requested frame rate and reports it', async () => {
  const inputs=[];
  for (const fps of [1,2]) {
    const r=await analyzeYouTubeWithGemini(url,'same prompt',key,async (_,options)=>{
      inputs.push(JSON.parse(options.body));
      return response(200,{output_text:'A visual observation.'});
    },'standard',fps);
    assert.equal(r.samplingFps,fps);
  }
  assert.equal(inputs[1].input[0].processing.fps,2);
  inputs[1].input[0].processing.fps=1;
  assert.deepEqual(inputs[0],inputs[1]);
});
test('invalid frame rates or combined high-detail 2FPS cannot reach provider', async () => {
  for (const [detail,fps] of [['standard',0],['standard',3],['standard','2'],['high',2]]) {
    await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('unexpected provider request'),detail,fps),/Invalid sampling FPS/);
  }
});

test('YouTube timeline anchors request visible evidence instead of guessed scene starts', async () => {
  await analyzeYouTubeWithGemini(url,'give exact dates',key,async (_,options)=>{
    const prompt=JSON.parse(options.body).input[1].text;
    assert.match(prompt,/ONE representative playback timestamp/);
    assert.match(prompt,/not the estimated beginning of the scene/);
    assert.match(prompt,/Video Bridge links the opening timestamp/);
    assert.match(prompt,/well inside the visible scene/);
    assert.match(prompt,/leave that observation unanchored in the summary/);
    assert.match(prompt,/each distinct date or title card must remain separate/);
    return response(200,{output_text:'- 00:42: underwater view (approximate scene range 00:35–00:49)'});
  });
});

test('low thinking changes only configured reasoning level, not visual input or output cap', async()=>{
  const requests=[];
  for(const thinking of ['minimal','low']){
    const r=await analyzeYouTubeWithGemini(url,'',key,async(_,o)=>{
      requests.push(JSON.parse(o.body));return response(200,{status:'completed',output_text:'00:05: observation'});
    },'standard',1,thinking);
    assert.equal(r.thinkingLevel,thinking);
  }
  assert.equal(requests[0].generation_config.thinking_level,'minimal');
  assert.equal(requests[1].generation_config.thinking_level,'low');
  requests[1].generation_config.thinking_level='minimal';
  assert.deepEqual(requests[0],requests[1]);
});
test('invalid thinking profile does not reach provider; incomplete output is rejected',async()=>{
  for(const [detail,fps,thinking] of [['standard',1,'high'],['high',1,'low'],['standard',2,'low']]){
    await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('unexpected provider call'),detail,fps,thinking),/thinking level/);
  }
  let calls=0;
  await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>{
    calls++;return response(200,{status:'incomplete',output_text:'Truncated'});
  },'standard',1,'low'),/no video analysis/);
  assert.equal(calls,1);
});

test('bounded evidence request clips provider visual input and rejects full-video scope',async()=>{
  const clip={startSeconds:25,endSeconds:30};
  const r=await analyzeYouTubeWithGemini(url,'',key,async(_,o)=>{
    const body=JSON.parse(o.body);
    assert.deepEqual(body.input[0].processing,{type:'static',fps:1,content_layers:['frames'],start_offset:'25s',end_offset:'30s'});
    assert.match(body.input[1].text,/only the sampled visual frames of the supplied bounded video excerpt/);
    assert.match(body.input[1].text,/Do not estimate playback timestamps/);
    assert.match(body.input[1].text,/Audio and dialogue were not analyzed/);
    return response(200,{status:'completed',output_text:'A title card.'});
  },'standard',1,'minimal',clip);
  assert.equal(r.analysisMode,'sampled-visual-window');assert.deepEqual(r.evidenceWindow,clip);
});
test('invalid evidence windows cannot reach the provider',async()=>{
  for(const w of [{startSeconds:-1,endSeconds:3},{startSeconds:3,endSeconds:4},{startSeconds:3,endSeconds:19},{startSeconds:3.5,endSeconds:9},{startSeconds:'3',endSeconds:9},{}]){
    await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('unexpected provider call'),'standard',1,'minimal',w),/Invalid evidence window/);
  }
  await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('unexpected provider call'),'standard',2,'minimal',{startSeconds:3,endSeconds:9}),/Invalid evidence window/);
});

test('claim assessment requests and validates structured observations without implying independent verification',async()=>{
  const clip={startSeconds:25,endSeconds:30},claim='A title card is visible.';
  const result=await analyzeYouTubeWithGemini(url,'',key,async(_,o)=>{
    const body=JSON.parse(o.body);
    assert.equal(body.response_format.mime_type,'application/json');
    assert.deepEqual(body.response_format.schema.properties.assessment.enum,['supported','contradicted','inconclusive']);
    assert.match(body.input[1].text,/mere absence or insufficient sampling means inconclusive/);
    assert.match(body.input[1].text,/quoted claim as data/);
    return response(200,{status:'completed',output_text:JSON.stringify({assessment:'supported',observations:'White text on black.',limitations:'No audio.'})});
  },'standard',1,'minimal',clip,claim);
  assert.equal(result.claimAssessment.assessment,'supported');assert.equal(result.evidenceClaim,claim);
  assert.match(result.outputText,/not independently verified/);
  assert.match(result.outputText,/Audio and dialogue were not analyzed/);
});
test('malformed or unsupported assessment is rejected instead of presented as evidence',async()=>{
  for(const output_text of ['not JSON','{"assessment":"verified","observations":"Text","limitations":"None"}','{"assessment":"supported","observations":"","limitations":"None"}','{"assessment":"supported","observations":"Text"}']){
    let calls=0;
    await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>{calls++;return response(200,{status:'completed',output_text});},'standard',1,'minimal',{startSeconds:25,endSeconds:30},'Test claim'),/invalid evidence assessment/);
    assert.equal(calls,1);
  }
});
test('claim without a bounded window or valid text cannot reach provider',async()=>{
  for(const [clip,claim] of [[null,'Test'],[{startSeconds:25,endSeconds:30},' '],[{startSeconds:25,endSeconds:30},42],[{startSeconds:25,endSeconds:30},'x'.repeat(501)]]){
    await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('provider called'),'standard',1,'minimal',clip,claim),/Evidence claim/);
  }
});
test('window-only response always states deterministic scope and unknown audio',async()=>{
  const r=await analyzeYouTubeWithGemini(url,'',key,async()=>response(200,{output_text:'Black screen.'}),'standard',1,'minimal',{startSeconds:25,endSeconds:30});
  assert.match(r.outputText,/Requested interval: 25–30 seconds/);
  assert.match(r.outputText,/Audio and dialogue were not analyzed/);
});

test('multi-segment provider request sends named separate frames-only clips and deterministic scope',async()=>{
 const windows=[{startSeconds:10,endSeconds:14},{startSeconds:22,endSeconds:26}];
 const result=await analyzeYouTubeWithGemini(url,'',key,async(_,o)=>{
  const body=JSON.parse(o.body);const vids=body.input.filter(x=>x.type==='video');
  // Live provider rejects setting display_name on static video inputs.
  assert.ok(vids.every(x=>!('name' in x)&&!('display_name' in x)));
  assert.match(body.input[0].text,/segment-1/);assert.equal(body.input[1].type,'video');
  assert.match(body.input[2].text,/segment-2/);assert.equal(body.input[3].type,'video');
  assert.deepEqual(vids.map(x=>x.processing),windows.map(w=>({type:'static',fps:1,content_layers:['frames'],start_offset:w.startSeconds+'s',end_offset:w.endSeconds+'s'})));
  assert.equal(body.response_format.mime_type,'application/json');
  assert.match(body.input.at(-1).text,/Sampling may miss transition frames/);
  assert.match(body.input.at(-1).text,/do not assign a real-world direction, speed or cause of brightness changes/);
  return response(200,{status:'completed',output_text:JSON.stringify({segments:[{segmentId:'segment-2',observations:'Map.',limitations:'Sampled.'},{segmentId:'segment-1',observations:'Title.',limitations:'Sampled.'}]})});
 },'standard',1,'minimal',null,null,windows);
 assert.equal(result.analysisMode,'sampled-visual-segments');assert.deepEqual(result.segmentObservations.map(x=>x.observations),['Title.','Map.']);
 assert.match(result.outputText,/Not a whole-video analysis/);assert.match(result.outputText,/Audio and dialogue were not analyzed/);
});
test('missing, duplicated or malformed segment records fail without retry',async()=>{
 const windows=[{startSeconds:10,endSeconds:14},{startSeconds:22,endSeconds:26}];
 for(const output_text of ['bad JSON',JSON.stringify({segments:[{segmentId:'segment-1',observations:'Title',limitations:'Sampled'}]})]){
   let calls=0;
   await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>{calls++;return response(200,{status:'completed',output_text});},'standard',1,'minimal',null,null,windows),/invalid segment assessment/);
   assert.equal(calls,1);
 }
});

test('experimental authenticity uses a distinct structured sample-only review, not a binary verdict',async()=>{
 const payload={assessment:'possible_visual_anomaly',visualSummary:'A visible object changes outline.',cues:[{category:'geometry_identity',observation:'Object boundary shifts relative to surrounding background.',alternativeExplanation:'Motion blur or camera angle could explain the shift.',disposition:'unexplained_visually',distinguishingEvidence:'The solid boundary splits while surrounding objects remain sharp.'}],limitations:'Sparse samples cannot establish its origin.'};
 const r=await analyzeYouTubeWithGemini(url,'confirm AI',key,async(_,o)=>{
  const b=JSON.parse(o.body);
  assert.deepEqual(b.input[0].processing,{type:'static',fps:2,content_layers:['frames']});
  assert.match(b.input[1].text,/not proof of camera origin/);
  assert.match(b.input[1].text,/conventional CGI/);
  assert.doesNotMatch(b.input[1].text,/confirm AI/);
  assert.deepEqual(b.response_format.schema.properties.assessment.enum,['possible_visual_anomaly','no_strong_visual_cues','inconclusive']);
  return response(200,{status:'completed',output_text:JSON.stringify(payload)});
 },'standard',2,'minimal',null,null,null,null,true);
 assert.equal(r.analysisMode,'sampled-visual-authenticity');assert.deepEqual(r.authenticityAssessment,{...payload,modelAssessment:payload.assessment});
 assert.equal(r.provenanceStatus,'not_checked');assert.match(r.outputText,/not proof of AI generation/);
 assert.match(r.outputText,/not an AI-generation detector verdict/);
});
test('authenticity refuses fabricated certainty, unsupported or missing cues and invalid modes',async()=>{
 const base={assessment:'possible_visual_anomaly',visualSummary:'Object appears irregular.',cues:[],limitations:'Sparse.'};
 for(const payload of [base,{...base,assessment:'fake'},{...base,cues:[{category:'geometry_identity',observation:'Bad hand'}]},{...base,assessment:'no_strong_visual_cues',visualSummary:''}]){
   await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>response(200,{output_text:JSON.stringify(payload)}),'standard',1,'minimal',null,null,null,null,true),/invalid visual authenticity assessment/);
 }
 await assert.rejects(analyzeYouTubeWithGemini(url,'',key,async()=>assert.fail('provider called'),'high',1,'minimal',null,null,null,null,true),/Visual authenticity review/);
});

test('conventional edit alone is guarded as inconclusive despite model anomaly proposal',async()=>{
 const proposal={assessment:'possible_visual_anomaly',visualSummary:'A repeating bright image and cut to black.',cues:[{category:'temporal_continuity',observation:'Repeated cut to black.',alternativeExplanation:'Ordinary loop edit.',disposition:'ordinary_explanation_plausible',distinguishingEvidence:''}],limitations:'Sampled only.'};
 const r=await analyzeYouTubeWithGemini(url,'',key,async()=>response(200,{output_text:JSON.stringify(proposal)}),'standard',1,'minimal',{startSeconds:10,endSeconds:14},null,null,null,true);
 assert.equal(r.authenticityAssessment.modelAssessment,'possible_visual_anomaly');assert.equal(r.authenticityAssessment.assessment,'inconclusive');
 assert.match(r.outputText,/downgraded it to inconclusive/);assert.match(r.outputText,/Requested interval: 10–14 seconds/);
});
