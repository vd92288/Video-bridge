import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {canonicalCommonsPage} from '../public/commons-link.js';
import {exactCopyDestination,watchDestination,rebuildDestination} from '../public/watch-entry.js';
import {parseCommonsMetadata,commonsMetadataUrl,assertSilentWebm,fetchCommonsOriginal} from '../commons-original.js';
import {verifyPublisherSha1} from '../public/commons-original.js';
import {readVerifiedCopy,validateCopyHeaders} from '../public/publisher-original.js';
const page='https://commons.wikimedia.org/wiki/File:Earthworm_video.webm';
const title='File:Earthworm video.webm',source='https://upload.wikimedia.org/wikipedia/commons/4/41/Earthworm_video.webm';
function element(id,...chunks){
 const bytes=Buffer.concat(chunks);assert.ok(bytes.length<127);
 return Buffer.concat([Buffer.from(id.toString(16).padStart(id.toString(16).length+id.toString(16).length%2,'0'),'hex'),Buffer.from([0x80|bytes.length]),bytes]);
}
const header=element(0x1a45dfa3,element(0x4282,Buffer.from('webm')));
const entry=(type=1,codec='V_VP8')=>element(0xae,element(0x83,Buffer.from([type])),element(0x86,Buffer.from(codec)));
const tracks=element(0x1654ae6b,entry());
const cluster=element(0x1f43b675,Buffer.alloc(40));
const file=Buffer.concat([header,element(0x18538067,tracks,cluster)]);
const sha1=createHash('sha1').update(file).digest('hex');
const sha256=createHash('sha256').update(file).digest('hex');
function record(){
 return {query:{pages:[{ns:6,title,imageinfo:[{url:source+'?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',mime:'video/webm',size:file.length,sha1,user:'Test',extmetadata:{LicenseShortName:{value:'CC0'},LicenseUrl:{value:'http://creativecommons.org/publicdomain/zero/1.0/deed.en'},AttributionRequired:{value:'false'},Restrictions:{value:''},Credit:{value:'<span>Own work</span>'},Artist:{value:'Creator'},ImageDescription:{value:'An earthworm. No audio.'}},metadata:[{name:'video',value:[{name:'streams',value:[{name:0,value:[]}]}]}]}]}]}};
}
test('Commons canonical link routes both viewer and exact download, never re-encode',()=>{
 assert.equal(canonicalCommonsPage(page),page);assert.equal(canonicalCommonsPage(page.replace('File:','File%3A')),page);
 assert.equal(exactCopyDestination(page),'/commons-original.html?'+new URLSearchParams({source:page}));assert.equal(watchDestination(page),exactCopyDestination(page));assert.throws(()=>rebuildDestination(page),/Save exact original/);
 for(const bad of [page+'?a=1',page+'#test',page.replace('commons.wikimedia.org','commons.wikimedia.org.evil.test'),page.replace('File:','File:../'),page.replace('File:','File:%2f'),source,page.replace('webm','mp4'),page.replace('://', '://evil@')])assert.equal(canonicalCommonsPage(bad),null);
});
test('Commons current own-work CC0 metadata and explicit silent track are required',()=>{
 const info=parseCommonsMetadata(record(),page);assert.equal(info.source,source);assert.equal(info.sha1,sha1);
 for(const mutate of [i=>i.extmetadata.LicenseShortName.value='CC BY',i=>i.extmetadata.Credit.value='YouTube',i=>i.extmetadata.Restrictions.value='Restricted',i=>i.extmetadata.ImageDescription.value='Unclear sound',i=>i.extmetadata.AttributionRequired.value='true',i=>i.metadata.push({name:'audio',value:[]}),i=>i.size=15000001,i=>i.sha1='garbage',i=>i.url=source+'?x=1',i=>i.url=source.replace('/4/41/','/5/51/'),i=>i.url=source.replace('upload.wikimedia.org','example.test')]){
  const x=record();mutate(x.query.pages[0].imageinfo[0]);assert.throws(()=>parseCommonsMetadata(x,page));
 }
 const x=record();x.query.pages[0].title='File:Other.webm';assert.throws(()=>parseCommonsMetadata(x,page));
});
test('bounded WebM parser accepts one supported video track and denies audio, duplicated tracks and extra segments',()=>{
 assert.doesNotThrow(()=>assertSilentWebm(file));assert.doesNotThrow(()=>assertSilentWebm(file,{full:true}));
 for(const b of [Buffer.concat([header,element(0x18538067,element(0x1654ae6b,entry(2,'A_OPUS')),cluster)]),Buffer.concat([header,element(0x18538067,element(0x1654ae6b,entry(),entry(2,'A_OPUS')),cluster)]),Buffer.concat([header,element(0x18538067,tracks,cluster,tracks)]),Buffer.concat([file,file]),file.subarray(0,40)]){
  assert.throws(()=>assertSilentWebm(b,{full:true}));
 }
});
function mock(mutate){
 const seen=[];
 const request=async(url,range)=>{
  seen.push({url,range});
  const r=record();let bytes=url===commonsMetadataUrl(page)?Buffer.from(JSON.stringify(r)):file;
  let status=range?206:200,headers=url===commonsMetadataUrl(page)?{'content-type':'application/json'}:{'content-type':'video/webm','content-range':`bytes 0-${file.length-1}/${file.length}`,'content-length':String(file.length)};
  if(mutate)({bytes,status,headers}=mutate({url,range,bytes,status,headers}));
  const stream=Readable.from([bytes]);stream.statusCode=status;stream.headers=headers;return stream;
 };return {seen,request};
}
test('Commons source is returned only after publisher SHA1 and full video-only structure verify',async()=>{
 const m=mock();const r=await fetchCommonsOriginal(page,m.request,null,s=>Error('HTTP '+s));assert.deepEqual(r.bytes,file);assert.equal(r.sha256,sha256);assert.equal(r.sha1,sha1);assert.equal(m.seen.length,3);assert.match(m.seen[1].range,/^bytes=0-/);
 const bad=mock(x=>x.url===source&&!x.range?{...x,bytes:Buffer.concat([x.bytes.subarray(0,-1),Buffer.from([99])])}:x);
 await assert.rejects(fetchCommonsOriginal(page,bad.request,null,s=>Error('HTTP '+s)),/checksum/);
});
test('non-CC0 fails before requesting source; invalid partial header fails before complete copy',async()=>{
 const bad=mock(x=>x.url===commonsMetadataUrl(page)?{...x,bytes:Buffer.from(JSON.stringify({query:{pages:[]}}))}:x);
 await assert.rejects(fetchCommonsOriginal(page,bad.request,null,s=>Error('HTTP '+s)));assert.equal(bad.seen.length,1);
 const badRange=mock(x=>x.range?{...x,headers:{...x.headers,'content-range':'bytes 1-2/3'}}:x);
 await assert.rejects(fetchCommonsOriginal(page,badRange.request,null,s=>Error('HTTP '+s)));assert.equal(badRange.seen.length,2);
});
test('browser verifies transferred WebM SHA256 and publisher SHA1 without accepting wrong MIME',async()=>{
 const headers={'content-type':'video/webm','content-length':String(file.length),'x-video-sha256':sha256};
 assert.throws(()=>validateCopyHeaders(new Response(file,{headers})));
 const r=await readVerifiedCopy(new Response(file,{headers}),'video/webm');assert.deepEqual(Buffer.from(r.bytes),file);
 assert.equal(await verifyPublisherSha1(r.bytes,sha1),sha1);await assert.rejects(verifyPublisherSha1(r.bytes,'0'.repeat(40)),/mismatch/);
});
