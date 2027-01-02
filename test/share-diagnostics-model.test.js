import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCreatorShare} from '../social-creator-source.js';
import {analyzeFramesWithGemini} from '../server.js';
const tt='https://vm.tiktok.com/ZMfixture/';
const redirect=location=>new Response(null,{status:302,headers:{location}});
const cases=[
 ['HTTP 403',()=>new Response(null,{status:403}),/HTTP 403/],
 ['HTTP 405',()=>new Response(null,{status:405}),/HTTP 405/],
 ['missing destination',()=>new Response(null,{status:302}),/missing a destination/],
 ['cross-provider',()=>redirect('https://www.facebook.com/reel/123456789/?secret=synthetic-private-token'),/different provider/],
 ['network failure',()=>{throw new TypeError('synthetic-private-token');},/network error/],
 ['login destination',()=>redirect('https://www.tiktok.com/login?secret=synthetic-private-token'),/not an eligible public video/],
 ['non-video profile',()=>redirect('https://www.tiktok.com/@creator'),/not an eligible public video/],
 ['unknown media host',()=>redirect('https://unknown.example/clip.mp4?secret=synthetic-private-token'),/not an eligible public video/],
 ['loop',()=>redirect(tt),/redirect loop/],
];
for(const [name,response,expected] of cases)test('share diagnostic: '+name,async()=>{
 let calls=0;await assert.rejects(normalizeCreatorShare(tt,async(url,options)=>{
  calls++;assert.equal(url,tt);assert.equal(options.method,'HEAD');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual');return response();
 }),error=>{assert.match(error.message,expected);assert.doesNotMatch(error.message,/synthetic-private-token/);return true;});assert.equal(calls,1);
});
test('share diagnostic: hop cap and no fourth request',async()=>{
 let calls=0;await assert.rejects(normalizeCreatorShare(tt,async()=>redirect('https://vm.tiktok.com/ZMnext'+(++calls)+'/')),/redirect limit/);assert.equal(calls,3);
});
test('share diagnostic: valid explicit public redirect still works',async()=>{
 let calls=0;const result=await normalizeCreatorShare(tt,async()=>{calls++;return redirect('https://www.tiktok.com/@creator/video/1234567890123456789?secret=synthetic-private-token');});
 assert.deepEqual(result,{provider:'tiktok',sourceUrl:'https://www.tiktok.com/@creator/video/1234567890123456789'});assert.equal(calls,1);
});
const jpg=Buffer.from([255,216,255,217]).toString('base64');
test('general frame interpretation selects supported model and labels result honestly',async()=>{
 let calls=0;const result=await analyzeFramesWithGemini([{timeSeconds:0,data:jpg}],'test','','key',async(url,options)=>{
  calls++;assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');const body=JSON.parse(options.body);
  assert.equal(body.model,'gemini-3.5-flash-lite');assert.equal(body.store,false);assert.equal(body.generation_config.thinking_level,'minimal');assert.equal(body.generation_config.max_output_tokens,2000);assert.equal(body.input.filter(x=>x.type==='image').length,1);
  return {ok:true,status:200,json:async()=>({output_text:'Visible scene.'})};
 });
 assert.equal(calls,1);assert.equal(result.model,'gemini-3.5-flash-lite');assert.equal(result.outputText,'Visible scene.');
});
test('general frame interpretation never retries missing model or quota',async()=>{
 for(const status of [404,429]){let calls=0;await assert.rejects(analyzeFramesWithGemini([{timeSeconds:0,data:jpg}],'test','','key',async()=>{calls++;return {ok:false,status,json:async()=>({error:{message:'HTTP '+status}})};}),new RegExp('HTTP '+status));assert.equal(calls,1);}
});
