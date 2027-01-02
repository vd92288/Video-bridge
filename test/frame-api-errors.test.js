import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeFramesWithGemini} from '../server.js';
const frames=[{timeSeconds:0,data:Buffer.from([255,216,255,217]).toString('base64')}];
const cases=[
 ['capacity',503,'high demand',{status:503,pattern:/temporarily busy/i}],
 ['quota',429,'quota exceeded',{status:429,pattern:/rate limit|quota/i}],
 ['missing model',404,'model not found',{status:502,pattern:/model unavailable/i}],
 ['permission',403,'permission denied synthetic-private-token',{status:502,pattern:/access|configuration/i}],
 ['timeout',0,'timeout',{status:504,pattern:/timed out/i}],
 ['capacity with non-503 response',400,'model is currently experiencing high demand',{status:503,pattern:/temporarily busy/i}],
 ['non-JSON quota response',429,null,{status:429,pattern:/rate limit|quota/i}],
 ['non-JSON success response',200,null,{status:502,pattern:/unreadable/i}],
 ['invalid upstream request',400,'synthetic-private-token',{status:502,pattern:/rejected|could not/i}],
 ['transport error',0,'network',{status:502,pattern:/reach|connection/i}],
];
for(const [name,status,msg,expected] of cases)test('general frame API: '+name,async()=>{
 let calls=0;await assert.rejects(analyzeFramesWithGemini(frames,'test','','key',async()=>{
 calls++;
 if(status===0)throw msg==='timeout'?new DOMException('synthetic-private-token','TimeoutError'):new TypeError('synthetic-private-token');
 return {status,ok:status>=200&&status<300,json:async()=>{if(msg===null)throw SyntaxError('synthetic-private-token');return {error:{message:msg}};}};
 }),err=>{assert.equal(err.statusCode,expected.status);assert.match(err.message,expected.pattern);assert.doesNotMatch(err.message,/synthetic-private-token/);return true;});
 assert.equal(calls,1);
});
