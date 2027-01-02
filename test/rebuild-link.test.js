import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rebuildSource,validateGeometry,validateTiming,fetchRebuildSource,rebuildBytes,mp4PresentationDuration,presentationSample,compareFrameSignature} from '../public/rebuild-link.js';
test('link reconstruction recognizes four pinned sources and eligible publisher pages only',()=>{
 for(const url of ['https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/','https://www.usgs.gov/media/videos/boat-near-sacramento','https://science.nasa.gov/asset/hubble/hubble-time-lapse-of-aurora-on-jupiter-june-2-2016/','https://science.nasa.gov/asset/hubble/time-lapse-of-hh-2-jets/'])assert.ok(rebuildSource(url).original);
 assert.ok(rebuildSource('https://www.usgs.gov/media/videos/example').page);
 assert.equal(rebuildSource('https://www.youtube.com/watch?v=jfmXknX3t_4').social.provider,'youtube');
 for(const url of ['https://tiktok.com/@test/video/123','https://example.com/video.mp4','http://www.usgs.gov/media/videos/test'])assert.throws(()=>rebuildSource(url));
});
test('bounds reject oversized, unsupported or indefinite video',()=>{
 validateGeometry(1920,1080,30);validateGeometry(720,1280,2);
 for(const args of [[1921,1080,2],[1920,1080,31],[1280,720,Infinity],[0,720,4],[1081,720,3],[1920,1920,2]])assert.throws(()=>validateGeometry(...args));
});
test('verification rejects duplicated, extra and shifted frames',()=>{
 validateTiming({time:1,duration:.033},1.001,.033,.96);
 for(const args of [[null,1,.033,.96],[{time:1,duration:.033},1,.033,1],[{time:1,duration:.033},1.04,.033,.96],[{time:1,duration:.033},1,.1,.96]])assert.throws(()=>validateTiming(...args));
});
test('unsupported link and invalid media fail before external requests or codec work',async()=>{
 await assert.rejects(fetchRebuildSource('https://example.com/video.mp4'),/does not expose/);
 await assert.rejects(rebuildBytes(new Uint8Array(0),{},{}),/Invalid or oversized/);
});

function mp4Box(type,...payloads){const body=Buffer.concat(payloads);const h=Buffer.alloc(8);h.writeUInt32BE(body.length+8);h.write(type,4);return Buffer.concat([h,body]);}
function movieWithEdit(entries=1,rate=65536){const movie=Buffer.alloc(20);movie.writeUInt32BE(2500,12);movie.writeUInt32BE(26700,16);const edit=Buffer.alloc(20);edit.writeUInt32BE(entries,4);edit.writeUInt32BE(26700,8);edit.writeInt32BE(rate,16);return mp4Box('moov',mp4Box('mvhd',movie),mp4Box('trak',mp4Box('edts',mp4Box('elst',edit))));}
test('native movie window excludes encoded frames outside the presentation edit',()=>{
 const seconds=mp4PresentationDuration(movieWithEdit());assert.equal(seconds,10.68);
 const frames=Array.from({length:268},(_,i)=>presentationSample((i+1)/25,1/25,seconds)).filter(Boolean);
 assert.equal(frames.length,266);assert.equal(presentationSample(10.68,.04,seconds),null);
 const partial=presentationSample(-.02,.04,seconds);assert.equal(partial.time,0);assert.ok(Math.abs(partial.duration-.02)<1e-8);
 assert.throws(()=>mp4PresentationDuration(movieWithEdit(2)),/Complex/);assert.throws(()=>mp4PresentationDuration(movieWithEdit(1,131072)),/Unsupported/);
});

test('visual guard rejects a mismatched or replaced frame and permits small encoder noise',()=>{
 const a=new Uint8ClampedArray(64*64*4),b=new Uint8ClampedArray(a.length),c=new Uint8ClampedArray(a.length);
 for(let i=0;i<a.length;i+=4){a[i]=a[i+1]=a[i+2]=64+i/128%64;a[i+3]=255;b[i]=a[i]+1;b[i+1]=a[i+1];b[i+2]=a[i+2];b[i+3]=255;c[i]=c[i+1]=c[i+2]=255;c[i+3]=255;}
 assert.equal(compareFrameSignature(a,a).pass,true);assert.equal(compareFrameSignature(a,b).pass,true);assert.equal(compareFrameSignature(a,c).pass,false);assert.throws(()=>compareFrameSignature(a,[]));
});
