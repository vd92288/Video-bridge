import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rebuildSource,validateGeometry,validateTiming,fetchRebuildSource,rebuildBytes} from '../public/rebuild-link.js';
test('link reconstruction recognizes four pinned sources and eligible publisher pages only',()=>{
 for(const url of ['https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/','https://www.usgs.gov/media/videos/boat-near-sacramento','https://science.nasa.gov/asset/hubble/hubble-time-lapse-of-aurora-on-jupiter-june-2-2016/','https://science.nasa.gov/asset/hubble/time-lapse-of-hh-2-jets/'])assert.ok(rebuildSource(url).original);
 assert.ok(rebuildSource('https://www.usgs.gov/media/videos/example').page);
 assert.equal(rebuildSource('https://www.youtube.com/watch?v=jfmXknX3t_4').social.provider,'youtube');
 for(const url of ['https://tiktok.com/@test/video/123','https://example.com/video.mp4','http://www.usgs.gov/media/videos/test'])assert.throws(()=>rebuildSource(url));
});
test('bounds reject oversized, unsupported or indefinite video',()=>{
 validateGeometry(1920,1080,30);validateGeometry(720,1280,2);validateGeometry(1584,848,45);assert.throws(()=>validateGeometry(1584,848,31,30));
 for(const args of [[1921,1080,2],[1920,1080,46],[1280,720,Infinity],[0,720,4],[1081,720,3],[1920,1920,2]])assert.throws(()=>validateGeometry(...args));
});
test('verification rejects duplicated, extra and shifted frames',()=>{
 validateTiming({time:1,duration:.033},1.001,.033,.96);
 for(const args of [[null,1,.033,.96],[{time:1,duration:.033},1,.033,1],[{time:1,duration:.033},1.04,.033,.96],[{time:1,duration:.033},1,.1,.96]])assert.throws(()=>validateTiming(...args));
});
test('unsupported link and invalid media fail before external requests or codec work',async()=>{
 await assert.rejects(fetchRebuildSource('https://example.com/video.mp4'),/does not expose/);
 await assert.rejects(rebuildBytes(new Uint8Array(0),{},{}),/Invalid or oversized/);
});

test('reviewed YouTube alias checks explicit publisher provenance before source download',async()=>{
 const saved=globalThis.fetch;
 const {inspectRebuildSource}=await import('../public/rebuild-link.js');
 try{
  globalThis.fetch=async(url)=>{assert.match(url,/^\/api\/social-rebuild-status/);return Response.json({ready:true,provider:'youtube',kind:'publisher-parallel',version:'a'.repeat(64),publisherPage:'https://science.nasa.gov/asset/webb/herbig-haro-4950-fade-spitzer-webb/',credit:'NASA, ESA, CSA, STScI, NASA-JPL, SSC'});};
  assert.deepEqual(await inspectRebuildSource('https://youtu.be/hPDyMO1wiPE'),{social:true,kind:'publisher-parallel',version:'a'.repeat(64)});
  await assert.rejects(inspectRebuildSource('https://youtu.be/75iMtyvXpuI'),/identity mismatch/);
  globalThis.fetch=async()=>Response.json({ready:true,provider:'youtube',kind:'publisher-parallel',publisherPage:'https://evil.example/',credit:'Other'});
  await assert.rejects(inspectRebuildSource('https://youtu.be/hPDyMO1wiPE'),/identity mismatch/);
 }finally{globalThis.fetch=saved;}
});

test('supported example URLs are fixed, no arbitrary query prefill',async()=>{
 const {REBUILD_EXAMPLES,rebuildExample}=await import('../public/rebuild-link.js');
 assert.equal(rebuildExample('?example=youtube'),REBUILD_EXAMPLES.youtube);
 assert.equal(rebuildExample('?example=publisher'),REBUILD_EXAMPLES.publisher);
 for(const q of ['?example=unknown','?example=__proto__','?example=youtube&example=publisher','?example=youtube&url=https://evil.example','?url=https://evil.example',''])assert.equal(rebuildExample(q),null);
});
test('instant eligibility hints distinguish known publisher link from unreviewed YouTube without a network call',async()=>{
 const {rebuildEligibilityHint}=await import('../public/rebuild-link.js');
 assert.match(rebuildEligibilityHint(''),/Most YouTube links/);
 assert.match(rebuildEligibilityHint('https://youtu.be/hPDyMO1wiPE'),/publisher’s separately available video/);
 assert.match(rebuildEligibilityHint('https://youtu.be/75iMtyvXpuI'),/most YouTube links will not produce a download/);
 assert.match(rebuildEligibilityHint('https://www.usgs.gov/media/videos/sf-bay-delta-shoreline'),/Publisher link entered/);
 assert.match(rebuildEligibilityHint('https://example.test/a.mp4'),/not a supported source format/);
});
test('unapproved YouTube failure explains missing authorized file and no download',async()=>{
 const {inspectRebuildSource}=await import('../public/rebuild-link.js'),saved=globalThis.fetch;
 try{globalThis.fetch=async()=>Response.json({provider:'youtube',ready:false,reason:'not eligible'});
 await assert.rejects(inspectRebuildSource('https://youtu.be/75iMtyvXpuI'),/Cannot rebuild this YouTube link.*No download created/);
 }finally{globalThis.fetch=saved;}
});
