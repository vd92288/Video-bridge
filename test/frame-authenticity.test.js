import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeFrameAuthenticityWithGemini} from '../server.js';
const data=Buffer.from([255,216,255,217]).toString('base64');
const frames=[0,.25,.5,.75].map(timeSeconds=>({timeSeconds,data}));
const assessment={assessment:'no_strong_visual_cues',visualSummary:'Visible object',cues:[],limitations:'Four selected stills'};
const response=(status,data)=>({ok:status===200,status,json:async()=>data});
test('structured review sends only ordered images, fixed primary, no labels or original source',async()=>{
 const result=await analyzeFrameAuthenticityWithGemini(frames,'key',async(_,o)=>{
  const b=JSON.parse(o.body);assert.equal(b.model,'gemini-3.5-flash-lite');assert.equal(b.store,false);assert.equal(b.input.filter(x=>x.type==='image').length,4);assert.ok(b.input.every(x=>!('uri' in x)));assert.equal(b.response_format.mime_type,'application/json');const notes=b.input.filter(x=>x.type==='text').map(x=>x.text).join(' ');assert.match(notes,/old film grain/);assert.match(notes,/choose inconclusive even if the other sampled content looks coherent/);return response(200,{output_text:JSON.stringify(assessment)});
 });
 assert.equal(result.analysisMode,'supplied-frame-authenticity');assert.deepEqual(result.frameEvidence,{frameCount:4,callerOffsetsSeconds:[0,.25,.5,.75]});assert.equal(result.provenanceStatus,'not_checked');assert.match(result.outputText,/Supplied samples: 4 still images/);assert.doesNotMatch(result.outputText,/null FPS/);
});
test('invalid timestamp, scope, malformed JPEG and count fail before inference',async()=>{
 for(const f of [frames.slice(0,3),[...frames,{data,timeSeconds:16}],frames.map(x=>({...x,timeSeconds:0})),frames.map(x=>({...x,data:'AAAA'})),frames.map(x=>({...x,timeSeconds:String(x.timeSeconds)})),Array.from({length:17},(_,i)=>({data,timeSeconds:i/4}))])
  await assert.rejects(analyzeFrameAuthenticityWithGemini(f,'key',async()=>assert.fail('invalid frame reached provider')));
});
test('provider capacity is reported and never silently changes the model',async()=>{
 let n=0;await assert.rejects(analyzeFrameAuthenticityWithGemini(frames,'key',async()=>{n++;return response(503,{error:{message:'high demand'}})}),e=>e.statusCode===503);assert.equal(n,1);
});
test('invalid structured result does not become a verdict',async()=>{
 await assert.rejects(analyzeFrameAuthenticityWithGemini(frames,'key',async()=>response(200,{output_text:'definitely AI'})),/invalid visual authenticity assessment/);
});
