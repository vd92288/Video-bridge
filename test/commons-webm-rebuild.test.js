import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import * as lib from '../public/mediabunny-1.66.8.js';
import {rebuildSource,rebuildEligibilityHint,inspectRebuildSource,fetchRebuildSource,rebuildBytes} from '../public/rebuild-link.js';
import {readWebmTimeline,compareWebmPackets} from '../public/webm-timing.js';
import {DEMO_BASE64,DEMO_SHA256} from '../public/webm-demo-fixture.js';
import {assertSilentWebm} from '../commons-original.js';
const bytes=Buffer.from(DEMO_BASE64,'base64'),sha1=createHash('sha1').update(bytes).digest('hex');
const page='https://commons.wikimedia.org/wiki/File:Creator_test.webm';
const headers={'content-type':'video/webm','content-length':String(bytes.length),'x-video-sha256':DEMO_SHA256,'x-publisher-sha1':sha1,'x-video-credit':'Test creator','x-video-license':'CC0 1.0'};
const goodInfo={commons:true,kind:'commons-verified'};
function mockResponse(extra={}){return new Response(bytes,{headers:{...headers,...extra}});}
async function withFetch(fn,cb){const old=globalThis.fetch;try{globalThis.fetch=fn;return await cb();}finally{globalThis.fetch=old;}}
test('fixed demo hash, bounded silent WebM container and independent 36-frame timing',()=>{
 assert.equal(createHash('sha256').update(bytes).digest('hex'),DEMO_SHA256);assertSilentWebm(bytes,{full:true});const m=readWebmTimeline(bytes);assert.equal(m.times.length,36);assert.equal(m.seconds,3.6);assert.equal(m.width,600);assert.equal(m.height,600);for(let i=0;i<36;i++){assert.equal(m.times[i].time,i/10);assert.equal(m.times[i].duration,.1);}
});
test('Commons input selection is format only, no request before verified source fetch',async()=>{
 await withFetch(()=>assert.fail('No external calls on selection'),async()=>{assert.equal(rebuildSource(page).commons,page);assert.match(rebuildEligibilityHint(page),/CC0/);assert.deepEqual(await inspectRebuildSource(page),goodInfo);});
});
test('Unselected or malformed Commons source never reaches the network',async()=>{
 await withFetch(()=>assert.fail('No external request'),async()=>{await assert.rejects(fetchRebuildSource(page),/not selected/);await assert.rejects(fetchRebuildSource(page,null,'unexpected',goodInfo));await assert.rejects(inspectRebuildSource('https://upload.wikimedia.org/example.webm'));await assert.rejects(inspectRebuildSource(page+'?query=bad'));});
});
test('Commons source uses existing strict endpoint and returns checked creator/credit',async()=>{
 let calls=0;await withFetch(async(url,opts)=>{calls++;assert.equal(url,'/api/commons-original?'+new URLSearchParams({source:page}));assert.equal(opts.cache,'no-store');return mockResponse();},async()=>{const r=await fetchRebuildSource(page,null,'',goodInfo);assert.equal(r.kind,'commons-verified');assert.equal(r.publisher.credit,'Test creator');assert.equal(r.publisher.page,page);assert.equal(r.publisher.policy,'https://creativecommons.org/publicdomain/zero/1.0/');assert.equal(r.bytes.length,bytes.length);assert.equal(r.sha,DEMO_SHA256);assert.equal(calls,1);});
});
test('Commons SHA-1 mismatch rejects even if transfer SHA-256 is valid',async()=>await withFetch(async()=>mockResponse({'x-publisher-sha1':'0'.repeat(40)}),async()=>await assert.rejects(fetchRebuildSource(page,null,'',goodInfo),/checksum mismatch/i)));
test('Commons SHA-256 mismatch rejects even if published SHA-1 is valid',async()=>await withFetch(async()=>mockResponse({'x-video-sha256':'0'.repeat(64)}),async()=>await assert.rejects(fetchRebuildSource(page,null,'',goodInfo),/check|mismatch|changed/i)));
test('Commons credit and strict creator CC0 gate remain mandatory',async()=>{
 for(const extra of [{'x-video-credit':''},{'x-video-license':'Public domain'},{'x-video-license':'CC BY 4.0'}])await withFetch(async()=>mockResponse(extra),async()=>await assert.rejects(fetchRebuildSource(page,null,'',goodInfo),/credit or permission/i));
});
test('Rate-limited Commons source is not automatically retried',async()=>{
 let calls=0;await withFetch(async()=>{calls++;return Response.json({error:'Publisher rate limited.'},{status:429,headers:{'Retry-After':'60'}})},async()=>await assert.rejects(fetchRebuildSource(page,null,'',goodInfo),/rate limited/));assert.equal(calls,1);
});
test('Unverified WebM still fails default MP4-only path',async()=>await assert.rejects(rebuildBytes(bytes,lib,{},new AbortController().signal,()=>{}),/unsupported or unrecognizable format/));
test('Explicit verified fixed WebM source reaches encoder preflight without changing frame geometry or rate',async()=>{
 class ProbeInput extends lib.Input{async getVideoTracks(){const tracks=await super.getVideoTracks();for(const t of tracks)t.canDecode=async()=>true;return tracks;}}
 let reached=false;const mocked={...lib,Input:ProbeInput,canEncodeVideo:async(_,o)=>{reached=true;assert.equal(o.width,600);assert.equal(o.height,600);assert.ok(Math.abs(o.frameRate-10)<1e-7);throw Error('Stopped at encoder preflight');}};
 await assert.rejects(rebuildBytes(bytes,mocked,{},new AbortController().signal,()=>{},null,30,'webm'),/Stopped at encoder preflight/);assert.equal(reached,true);
});
test('Actual WebM container presentation is cross-checked against demuxed packets',async()=>{
 const m=readWebmTimeline(bytes);const input=new lib.Input({source:new lib.BufferSource(bytes),formats:[lib.WEBM]});try{const tracks=await input.getVideoTracks();assert.equal(tracks.length,1);assert.equal((await input.getAudioTracks()).length,0);const a=[];for await(const p of new lib.EncodedPacketSink(tracks[0]).packets())a.push({time:p.timestamp,duration:p.duration});assert.equal(compareWebmPackets(m,a,await input.computeDuration()),3.6);}finally{input.dispose();}
});
test('Truncated WebM, altered duration, and lacing rejected independently',()=>{
 assert.throws(()=>readWebmTimeline(bytes.subarray(0,1000)),/ambiguous/);
 const d=Buffer.from(bytes),i=d.indexOf(Buffer.from('44898840ac200000000000','hex'));assert.ok(i>=0);d.writeDoubleBE(3500,i+3);assert.throws(()=>readWebmTimeline(d),/ambiguous/);
 const l=Buffer.from(bytes),j=l.indexOf(Buffer.from('9c8100','hex'));assert.ok(j>=0);l[j+2]=1;assert.throws(()=>readWebmTimeline(l),/ambiguous/);
});
test('Changed, missing, duplicate presentation frames cannot pass',()=>{
 const m=readWebmTimeline(bytes);assert.throws(()=>compareWebmPackets(m,m.times.slice(1),3.6));const a=m.times.map(x=>({...x}));a[1].time=0;assert.throws(()=>compareWebmPackets(m,a,3.6));const b=m.times.map(x=>({...x}));b.at(-1).duration=.095;assert.throws(()=>compareWebmPackets(m,b,3.6));
});
