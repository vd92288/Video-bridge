import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPublicEmbedJson,verifyPublicEmbed,MAX_PUBLIC_EMBED_JSON_BYTES} from '../public/public-embed.js';

const signal=()=>new AbortController().signal;
const encoder=new TextEncoder();
const cap=MAX_PUBLIC_EMBED_JSON_BYTES;
const fb='https://www.facebook.com/reel/1259297086299723/';
const ig='https://www.instagram.com/reel/DW6MVDDDbh1/';
function mockedStream(chunks,headers,options={}){
 let cancelled=false,reads=0,cursor=0;
 const body=new ReadableStream({
  pull(controller){reads++;if(cursor<chunks.length)controller.enqueue(chunks[cursor++]);else if(options.close!==false)controller.close();},
  cancel(){cancelled=true;}
 },{highWaterMark:0});
 return {response:new Response(body,{status:options.status||200,headers}),state:()=>({cancelled,reads})};
}

test('known Facebook and Instagram metadata accept normal JSON, but never return remote markup',async()=>{
 for(const [url,provider] of [[fb,'Facebook'],[ig,'Instagram']]){
  let calls=0;
  const out=await verifyPublicEmbed(url,async(endpoint,opts)=>{
   calls++;assert.equal(new URL(endpoint).origin,'https://graph.facebook.com');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
   return Response.json({provider_name:provider,html:'<iframe>publisher-provided markup</iframe>',private_extra:'ignored'});
  });
  assert.equal(out.eligibility,'embed_markup_available');assert.equal(out.sourceUrl,url);assert.equal(out.html,undefined);assert.equal(out.private_extra,undefined);assert.equal(calls,1);
 }
});
test('declared oversized response is cancelled before any body pull',async()=>{
 const f=mockedStream([encoder.encode('{}')],{'content-type':'application/json','content-length':String(cap+1)});
 await assert.rejects(readPublicEmbedJson(f.response,signal()),/too large/);
 assert.deepEqual(f.state(),{cancelled:true,reads:0});
});
test('unbounded streamed response stops on actual byte cap without reading following chunks',async()=>{
 const f=mockedStream([new Uint8Array(cap),new Uint8Array(1),new Uint8Array(100)],{'content-type':'application/json'},{close:false});
 await assert.rejects(readPublicEmbedJson(f.response,signal()),/too large/);
 assert.deepEqual(f.state(),{cancelled:true,reads:2});
});
test('small encoded/deceptive declared length does not waive post-decompression byte cap',async()=>{
 const f=mockedStream([new Uint8Array(cap+1)],{'content-type':'application/json','content-encoding':'gzip','content-length':'10'},{close:false});
 await assert.rejects(readPublicEmbedJson(f.response,signal()),/too large/);assert.equal(f.state().cancelled,true);
});
test('exact byte boundary is accepted, including incremental UTF-8 split across stream chunks',async()=>{
 const value=encoder.encode('{"test":"é"}');
 const rest=new Uint8Array(cap-value.length);rest.fill(32);
 const f=mockedStream([value.subarray(0,10),value.subarray(10),rest],{'content-type':'application/json; charset=utf-8','content-length':String(cap)});
 assert.deepEqual(await readPublicEmbedJson(f.response,signal()),{test:'é'});assert.equal(f.state().cancelled,false);
});
test('malformed JSON, invalid UTF-8 and missing body never produce eligibility',async()=>{
 for(const response of [new Response('<html>',{headers:{'content-type':'application/json'}}),new Response(new Uint8Array([0x22,0xff,0x22]),{headers:{'content-type':'application/json'}}),new Response(null,{headers:{'content-type':'application/json'}})]){
  await assert.rejects(readPublicEmbedJson(response,signal()),/Invalid public embed response/);
 }
});
test('non-JSON content type and malformed declared length are rejected before body reads',async()=>{
 for(const headers of [{'content-type':'text/html'},{'content-type':'application/json','content-length':'not numeric'}]){
  const f=mockedStream([encoder.encode('{}')],headers);
  await assert.rejects(readPublicEmbedJson(f.response,signal()),/Invalid public embed response/);assert.deepEqual(f.state(),{cancelled:true,reads:0});
 }
});
test('denied provider response is discarded without body read or retry, mismatched provider never allowed',async()=>{
 const f=mockedStream([encoder.encode('ignored')],{'content-type':'text/html'},{status:403});let calls=0;
 await assert.rejects(verifyPublicEmbed(fb,async()=>{calls++;return f.response;}),/HTTP 403/);assert.equal(calls,1);assert.deepEqual(f.state(),{cancelled:true,reads:0});
 await assert.rejects(verifyPublicEmbed(fb,async()=>Response.json({provider_name:'Instagram',html:'<div>unexpected</div>'})),/supported embed markup/);
});
