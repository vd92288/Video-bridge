import {test} from 'node:test';
import assert from 'node:assert/strict';
import {youtubeEvidenceLinks} from '../public/youtube-evidence.js';
const url='https://www.youtube.com/watch?v=-lmhapQ0Glk';
test('builds click-to-verify links from timeline start times without copying model URLs',()=>{
  const text='Summary was at 12:37.\n- **00:05 - 00:20:** ice\n- **00:31:** title\n1. 1:10 — walking\n- **1:10:** duplicate\n- [01:30] credits\n- 01:99 bogus\n- 00:07:88 invalid\n- [link](https://evil.example/00:02)';
  const links=youtubeEvidenceLinks(url,text);
  assert.deepEqual(links.map(l=>l.seconds),[5,31,70,90]);
  assert.equal(links[0].url,url+'&t=5s');
  for(const link of links)assert.equal(new URL(link.url).origin,'https://www.youtube.com');
});
test('rejects spoofed, malformed and noncanonical source links',()=>{
  for(const bad of ['https://youtube.com.evil.test/watch?v=-lmhapQ0Glk','https://www.youtube.com@evil.test/watch?v=-lmhapQ0Glk','https://www.youtube.com/watch?v=bad','https://www.youtube.com/shorts/-lmhapQ0Glk','javascript:alert(1)',null]){
    assert.deepEqual(youtubeEvidenceLinks(bad,'- 00:05: text'),[]);
  }
});
test('limits excessive timestamps and accepts hour-form playback time',()=>{
  const text=['- 1:02:03: observation',...Array.from({length:25},(_,i)=>'- 00:'+String(i).padStart(2,'0')+': detail')].join('\n');
  const links=youtubeEvidenceLinks(url,text);assert.equal(links.length,20);assert.equal(links[0].seconds,3723);
});

test('links the representative observation time, not its approximate scene boundary',()=>{
  const text='- **00:42:** underwater view (approximate scene range 00:35–00:49)\n- **00:26:** title card (approximate scene range 00:23–00:31)';
  const links=youtubeEvidenceLinks(url,text);
  assert.deepEqual(links.map(l=>l.seconds),[42,26]);
  assert.equal(links[0].url,url+'&t=42s');
});
