import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SOURCE,MAX_BYTES,chooseMime,outputName,validateSource,validateOutput} from '../public/reconstruction.js';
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
