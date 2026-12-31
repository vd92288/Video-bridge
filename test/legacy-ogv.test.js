import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recognizedVideoContentType} from '../server.js';
test('publisher application/ogg on an explicit OGV video path is served as video/ogg',()=>{
 assert.equal(recognizedVideoContentType('application/ogg','/wikipedia/commons/1/17/Apollo8Launch.ogv'),'video/ogg');
 assert.equal(recognizedVideoContentType('application/octet-stream','/clip.ogv'),'video/ogg');
 assert.equal(recognizedVideoContentType('video/ogg; codec=theora','/file'),'video/ogg');
});
test('do not infer video from ambiguous or explicit audio Ogg sources',()=>{
 for(const [h,p] of [['application/ogg','/audio.ogg'],['application/ogg','/audio.oga'],['audio/ogg','/file.ogv'],['application/octet-stream','/audio.ogg'],['text/html','/file.ogv']])assert.equal(recognizedVideoContentType(h,p),null);
});
