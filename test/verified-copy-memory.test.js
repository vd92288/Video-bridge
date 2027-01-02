import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readVerifiedCopy} from '../public/verified-copy.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
function reply(chunks,{size=chunks.reduce((n,c)=>n+c.length,0),hash=sha(Buffer.concat(chunks.map(c=>Buffer.from(c)))),mime='video/mp4',failure=false,open=false}={}){
 let pos=0,cancelled=false;const body=new ReadableStream({pull(controller){if(pos<chunks.length)controller.enqueue(chunks[pos++]);else if(failure)controller.error(Error('network lost'));else if(!open)controller.close();},cancel(){cancelled=true;}},{highWaterMark:0});
 return {r:new Response(body,{headers:{'content-type':mime,'content-length':String(size),'x-video-sha256':hash}}),cancelled:()=>cancelled};
}
test('many unequal chunk boundaries preserve exact bytes and release stream reader',async()=>{
 const source=Buffer.alloc(1_000_037);for(let i=0;i<source.length;i++)source[i]=i%251;
 const chunks=[];for(let i=0;i<source.length;){const n=Math.min(1+(i%8191),source.length-i);chunks.push(source.subarray(i,i+n));i+=n;}
 const {r}=reply(chunks);const copy=await readVerifiedCopy(r);assert.deepEqual(Buffer.from(copy.bytes),source);assert.equal(copy.sha,sha(source));assert.equal(r.body.locked,false);
});
test('max allowed 15MB payload retains exact bytes in one destination buffer',async()=>{
 const source=Buffer.alloc(15_000_000,31);const chunks=[];for(let i=0;i<source.length;i+=65536)chunks.push(source.subarray(i,i+65536));const {r}=reply(chunks);const copy=await readVerifiedCopy(r);assert.equal(copy.bytes.byteLength,15_000_000);assert.deepEqual(Buffer.from(copy.bytes),source);assert.equal(copy.sha,sha(source));
});
test('unexpected extra byte cancels stream and produces no file',async()=>{const {r,cancelled}=reply([Buffer.from([1,2]),Buffer.from([3])],{size:2,open:true});await assert.rejects(readVerifiedCopy(r),/exceeded verified length/);assert.equal(cancelled(),true);assert.equal(r.body.locked,false);});
test('missing final byte refuses partial output and releases reader',async()=>{const {r}=reply([Buffer.from([1,2])],{size:3});await assert.rejects(readVerifiedCopy(r),/Incomplete verified copy/);assert.equal(r.body.locked,false);});
test('abrupt network failure refuses partial output and releases reader',async()=>{const {r}=reply([Buffer.from([1,2])],{size:3,failure:true});await assert.rejects(readVerifiedCopy(r),/network lost/);assert.equal(r.body.locked,false);});
test('wrong verified hash still rejects same-length altered bytes',async()=>{const {r}=reply([Buffer.from([1,2,3])],{hash:sha(Buffer.from([3,2,1]))});await assert.rejects(readVerifiedCopy(r),/publisher test file has changed/i);assert.equal(r.body.locked,false);});
test('invalid response cap rejects without allocating or reading stream',async()=>{const {r}=reply([Buffer.from([1])],{size:15_000_001});await assert.rejects(readVerifiedCopy(r),/Invalid copy size/);assert.equal(r.body.locked,false);});
test('WebM path remains byte-identical and MIME-specific',async()=>{const {r}=reply([Buffer.from([1]),Buffer.from([2,3])],{mime:'video/webm'});const copy=await readVerifiedCopy(r,'video/webm');assert.deepEqual([...copy.bytes],[1,2,3]);assert.equal(r.body.locked,false);});
