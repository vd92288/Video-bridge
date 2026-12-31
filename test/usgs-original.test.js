import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {canonicalUsgsPage} from '../public/usgs-link.js';
import {parseUsgsDownload,assertSilentMoov,fetchUsgsOriginal,inspectUsgsOriginal,openUsgsOriginal,exactBodyChunks,MAX_STREAM_BYTES,MAX_PUBLISHER_BYTES} from '../usgs-original.js';
import {exactCopyDestination,watchDestination,rebuildDestination} from '../public/watch-entry.js';
import {validateCopyHeaders,readVerifiedCopy,verifiedDownloadLink} from '../public/publisher-original.js';
const page='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline';
const source='https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/delta_shore_windmills.mp4';
const html=(rights='Public Domain.',description='This video has no audio.',src=source)=>`<section class="source"><h3>Sources/Usage</h3><p>${rights}</p></section><section class="description"><p>${description}</p></section><a href="${src}">Download Video</a><a href="${src}">Download Video</a>`;
function box(type,...contents){const data=Buffer.concat(contents);const b=Buffer.alloc(8);b.writeUInt32BE(data.length+8);b.write(type,4);return Buffer.concat([b,data]);}
function track(handler){const h=Buffer.alloc(16);h.write(handler,8);return box('trak',box('mdia',box('hdlr',h)));}
const moov=box('moov',track('vide'));const bytes=Buffer.concat([box('ftyp',Buffer.from('mp42')),box('mdat',Buffer.alloc(40)),moov]);
const sha=createHash('sha256').update(bytes).digest('hex');
function mock(overrides={}){
 const requests=[];
 const request=async(url,range,etag)=>{
  requests.push({url,range,etag});if(url===page){const r=Readable.from([Buffer.from(overrides.html??html())]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;}
  assert.equal(url,source);let b=bytes,statusCode=200,headers={'content-type':'video/mp4','content-length':String(bytes.length),etag:'"stable"'};
  if(range){const m=/bytes=(\d+)-(\d+)/.exec(range),a=+m[1],z=+m[2];b=bytes.subarray(a,z+1);statusCode=206;headers={'content-type':'video/mp4',etag:'"stable"','content-range':`bytes ${a}-${z}/${overrides.total??bytes.length}`};}
  if(overrides.mutate)({b,statusCode,headers}=overrides.mutate({b,statusCode,headers,range,etag,requests}));
  const r=Readable.from([b]);r.statusCode=statusCode;r.headers=headers;return r;
 };
 return {requests,request};
}
const err=s=>Error('Publisher HTTP '+s);
test('only exact canonical USGS video pages are routed to the dynamic page',()=>{
 assert.equal(canonicalUsgsPage(page+'/'),page);assert.equal(exactCopyDestination(page),'/publisher-original.html?'+new URLSearchParams({source:page}));assert.equal(watchDestination(page),exactCopyDestination(page));assert.throws(()=>rebuildDestination(page),/Save exact original/);
 for(const raw of ['http://www.usgs.gov/media/videos/test','https://www.usgs.gov.evil.test/media/videos/test','https://evil@www.usgs.gov/media/videos/test',page+'?anything=1',page+'#x','https://www.usgs.gov/media/videos/../secret','https://www.usgs.gov/media/videos/%73ecret','https://www.usgs.gov:443/media/videos/test'])assert.equal(canonicalUsgsPage(raw),null);
});
test('publisher resolver keeps only original downloadable MP4, exact license and explicit silence',()=>{
 assert.equal(parseUsgsDownload(html()),source);
 for(const bad of [html('Restricted'),html('Public Domain. Except this video.'),html('Public Domain.','Music accompanies this video.'),html('Public Domain.','This video has no audio.','https://example.test/x.mp4'),html('Public Domain.','This video has no audio.',source+'?x=1'),html()+'<a href="https://other.test/a.mp4">Download Video</a>',html('Restricted')+'<!-- <section class="source"><h3>Sources/Usage</h3><p>Public Domain.</p></section> -->'])assert.throws(()=>parseUsgsDownload(bad));
});
test('MP4 metadata must contain exactly one video track, not audio or fragmented',()=>{
 assert.doesNotThrow(()=>assertSilentMoov(moov));
 for(const b of [box('moov',track('soun')),box('moov',track('vide'),track('soun')),box('moov',track('vide'),box('mvex')),box('moov',box('trak')),Buffer.from('broken')])assert.throws(()=>assertSilentMoov(b));
});
test('only after bounded silent metadata does resolver retrieve version-pinned unchanged bytes',async()=>{
 const m=mock();const r=await fetchUsgsOriginal(page,m.request,null,err);assert.equal(r.sha256,sha);assert.deepEqual(r.bytes,bytes);assert.equal(m.requests[0].url,page);assert.ok(m.requests.slice(1,-1).every(x=>x.range));assert.equal(m.requests.at(-1).etag,'"stable"');assert.equal(m.requests.at(-1).range,null);
});
test('oversize and version changes stop before full download',async()=>{
 for(const o of [{total:MAX_PUBLISHER_BYTES+1},{mutate:x=>x.etag?{...x,headers:{...x.headers,etag:'"changed"'}}:x}]){
  const m=mock(o);await assert.rejects(fetchUsgsOriginal(page,m.request,null,err));assert.ok(m.requests.slice(1).every(x=>x.range));}
});
test('missing rights or silence prevents all requests for media bytes',async()=>{
 for(const bad of [html('Restricted'),html('Public Domain.','Narrated film.')]){
  const m=mock({html:bad});await assert.rejects(fetchUsgsOriginal(page,m.request,null,err));assert.equal(m.requests.length,1);
 }
});
test('publisher refuses a range or version pin; no retry or full download',async()=>{
 const m=mock({mutate:x=>x.range?{...x,statusCode:429}:x});await assert.rejects(fetchUsgsOriginal(page,m.request,null,err),/429/);assert.equal(m.requests.length,2);
});
test('browser validates byte count and server-provided transfer checksum',async()=>{
 const headers={'content-type':'video/mp4','content-length':String(bytes.length),'x-video-sha256':sha};const r=await readVerifiedCopy(new Response(bytes,{headers}));assert.equal(r.sha,sha);
 await assert.rejects(readVerifiedCopy(new Response(bytes,{headers:{...headers,'x-video-sha256':'0'.repeat(64)}})));
 await assert.rejects(readVerifiedCopy(new Response(bytes,{headers:{...headers,'content-length':String(bytes.length+1)}})));
 assert.throws(()=>validateCopyHeaders(new Response('stop',{status:429})),/limiting/);
});

test('a separate inspection returns exact version without fetching the full video',async()=>{
 const m=mock(),info=await inspectUsgsOriginal(page,m.request,null,err,MAX_STREAM_BYTES);
 assert.equal(info.total,bytes.length);assert.match(info.version,/^[a-f0-9]{64}$/);assert.equal(info.etag,'"stable"');
 assert.ok(m.requests.slice(1).every(x=>x.range));
 const full=await openUsgsOriginal(info,m.request,null,err);const actual=[];
 for await(const c of exactBodyChunks(full,info.total))actual.push(c);
 assert.deepEqual(Buffer.concat(actual),bytes);assert.equal(m.requests.at(-1).etag,'"stable"');
});
test('native download link carries only the canonical page and verified version',()=>{
 const version='a'.repeat(64),link=verifiedDownloadLink(page,{size:129679423,version});
 assert.equal(link,'/api/usgs-download?'+new URLSearchParams({source:page,version}));
 for(const data of [{size:150000001,version},{size:0,version},{size:100,version:'tampered'}])assert.throws(()=>verifiedDownloadLink(page,data));
 assert.throws(()=>verifiedDownloadLink('https://other.test/file',{size:100,version}));
});
test('stream blocks publisher changes, compressed transfer and mismatched lengths before response',async()=>{
 for(const mutate of [x=>x.range?x:{...x,headers:{...x.headers,etag:'"changed"'}},x=>x.range?x:{...x,headers:{...x.headers,'content-encoding':'gzip'}},x=>x.range?x:{...x,headers:{...x.headers,'content-length':'1'}}]){
  const m=mock({mutate});const info=await inspectUsgsOriginal(page,m.request,null,err,MAX_STREAM_BYTES);
  await assert.rejects(openUsgsOriginal(info,m.request,null,err));
 }
});
test('bounded streaming aborts overlong, truncated and cancelled copies',async()=>{
 async function consume(r,n,signal){for await(const c of exactBodyChunks(r,n,signal))assert.ok(c.length);}
 await assert.rejects(consume(Readable.from([Buffer.alloc(6)]),5),/exceeded/);
 await assert.rejects(consume(Readable.from([Buffer.alloc(4)]),5),/incomplete/);
 const abort=new AbortController();abort.abort();
 await assert.rejects(consume(Readable.from([Buffer.alloc(5)]),5,abort.signal),/cancelled/);
});
test('larger inspection remains bounded and does not allow an oversized file',async()=>{
 const m=mock({total:MAX_STREAM_BYTES+1});await assert.rejects(inspectUsgsOriginal(page,m.request,null,err,MAX_STREAM_BYTES),/150 MB/);
 assert.equal(m.requests.length,2);
});
test('a 20MB publisher file can be preflighted without fetching its video data',async()=>{
 const total=20_000_000,ft=box('ftyp',Buffer.from('mp42')),mdat=Buffer.alloc(8);mdat.writeUInt32BE(total-ft.length-moov.length);mdat.write('mdat',4);
 const start=total-moov.length,requests=[];
 const request=async(url,range,etag)=>{
  requests.push({url,range,etag});if(url===page){const r=Readable.from([Buffer.from(html())]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;}
  assert.ok(range);const [a,z]=range.slice(6).split('-').map(Number);const b=Buffer.alloc(z-a+1);
  for(const [offset,data] of [[0,ft],[ft.length,mdat],[start,moov]]){
   const lo=Math.max(offset,a),hi=Math.min(offset+data.length,z+1);
   if(hi>lo)data.copy(b,lo-a,lo-offset,hi-offset);
  }
  const r=Readable.from([b]);r.statusCode=206;r.headers={'content-type':'video/mp4',etag:'"stable"','content-range':`bytes ${a}-${z}/${total}`};return r;
 };
 const info=await inspectUsgsOriginal(page,request,null,err,MAX_STREAM_BYTES);
 assert.equal(info.total,total);assert.ok(requests.slice(1).every(x=>x.range));assert.equal(requests.length,5);
});
