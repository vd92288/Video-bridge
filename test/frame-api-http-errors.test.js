import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {server} from '../server.js';
const baseFetch=globalThis.fetch;
const originalKey=process.env.GEMINI_API_KEY;
const frames=[{timeSeconds:0,data:Buffer.from([255,216,255,217]).toString('base64')}];
let endpoint;
before(async()=>{process.env.GEMINI_API_KEY='synthetic-test-key';await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));endpoint='http://127.0.0.1:'+server.address().port+'/api/analyze-frames';});
after(async()=>{globalThis.fetch=baseFetch;if(originalKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=originalKey;await new Promise(resolve=>server.close(resolve));});
for(const [name,upstream,detail,http] of [['capacity',503,'high demand',503],['quota',429,'quota exhausted',429]])test('actual local HTTP frame endpoint reports '+name+' status',async()=>{
 let calls=0;
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');calls++;
  assert.equal(JSON.parse(options.body).model,'gemini-3.5-flash-lite');
  return Response.json({error:{message:detail+' synthetic-private-token'}},{status:upstream});
 };
 try{
 const r=await baseFetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({frames})});
 assert.equal(r.status,http);const body=await r.json();assert.equal(typeof body.error,'string');assert.doesNotMatch(body.error,/synthetic-private-token/);assert.equal(calls,1);
 }finally{globalThis.fetch=baseFetch;}
});
