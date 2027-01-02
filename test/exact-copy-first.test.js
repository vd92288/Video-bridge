import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ORIGINALS,FIXTURES,pickOriginal,pickFixture,approvedOriginalDestination,approvedRebuildDestination,fetchOriginalBounded,validateSource} from '../public/frame-core.js?v=1.5.102';
import {exactCopyDestination,rebuildDestination,watchDestination} from '../public/watch-entry.js';
import {publisherVideoError} from '../server.js';
test('original registry and encoder registry are intentionally distinct',()=>{
 assert.equal(Object.keys(ORIGINALS).length,4);assert.equal(Object.keys(FIXTURES).length,2);
 for(const id of ['aurora','jets']){const f=pickOriginal(id);assert.ok(f);assert.equal(pickFixture(id),null);assert.match(f.sha256,/^[0-9a-f]{64}$/);assert.ok(f.bytes>0&&f.bytes<=15_000_000);assert.ok(f.credit);}
});
test('all four exact publisher URLs and pages route to unchanged original copy',()=>{
 for(const f of Object.values(ORIGINALS))for(const link of [f.url,f.reference]){
  assert.equal(approvedOriginalDestination(link),'/original-player.html?source='+f.id);
  assert.equal(exactCopyDestination(link),'/original-player.html?source='+f.id);
  assert.equal(watchDestination(link),'/original-player.html?source='+f.id);
 }
});
test('new exact-only originals do not pass through the re-encoder',()=>{
 for(const id of ['aurora','jets']){const f=ORIGINALS[id];assert.equal(approvedRebuildDestination(f.url),null);assert.throws(()=>rebuildDestination(f.reference),/Save exact original/);}
});
test('exact copy rejects arbitrary, altered, credential or social links',()=>{
 for(const u of ['https://youtube.com/watch?v=jNQXAC9IVRw',ORIGINALS.aurora.url+'?v=1','https://example.test/video.mp4','javascript:alert(1)'])assert.throws(()=>exactCopyDestination(u),/not a verified downloadable source/);
});
test('known original metadata check honors native dimensions and duration',()=>{
 for(const f of Object.values(ORIGINALS)){assert.doesNotThrow(()=>validateSource({duration:f.duration,videoWidth:f.width,videoHeight:f.height},f));assert.throws(()=>validateSource({duration:f.duration,videoWidth:f.width+1,videoHeight:f.height},f));}
});
test('publisher throttling remains 429 and only valid retry-after headers are accepted',()=>{
 for(const h of ['60','Thu, 31 Dec 2026 20:59:00 GMT']){const e=publisherVideoError(429,h);assert.equal(e.statusCode,429);assert.equal(e.retryAfter,h);assert.match(e.message,/limiting/);}
 for(const h of ['bogus','60\r\nX-Injected: 1','-1','123456789000'])assert.equal(publisherVideoError(429,h).retryAfter,undefined);
 assert.equal(publisherVideoError(403,'60').statusCode,undefined);
});
test('exact source fetch does not retry or offer a partial copy after publisher 429',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response('rate limited',{status:429,headers:{'retry-after':'60'}});};
 await assert.rejects(fetchOriginalBounded(ORIGINALS.aurora),/limiting requests/);assert.equal(calls,1);
 await assert.rejects(fetchOriginalBounded({...ORIGINALS.aurora}),/verified publisher source/);assert.equal(calls,1);
});

test('known publisher landing-page slash and fragment variants are accepted without changing fixed media',()=>{for(const f of Object.values(ORIGINALS))for(const u of [f.reference.replace(/\/$/,''),f.reference.replace(/\/$/,'')+'/#section',f.reference+'#download'])assert.equal(exactCopyDestination(u),'/original-player.html?source='+f.id);assert.throws(()=>exactCopyDestination(ORIGINALS.jets.url+'#download'));assert.throws(()=>exactCopyDestination(ORIGINALS.jets.reference+'?x=1'));});
