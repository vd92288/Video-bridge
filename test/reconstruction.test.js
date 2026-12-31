import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SOURCE,FIXTURES,pickFixture,MAX_BYTES,chooseMime,outputName,validateSource,validateOutput} from '../public/reconstruction.js';
test('reconstruction prototype selects the fixed publisher-direct silent source and supported video format',()=>{
 assert.equal(new URL(SOURCE).hostname,'assets.science.nasa.gov');
 assert.equal(chooseMime(x=>x==='video/mp4'),'video/mp4');
 assert.equal(chooseMime(x=>x==='video/webm;codecs=vp8'),'video/webm;codecs=vp8');
 assert.equal(chooseMime(()=>false),'');
 assert.equal(outputName('video/mp4;codecs=avc1'),'VideoBridge-rebuilt-NASA.mp4');
 assert.equal(outputName('video/webm;codecs=vp8'),'VideoBridge-rebuilt-NASA.webm');
});
test('reconstruction rejects unexpected dimensions/duration and undersampled or oversized output',()=>{
 assert.doesNotThrow(()=>validateSource({duration:12.178833,videoWidth:1280,videoHeight:720}));
 for(const m of [{duration:0,videoWidth:1280,videoHeight:720},{duration:999,videoWidth:1280,videoHeight:720},{duration:12,videoWidth:1920,videoHeight:1080}])assert.throws(()=>validateSource(m));
 assert.doesNotThrow(()=>validateOutput(3_279_433,365));
 for(const [bytes,frames] of [[0,365],[MAX_BYTES+1,365],[200_000,2],[1000,NaN]])assert.throws(()=>validateOutput(bytes,frames));
});


test('second publisher test source is distinct, explicitly bounded, and not a social URL',()=>{
 assert.equal(pickFixture('boat'),FIXTURES.boat);
 assert.notEqual(FIXTURES.boat.url,FIXTURES.nasa.url);
 assert.match(FIXTURES.boat.url,/boat_near_sacramento\.mp4$/);
 for(const invalid of ['https://evil.test/', 'constructor','__proto__','facebook'])assert.equal(pickFixture(invalid),null);
 assert.doesNotThrow(()=>validateSource({duration:18.4,videoWidth:1280,videoHeight:720},FIXTURES.boat));
 assert.throws(()=>validateSource({duration:12.178833,videoWidth:1280,videoHeight:720},FIXTURES.boat));
 assert.throws(()=>validateOutput(1_000_000,100,FIXTURES.boat));
 assert.doesNotThrow(()=>validateOutput(4_000_000,500,FIXTURES.boat));
 assert.equal(outputName('video/mp4','boat'),'VideoBridge-rebuilt-USGS-boat.mp4');
});
