import {test} from 'node:test';import assert from 'node:assert/strict';
import {socialPost,socialEligibility,resolveCreatorMedia,fetchCreatorRebuild} from '../social-creator-source.js';
import {rebuildExample,inspectRebuildSource} from '../public/rebuild-link.js';
import {Readable} from 'node:stream';
const url='https://youtu.be/jS9889YfsPs',post=socialPost(url),page='https://science.nasa.gov/asset/webb/arp-142-hubble-to-webb-fade/',credit='NASA, ESA, CSA, STScI, Joseph DePasquale (STScI)';
test('second reviewed portrait post resolves exact independent publisher without platform call',async()=>{
 const gate=socialEligibility(post,{});assert.deepEqual({ready:gate.ready,kind:gate.kind,publisherPage:gate.publisherPage,credit:gate.credit},{ready:true,kind:'publisher-parallel',publisherPage:page,credit});
 const identity=await resolveCreatorMedia(post,{},()=>assert.fail('No YouTube lookup'));assert.equal(identity.expectedBytes,5758754);assert.equal(identity.expectedTag,'"57df22-63c58ea4d7f80"');assert.equal(identity.sha256,'82c85c156c421063236ec7239e097897bc19d49669eb85c1dcb3d99dd135d56e');
 assert.equal(rebuildExample('?example=youtube-portrait'),url);assert.equal(rebuildExample('?example=youtube-portrait&example=youtube'),null);
 for(const link of ['https://youtu.be/JS9889YfsPs','https://youtu.be/jS9889YfsPt'])assert.equal(socialEligibility(socialPost(link),{}).ready,false);
});
test('new portrait source cannot substitute a changed publisher identity or version',async()=>{
 const original=globalThis.fetch;try{globalThis.fetch=async()=>Response.json({ready:true,provider:'youtube',kind:'publisher-parallel',publisherPage:'https://else.invalid/',credit});await assert.rejects(inspectRebuildSource(url),/identity mismatch/);}finally{globalThis.fetch=original;}
 let count=0;const request=async(raw,range)=>{count++;assert.ok(range);const r=Readable.from([Buffer.alloc(16)]);r.statusCode=206;r.headers={'content-type':'video/mp4','content-range':'bytes 0-15/5758754',etag:'"changed"'};return r;};
 await assert.rejects(fetchCreatorRebuild(post,{},request,AbortSignal.timeout(1000),s=>Error('HTTP '+s),()=>assert.fail('No platform lookup')),/Reviewed publisher source changed/);assert.equal(count,1);
});
