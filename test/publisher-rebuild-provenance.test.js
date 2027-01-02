import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {directPublisherMetadata,originalPublisherMetadata,rebuildSource,inspectRebuildSource,fetchRebuildSource} from '../public/rebuild-link.js';
import {ORIGINALS} from '../public/frame-core.js';
import {inspectSilentMp4Identity} from '../usgs-original.js';
const usgs='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline',nasa='https://science.nasa.gov/resource/verified-test/',ver='a'.repeat(64),bytes=Buffer.alloc(24,9),sha=createHash('sha256').update(bytes).digest('hex');
const meta={size:24,version:ver,durationSeconds:1,provider:'USGS',credit:'USGS'};
const headers={'content-type':'video/mp4','content-length':'24','x-video-sha256':sha,'x-video-version':ver,'x-video-provider':'USGS','x-video-credit':'USGS'};
const withFetch=async(fn,work)=>{const prev=globalThis.fetch;try{globalThis.fetch=fn;return await work();}finally{globalThis.fetch=prev;}};
test('USGS attribution points to the actual publisher page, not guessed person',()=>assert.deepEqual(directPublisherMetadata(usgs,'USGS','USGS'),{title:'sf-bay-delta-shoreline',credit:'USGS',page:usgs,policy:usgs}));
test('NASA attribution carries the actual publisher credit and usage policy',()=>assert.deepEqual(directPublisherMetadata(nasa,'NASA','NASA/JSC'),{title:'verified-test',credit:'NASA/JSC',page:nasa,policy:'https://www.nasa.gov/nasa-brand-center/images-and-media/'}));
test('reviewed NASA library credit remains accepted',()=>assert.match(directPublisherMetadata('https://images.nasa.gov/details/ART-SAW4_2022_325_1305_SHARED_art001m1203251305','NASA','NASA / Johnson Space Center').credit,/Johnson/));
test('publisher mismatch fails closed',()=>assert.throws(()=>directPublisherMetadata(usgs,'NASA','NASA'),/credit/));
test('unverified credit rejected for NASA',()=>assert.throws(()=>directPublisherMetadata(nasa,'NASA','NASA, private person'),/credit/));
test('missing credit rejected for USGS',()=>assert.throws(()=>directPublisherMetadata(usgs,'USGS',null),/credit/));
test('raw arbitrary media link cannot assign a publisher identity',()=>assert.throws(()=>directPublisherMetadata('https://unknown.test/a.mp4','USGS','USGS'),/identity/));
test('static boat uses independently saved named credit and canonical page',()=>assert.equal(originalPublisherMetadata(rebuildSource(ORIGINALS.boat.reference).original).credit,'USGS / Steve Ackley (public domain)'));
test('static reviewed NASA credit retained verbatim',()=>assert.equal(originalPublisherMetadata(rebuildSource(ORIGINALS.aurora.reference).original).credit,ORIGINALS.aurora.credit));
test('fabricated original object cannot supply metadata',()=>assert.throws(()=>originalPublisherMetadata({...ORIGINALS.boat}),/Unknown/));
test('direct source inspect retains checked provider and credit without full transfer',()=>withFetch(async()=>Response.json(meta),async()=>assert.deepEqual(await inspectRebuildSource(usgs),{size:24,version:ver,provider:'USGS',credit:'USGS'})));
test('missing source inspect credit refuses before transfer',()=>withFetch(async()=>Response.json({...meta,credit:undefined}),async()=>await assert.rejects(inspectRebuildSource(usgs),/credit/)));
test('valid direct transfer exposes metadata for new file and verifies checksum',()=>withFetch(async()=>new Response(bytes,{headers}),async()=>{const got=await fetchRebuildSource(usgs,null,'',meta);assert.equal(got.kind,'publisher-direct');assert.equal(got.publisher.page,usgs);assert.equal(got.publisher.credit,'USGS');assert.deepEqual(Buffer.from(got.bytes),bytes);}));
for(const [name,change] of [['changed credit',{'x-video-credit':'wrong'}],['missing credit',{'x-video-credit':null}],['changed provider',{'x-video-provider':'NASA'}]]){
 test(name+' cancels transfer before reading source bytes',async()=>{let pulls=0,cancels=0;const h=new Headers(headers);for(const [k,v] of Object.entries(change))if(v===null)h.delete(k);else h.set(k,v);const stream=new ReadableStream({pull(){pulls++;},cancel(){cancels++;}},{highWaterMark:0});await withFetch(async()=>new Response(stream,{headers:h}),()=>assert.rejects(fetchRebuildSource(usgs,null,'',meta),/credit changed/));assert.deepEqual([pulls,cancels],[0,1]);});
}
const box=(type,...parts)=>{const b=Buffer.concat(parts),h=Buffer.alloc(8);h.writeUInt32BE(b.length+8);h.write(type,4);return Buffer.concat([h,b]);};
const mv=Buffer.alloc(24);mv.writeUInt32BE(1000,12);mv.writeUInt32BE(1000,16);const h=Buffer.alloc(16);h.write('vide',8);
const media=Buffer.concat([box('ftyp',Buffer.from('mp42')),box('mdat',Buffer.alloc(16)),box('moov',box('mvhd',mv),box('trak',box('mdia',box('hdlr',h))))]);
const fixture={source:'https://example.test/silent.mp4',page:usgs,provider:'USGS',credit:'USGS',requireRebuildDuration:true};
async function request(url,range){assert.equal(url,fixture.source);const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(range);const r=Readable.from([media.subarray(+a,+b+1)]);r.statusCode=206;r.headers={'content-type':'video/mp4','content-range':`bytes ${a}-${b}/${media.length}`,etag:'"stable"'};return r;}
const get=identity=>inspectSilentMp4Identity(identity,request,null,x=>Error('HTTP '+x),40_000_000);
test('rebuild version pins the publisher page even when source bytes unchanged',async()=>{assert.notEqual((await get(fixture)).version,(await get({...fixture,page:usgs+'-other'})).version);});
test('rebuild version changes when publisher credit changes',async()=>{assert.notEqual((await get(fixture)).version,(await get({...fixture,credit:'Different'})).version);});
test('rebuild version binds selected rendition',async()=>{assert.notEqual((await get(fixture)).version,(await get({...fixture,variant:'b'.repeat(64),quality:'720p'})).version);});
test('ordinary exact-copy version remains backwards compatible',async()=>{const info=await get({...fixture,requireRebuildDuration:false});assert.equal(info.version,createHash('sha256').update(JSON.stringify([fixture.source,'"stable"',media.length])).digest('hex'));});
