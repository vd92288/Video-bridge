import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {canonicalUsgsPage,canonicalNasaPage,canonicalPublisherPage} from '../public/usgs-link.js';
import {parseUsgsDownload,parseNasaDownload,mp4MovieDuration,inspectSilentMp4Identity,fetchVerifiedSilentMp4,inspectPublisherOriginal,assertSilentMoov,fetchUsgsOriginal,inspectUsgsOriginal,openUsgsOriginal,exactBodyChunks,MAX_STREAM_BYTES,MAX_PUBLISHER_BYTES,normalizePlaybackRange,openUsgsRange,PlaybackSessions} from '../usgs-original.js';
import {exactCopyDestination,watchDestination,rebuildDestination} from '../public/watch-entry.js';
import {validateCopyHeaders,readVerifiedCopy,verifiedDownloadLink,verifiedPlaybackLink,publisherPlaybackStatus} from '../public/publisher-original.js';
const page='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline';
const source='https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/delta_shore_windmills.mp4';
const html=(rights='Public Domain.',description='This video has no audio.',src=source)=>`<section class="source"><h3>Sources/Usage</h3><p>${rights}</p></section><section class="description"><p>${description}</p></section><a href="${src}">Download Video</a><a href="${src}">Download Video</a>`;
function box(type,...contents){const data=Buffer.concat(contents);const b=Buffer.alloc(8);b.writeUInt32BE(data.length+8);b.write(type,4);return Buffer.concat([b,data]);}
function track(handler){const h=Buffer.alloc(16);h.write(handler,8);return box('trak',box('mdia',box('hdlr',h)));}
const moov=box('moov',track('vide'));const bytes=Buffer.concat([box('ftyp',Buffer.from('mp42')),box('mdat',Buffer.alloc(40)),moov]);
const sha=createHash('sha256').update(bytes).digest('hex');
function mock(overrides={}){
 const requests=[];
 const request=async(url,range,etag,signal,method='GET')=>{
  requests.push({url,range,etag,method});if(url===page){const r=Readable.from([Buffer.from(overrides.html??html())]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;}
  assert.equal(url,source);let b=bytes,statusCode=200,headers={'content-type':'video/mp4','content-length':String(bytes.length),etag:'"stable"'};
  if(range){const m=/bytes=(\d+)-(\d+)/.exec(range),a=+m[1],z=+m[2];b=bytes.subarray(a,z+1);statusCode=206;headers={'content-type':'video/mp4',etag:'"stable"','content-range':`bytes ${a}-${z}/${overrides.total??bytes.length}`};}
  if(overrides.mutate)({b,statusCode,headers}=overrides.mutate({b,statusCode,headers,range,etag,requests,method}));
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

test('native playback normalizes single byte ranges and rejects malformed or unsatisfiable ranges',()=>{
 const n=1000;
 assert.equal(normalizePlaybackRange(undefined,n),null);
 assert.deepEqual(normalizePlaybackRange('bytes=10-20',n),{start:10,end:20,length:11,header:'bytes=10-20'});
 assert.deepEqual(normalizePlaybackRange('bytes=900-',n),{start:900,end:999,length:100,header:'bytes=900-999'});
 assert.deepEqual(normalizePlaybackRange('bytes=-25',n),{start:975,end:999,length:25,header:'bytes=975-999'});
 assert.equal(normalizePlaybackRange('bytes=900-999999',n).length,100);
 assert.equal(normalizePlaybackRange('bytes=-999999',n).length,n);
 for(const h of ['bytes=1000-','bytes=-0','bytes=20-10','bytes=0-1,4-5','bytes=-','items=0-10','bytes=92233720368547758070-'])assert.throws(()=>normalizePlaybackRange(h,n));
});
test('playback range checks version, identity encoding, content range and exact size',async()=>{
 const m=mock({mutate:x=>x.range?{...x,headers:{...x.headers,'content-length':String(x.b.length)}}:x});
 const info=await inspectUsgsOriginal(page,m.request,null,err,MAX_STREAM_BYTES),range=normalizePlaybackRange('bytes=9-19',info.total);
 const r=await openUsgsRange(info,range,m.request,null,err),got=[];
 for await(const c of exactBodyChunks(r,range.length))got.push(c);
 assert.deepEqual(Buffer.concat(got),bytes.subarray(9,20));assert.equal(m.requests.at(-1).etag,'"stable"');
 for(const mutate of [x=>({...x,headers:{...x.headers,etag:'"changed"'}}),x=>({...x,headers:{...x.headers,'content-encoding':'gzip'}}),x=>({...x,headers:{...x.headers,'content-range':'bytes 1-2/100'}}),x=>({...x,headers:{...x.headers,'content-length':'1'}})]){
  const bad=mock({mutate:x=>mutate({...x,headers:{...x.headers,'content-length':String(x.b.length)}})});
  await assert.rejects(openUsgsRange(info,range,bad.request,null,err));
 }
});
test('opaque playback sessions are bounded, expire, and protect concurrent access and byte budgets',()=>{
 let t=0,seq=0;const sessions=new PlaybackSessions({clock:()=>t,max:2,ttl:100,createToken:()=>String(++seq).padStart(32,'a')});
 const info={total:50,source,page,etag:'"stable"',version:'a'.repeat(64)};
 const one=sessions.issue(info),two=sessions.issue(info);assert.throws(()=>sessions.issue(info));assert.equal(sessions.get('x'),null);
 const x=sessions.start(one),y=sessions.start(one);assert.equal(x,y);assert.equal(sessions.start(one),null);
 assert.equal(sessions.consume(x,x.limit),true);assert.equal(sessions.consume(x,1),false);sessions.finish(x);sessions.finish(y);assert.equal(sessions.start(one),null);
 t=101;assert.equal(sessions.get(two),null);assert.notEqual(sessions.issue(info),one);
});
test('native streaming terminates at byte budget without serving altered excess bytes',async()=>{
 let allowed=4;let observed=0;const r=Readable.from([Buffer.alloc(4),Buffer.alloc(4)]);
 await assert.rejects(async()=>{for await(const c of exactBodyChunks(r,8,null,n=>{allowed-=n;return allowed>=0;}))observed+=c.length;},/budget/);assert.equal(observed,4);
});
test('playback URL admits only an opaque server token, not raw publisher URLs',()=>{
 const t='b'.repeat(32);assert.equal(verifiedPlaybackLink({playToken:t}),'/api/usgs-play?token='+t);
 for(const v of [null,{playToken:'https://example.test'},{playToken:t+'&url=x'},{playToken:'short'}])assert.equal(verifiedPlaybackLink(v),null);
});

const nasaPage='https://science.nasa.gov/asset/webb/james-webb-space-telescope-orbit/';
const nasaSource='https://assets.science.nasa.gov/content/dam/science/missions/webb/outreach/migrated/2021/STScI-01F51C830AK9E5BJE0C3K99X1S.mp4';
const nasaAsset=(credit='Video: NASA-GSFC',src=nasaSource,silence='Captions: No Audio',extra='')=>`<article class="post-5 stma type-stma status-publish"><span class="text-uppercase text-bold stma-label color-carbon-40-important">Credit</span></div><div class="stma-title margin-y-0 padding-top-0 padding-bottom-1 color-spacesuit-white-important">${credit}</div><div class="stma-downloads-wrapper padding-top-2"><h3>Downloads</h3><ul><li><div class="padding-top-2 stma-download-name">Video: 1920 × 1080, 60 FPS</div><a href="${src}" target="_blank">Download</a></li><li><div class="padding-top-2 stma-download-name">Audio Description</div><a href="${src}/jcr:content/renditions/Audio%20Description.mp4">Download</a></li><li><div class="padding-top-2 stma-download-name">${silence}</div></li>${extra}</ul></div></article>`;
test('canonical NASA media pages route to verified publisher workspace; arbitrary NASA URLs and redirects rejected',()=>{
 assert.equal(canonicalNasaPage(nasaPage.slice(0,-1)),nasaPage);
 assert.equal(canonicalPublisherPage(nasaPage),nasaPage);assert.equal(exactCopyDestination(nasaPage),'/publisher-original.html?'+new URLSearchParams({source:nasaPage}));assert.equal(watchDestination(nasaPage),exactCopyDestination(nasaPage));assert.throws(()=>rebuildDestination(nasaPage),/Save exact original/);
 for(const u of ['https://www.nasa.gov/asset/webb/test/','https://science.nasa.gov.evil.test/asset/webb/test/','https://science.nasa.gov/asset/webb/test/?x=1','https://science.nasa.gov/asset/webb/../test/','https://science.nasa.gov/asset/webb/%74est/','https://science.nasa.gov:443/asset/webb/test/','https://science.nasa.gov/asset/other/test/','https://science.nasa.gov/resource/test/#x',nasaSource])assert.equal(canonicalNasaPage(u),null);
});
test('NASA-only asset credit and one explicitly silent MP4 selected; audio-description link ignored',()=>{
 assert.deepEqual(parseNasaDownload(nasaAsset(),nasaPage),{source:nasaSource,credit:'NASA-GSFC',provider:'NASA'});
 for(const bad of [nasaAsset('Video: NASA, ESA'),nasaAsset('Animation: Dana Berry (SkyWorks Digital, Inc.)'),nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: English'),nasaAsset('Video: NASA-GSFC','https://example.test/video.mp4'),nasaAsset('Video: NASA-GSFC',nasaSource+'?q=1'),nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: No Audio','<li><div class="padding-top-2 stma-download-name">Video: 640 × 360, 30 FPS</div><a href="'+nasaSource+'">Download</a></li>'),nasaAsset().replace('</article>','<p>Used with permission.</p></article>')])assert.throws(()=>parseNasaDownload(bad,nasaPage));
});
test('NASA resource requires NASA-only credit, explicit silence and exactly one direct MP4 download',()=>{
 const page='https://science.nasa.gov/resource/test/',resource=(credit,name='NASA Video (no audio)',src=nasaSource)=>`<article class="resource type-resource"><table><tr><th><span>Credit</span></th><td><span>${credit}</span></td></tr></table><a aria-label="Download ${name}" href="${src}" target="_blank" download>Download</a></article>`;
 assert.deepEqual(parseNasaDownload(resource('NASA/JSC'),page),{source:nasaSource,credit:'NASA/JSC',provider:'NASA'});
 for(const bad of [resource('NASA/JPL-Caltech'),resource('NASA','NASA video'),resource('NASA','silent (no audio)','https://science.nasa.gov/evil.mp4'),resource('NASA').replace('</article>','<a aria-label="Download Other" href="'+nasaSource+'" download>Download</a></article>')])assert.throws(()=>parseNasaDownload(bad,page));
});
test('NASA page content restriction cannot reach the file; valid NASA source preflight pins version and requires video-only track',async()=>{
 const reqs=[];const request=async(url,range,tag)=>{
  reqs.push({url,range,tag});
  if(url===nasaPage){const r=Readable.from([Buffer.from(nasaAsset())]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;}
  assert.equal(url,nasaSource);assert.ok(range);const m=/bytes=(\d+)-(\d+)/.exec(range),a=+m[1],z=+m[2],r=Readable.from([bytes.subarray(a,z+1)]);r.statusCode=206;r.headers={'content-type':'video/mp4',etag:'"stable"','content-range':`bytes ${a}-${z}/${bytes.length}`};return r;
 };
 const info=await inspectPublisherOriginal(nasaPage,request,null,err,MAX_STREAM_BYTES);
 assert.equal(info.provider,'NASA');assert.equal(info.credit,'NASA-GSFC');assert.equal(info.source,nasaSource);assert.ok(reqs.slice(1).every(r=>r.range));
 const blocked=async(url)=>{assert.equal(url,nasaPage);const r=Readable.from([Buffer.from(nasaAsset('Video: NASA, ESA'))]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;};
 await assert.rejects(inspectPublisherOriginal(nasaPage,blocked,null,err),/NASA-only/);
});
test('new publisher native link carries only verified version and playback token',()=>{
 const version='a'.repeat(64),playToken='b'.repeat(32);
 assert.equal(verifiedDownloadLink(nasaPage,{size:36000000,version}),'/api/publisher-download?'+new URLSearchParams({source:nasaPage,version}));
 assert.equal(verifiedPlaybackLink({provider:'NASA',playToken}),'/api/publisher-play?token='+playToken);
});

const secondSource=nasaSource+'/jcr:content/renditions/720.mp4';
const secondRow='<li><div class="padding-top-2 stma-download-name">Video: 1280 × 720, 60 FPS</div><a href="'+secondSource+'">Download</a></li>';
test('NASA publishes distinct resolutions, no implicit downgrade and no direct URL choice',()=>{
 const html=nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: No Audio',secondRow);
 assert.throws(()=>parseNasaDownload(html,nasaPage),/choose one explicitly/);
 const listed=parseNasaDownload(html,nasaPage,null,true);
 assert.equal(listed.choices.length,2);
 assert.deepEqual(listed.choices.map(x=>x.label),['1920 × 1080, 60 FPS','1280 × 720, 60 FPS']);
 assert.ok(listed.choices.every(c=>/^[a-f0-9]{64}$/.test(c.id)&&!('source' in c)));
 const chosen=parseNasaDownload(html,nasaPage,listed.choices[1].id,true);
 assert.equal(chosen.source,secondSource);assert.equal(chosen.quality,listed.choices[1].label);
 assert.throws(()=>parseNasaDownload(html,nasaPage,secondSource,true),/changed/);
 assert.throws(()=>parseNasaDownload(html.replace('720.mp4','new.mp4'),nasaPage,listed.choices[1].id,true),/changed/);
});
test('NASA options discovery does not touch media, and an unknown selection cannot touch media',async()=>{
 const html=nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: No Audio',secondRow);
 let reqs=0;const request=async(url)=>{assert.equal(url,nasaPage);reqs++;const r=Readable.from([Buffer.from(html)]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;};
 const info=await inspectPublisherOriginal(nasaPage,request,null,err,MAX_STREAM_BYTES,null,true);
 assert.equal(reqs,1);assert.equal(info.choices.length,2);assert.equal(info.total,undefined);
 await assert.rejects(inspectPublisherOriginal(nasaPage,request,null,err,MAX_STREAM_BYTES,'a'.repeat(64),true),/changed/);
 assert.equal(reqs,2);
});
test('NASA chosen resolution only requests that exact source, checks silent metadata and binds the download link',async()=>{
 const html=nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: No Audio',secondRow);
 const selected=parseNasaDownload(html,nasaPage,null,true).choices[1];
 const request=async(url,range)=>{
  if(url===nasaPage){const r=Readable.from([Buffer.from(html)]);r.statusCode=200;r.headers={'content-type':'text/html'};return r;}
  assert.equal(url,secondSource);assert.ok(range);
  const m=/bytes=(\d+)-(\d+)/.exec(range),a=+m[1],z=+m[2],r=Readable.from([bytes.subarray(a,z+1)]);
  r.statusCode=206;r.headers={'content-type':'video/mp4',etag:'"stable"','content-range':`bytes ${a}-${z}/${bytes.length}`};return r;
 };
 const info=await inspectPublisherOriginal(nasaPage,request,null,err,MAX_STREAM_BYTES,selected.id,true);
 assert.equal(info.variant,selected.id);
 assert.equal(verifiedDownloadLink(nasaPage,{size:info.total,version:info.version,variant:info.variant}),'/api/publisher-download?'+new URLSearchParams({source:nasaPage,version:info.version,variant:info.variant}));
 assert.throws(()=>verifiedDownloadLink(page,{size:info.total,version:info.version,variant:info.variant}),/rendition/);
});
test('NASA duplicate labels, unapproved rendition path and mixed-credit pages cannot offer selectable video',()=>{
 for(const row of [secondRow.replace('1280 × 720','1920 × 1080'),secondRow.replace('jcr:content/renditions','evil'),secondRow.replace('720.mp4','Audio%20Description.mp4')]){
  assert.throws(()=>parseNasaDownload(nasaAsset('Video: NASA-GSFC',nasaSource,'Captions: No Audio',row),nasaPage,null,true));
 }
 assert.throws(()=>parseNasaDownload(nasaAsset('Video: NASA, ESA',nasaSource,'Captions: No Audio',secondRow),nasaPage,null,true));
});

import {canonicalNasaLibraryPage,NASA_LIBRARY_EARTHRISE_PAGE} from '../public/usgs-link.js';
import {parseReviewedNasaLibrary} from '../usgs-original.js';
const earthPage=NASA_LIBRARY_EARTHRISE_PAGE;
const earthRecord={"collection":{"metadata":{"total_hits":1},"items":[{"href":"https://images-assets.nasa.gov/video/ART-SAW4_2022_325_1305_SHARED_art001m1203251305/collection.json","data":[{"center":"JSC","date_created":"2022-11-21T00:00:00Z","description":"art001m1203251305 Nov. 21, 2022 – Earth rises from behind the Moon in this video captured by a camera on one of Orion’s solar array wings. The video was taken at 8:05 a.m. EST on flight day six of the 25.5 day mission, shortly after the outbound powered flyby and six minutes after the spacecraft regained connection with NASA’s Deep Space Network.","description_508":"1 00:00:01,000 --> 00:00:30,000 [video with no audio content]","keywords":["Artemis Resource Reel","Moon","Earthrise","Orion","Artemis"],"media_type":"video","nasa_id":"ART-SAW4_2022_325_1305_SHARED_art001m1203251305","title":"Earth Rise as Seen from Orion Spacecraft"}]}]}};
const earthManifest=["https://images-assets.nasa.gov/video/ART-SAW4_2022_325_1305_SHARED_art001m1203251305/ART-SAW4_2022_325_1305_SHARED_art001m1203251305~large.mp4".replace('https:','http:')];
const earthSource="https://images-assets.nasa.gov/video/ART-SAW4_2022_325_1305_SHARED_art001m1203251305/ART-SAW4_2022_325_1305_SHARED_art001m1203251305~large.mp4";
test('one reviewed NASA library item only, never arbitrary IDs, credentials or direct files',()=>{
 assert.equal(canonicalNasaLibraryPage(earthPage+'/'),earthPage);
 assert.equal(canonicalNasaPage(earthPage),earthPage);
 assert.equal(exactCopyDestination(earthPage),'/publisher-original.html?'+new URLSearchParams({source:earthPage}));
 for(const bad of [earthPage+'?x=1',earthPage+'#test',earthPage.replace('ART-SAW4','arbitrary'),earthPage.replace('images.nasa.gov','images.nasa.gov.evil.test'),earthSource])assert.equal(canonicalNasaPage(bad),null);
});
test('NASA library always requires explicit choice, treats Large as a publisher rendition not master',()=>{
 const data=parseReviewedNasaLibrary(earthRecord,earthManifest,earthPage,null,true);
 assert.equal(data.choices.length,1);assert.match(data.choices[0].label,/not master/);
 const r=parseReviewedNasaLibrary(earthRecord,earthManifest,earthPage,data.choices[0].id);
 assert.equal(r.source,earthSource);assert.equal(r.expectedBytes,88551448);assert.equal(r.expectedTag,'"0b09299b4edbca723c78366ceda55fdf-11"');
 assert.throws(()=>parseReviewedNasaLibrary(earthRecord,earthManifest,earthPage,null,false),/explicitly/);
 assert.throws(()=>parseReviewedNasaLibrary(earthRecord,earthManifest,earthPage,earthSource,true),/changed/);
});
test('modified NASA metadata, altered source manifest and duplicate choices fail closed',()=>{
 for(const changes of [o=>o.collection.items[0].data[0].description_508='Music',o=>o.collection.items[0].data[0].secondary_creator='Unknown',o=>o.collection.items[0].href='https://evil.test/collection.json',o=>o.collection.metadata.total_hits=2]){
  const copy=structuredClone(earthRecord);changes(copy);assert.throws(()=>parseReviewedNasaLibrary(copy,earthManifest,earthPage,null,true));
 }
 for(const bad of [[],[earthSource+'?x=1'],[earthSource,earthSource],[earthSource.replace('large','orig')]])assert.throws(()=>parseReviewedNasaLibrary(earthRecord,bad,earthPage,null,true));
});
test('NASA library choice loads only exact metadata and manifest; altered ETag denied before any complete transfer',async()=>{
 const calls=[];
 const request=async(url,r)=>{
  calls.push({url,r});
  if(url==='https://images-api.nasa.gov/search?'+new URLSearchParams({nasa_id:"ART-SAW4_2022_325_1305_SHARED_art001m1203251305",media_type:'video'})){
   const rs=Readable.from([Buffer.from(JSON.stringify(earthRecord))]);rs.statusCode=200;rs.headers={'content-type':'application/json'};return rs;
  }
  if(url===earthRecord.collection.items[0].href){
   const rs=Readable.from([Buffer.from(JSON.stringify(earthManifest))]);rs.statusCode=200;rs.headers={'content-type':'application/json'};return rs;
  }
  assert.equal(url,earthSource);assert.equal(r,'bytes=0-15');
  const rs=Readable.from([Buffer.alloc(16)]);rs.statusCode=206;rs.headers={'content-type':'video/mp4','content-range':'bytes 0-15/88551448',etag:'"modified"'};return rs;
 };
 const a=await inspectPublisherOriginal(earthPage,request,null,err,MAX_STREAM_BYTES,null,true);
 assert.equal(calls.length,2);assert.ok(a.choices[0].id);
 await assert.rejects(inspectPublisherOriginal(earthPage,request,null,err,MAX_STREAM_BYTES,a.choices[0].id,true),/source changed/);
 assert.equal(calls.length,5);assert.equal(calls[4].r,'bytes=0-15');
});

test('Publisher playback status names the verified file without calling a rendition the original master',()=>{
 for(const [state,word] of [['ready','Press Play'],['playing','Playing.'],['paused','Paused.'],['ended','Finished.'],['buffering','Buffering']]){
  const status=publisherPlaybackStatus(1920,1080,142.033333,state);assert.match(status,/1920×1080 · 142.03s · verified publisher file/);assert.ok(status.includes(word));assert.ok(!status.includes('original master'));
 }
});

test('exact reviewed USGS archive path and silence metadata only',()=>{
 const arc='https://www.usgs.gov/media/videos/mauna-loa-volcano-hawaii-1930s-eruption-part-1-5';
 const src='https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/hawaii_1930_1.mp4';
 const desc='Part 1 of 5 Remarkable silent film, 16mm Kodachrome movie film. Harold T. Stearns, a USGS Hydrologist-Volcanologist.';
 assert.equal(parseUsgsDownload(html('Public Domain.',desc,src),arc),src);
 for(const [payload,url] of [[html('Restricted',desc,src),arc],[html('Public Domain.',desc,src.replace('_1','_2')),arc],[html('Public Domain.','This video has no audio.',src),arc],[html('Public Domain.',desc,src),page],[html('Public Domain.',desc,src),arc.replace('/mauna-loa','/other-mauna-loa')],[html('Public Domain.',desc,src+'?x=1'),arc]])assert.throws(()=>parseUsgsDownload(payload,url));
});
test('version-pinned reviewed archive refuses a changed source before full transfer',async()=>{
 const arc='https://www.usgs.gov/media/videos/mauna-loa-volcano-hawaii-1930s-eruption-part-1-5';
 const src='https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/hawaii_1930_1.mp4';
 const desc='Part 1 of 5 Remarkable silent film, 16mm Kodachrome movie film. Harold T. Stearns, a USGS Hydrologist-Volcanologist.';
 const seen=[];const request=async(url,range)=>{
  seen.push({url,range});
  const r=Readable.from([url===arc?Buffer.from(html('Public Domain.',desc,src)):Buffer.alloc(16)]);
  if(url===arc){r.statusCode=200;r.headers={'content-type':'text/html'};}
  else{assert.equal(url,src);r.statusCode=206;r.headers={'content-type':'video/mp4',etag:'"changed"','content-range':'bytes 0-15/56808651'};}
  return r;
 };
 await assert.rejects(inspectUsgsOriginal(arc,request,null,err,MAX_STREAM_BYTES),/source changed/);assert.equal(seen.length,2);
});
test('bounded MP4 movie header parses duration from v0 and v1, not malformed values',()=>{
 const h=Buffer.alloc(20);h.writeUInt32BE(1000,12);h.writeUInt32BE(931333,16);
 assert.equal(mp4MovieDuration(box('moov',box('mvhd',h),track('vide'))),931.333);
 const h1=Buffer.alloc(32);h1[0]=1;h1.writeUInt32BE(1000,20);h1.writeBigUInt64BE(979767n,24);
 assert.equal(mp4MovieDuration(box('moov',box('mvhd',h1),track('vide'))),979.767);
 assert.equal(mp4MovieDuration(moov),null);assert.equal(mp4MovieDuration(box('moov',box('mvhd',Buffer.alloc(20)))),null);assert.equal(mp4MovieDuration(box('moov',box('mvhd',h),box('mvhd',h))),null);
});
test('long reviewed file has bounded playback time, ordinary sources unchanged',()=>{
 let t=0,seq=0;const s=new PlaybackSessions({clock:()=>t,createToken:()=>String(++seq).padStart(32,'b')});
 const plain=s.issue({total:500,source,page});const archive=s.issue({total:500,source,page,archiveReviewed:true,durationSeconds:931.333});
 const bounded=s.issue({total:500,source,page,archiveReviewed:true,durationSeconds:1e6});
 t=600001;assert.equal(s.get(plain),null);assert.ok(s.get(archive));assert.equal(s.get(archive).limit,3*500+8_000_000);
 t=1051334;assert.equal(s.get(archive),null);assert.ok(s.get(bounded));
 t=1800001;assert.equal(s.get(bounded),null);
});

test('only a hash-pinned reviewed counterpart can tolerate omitted ETag with exact pinned Last-Modified and size',async()=>{
 const modified='Fri, 15 Aug 2025 04:33:34 GMT',identity={source,page,kind:'publisher-counterpart',expectedBytes:bytes.length,expectedTag:'"stable"',expectedModified:modified,sha256:sha};
 const omit=x=>{const headers={...x.headers,'last-modified':modified};if(x.method!=='HEAD')delete headers.etag;return {...x,headers};};
 const m=mock({mutate:omit});const info=await inspectSilentMp4Identity(identity,m.request,null,err);const copy=await fetchVerifiedSilentMp4(info,m.request,null,err);assert.equal(copy.sha256,sha);assert.equal(m.requests[0].method,'HEAD');assert.ok(m.requests.slice(1).every(x=>x.etag==='"stable"'));
 for(const bad of [{...identity,kind:'registered'},{...identity,expectedModified:'Thu, 14 Aug 2025 04:33:34 GMT'}]){const x=mock({mutate:omit});await assert.rejects(inspectSilentMp4Identity(bad,x.request,null,err),/version/);assert.ok(x.requests.every(r=>r.range||r.method==='HEAD'));}
 const changed=mock({mutate:x=>({...x,headers:{...x.headers,etag:'"wrong"','last-modified':modified}})});await assert.rejects(inspectSilentMp4Identity(identity,changed.request,null,err),/version/);
 const wrong={...identity,sha256:'0'.repeat(64)},y=mock({mutate:omit});const wi=await inspectSilentMp4Identity(wrong,y.request,null,err);await assert.rejects(fetchVerifiedSilentMp4(wi,y.request,null,err),/checksum changed/);
});

test('catalog HEAD checks reviewed identity before first conditional read and a 412 is never retried',async()=>{
 const modified='Fri, 15 Aug 2025 04:33:34 GMT',identity={source,page,kind:'publisher-counterpart',expectedBytes:bytes.length,expectedTag:'"stable"',expectedModified:modified,sha256:sha};
 const good=x=>({...x,headers:{...x.headers,'last-modified':modified}});
 const wrong=mock({mutate:x=>({...good(x),headers:{...good(x).headers,etag:'"wrong"'}})});
 await assert.rejects(inspectSilentMp4Identity(identity,wrong.request,null,err),/HEAD version/);
 assert.equal(wrong.requests.length,1);assert.equal(wrong.requests[0].method,'HEAD');
 const refused=mock({mutate:x=>({...good(x),statusCode:x.range?412:x.statusCode})});
 await assert.rejects(inspectSilentMp4Identity(identity,refused.request,null,err),/412/);
 assert.deepEqual(refused.requests.map(({range,etag,method})=>({range,etag,method})),[
  {range:null,etag:null,method:'HEAD'},{range:'bytes=0-15',etag:'"stable"',method:'GET'}
 ]);
});
