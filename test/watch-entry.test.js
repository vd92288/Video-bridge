import {test} from 'node:test';
import assert from 'node:assert/strict';
import {watchDestination} from '../public/watch-entry.js';
import {publicPlayerPrefill} from '../public/public-embed.js';
test('watch entry normalizes links and shares only canonical URL with the player',()=>{
 for(const [link,expected] of [
 ['https://youtu.be/jNQXAC9IVRw?si=tracking','https://www.youtube.com/watch?v=jNQXAC9IVRw'],
 ['https://www.facebook.com/share/v/181GduKLPn/?mibextid=tracking','https://www.facebook.com/share/v/181GduKLPn/'],
 ['https://www.instagram.com/reel/AbCdEf12345/?igsh=secret','https://www.instagram.com/reel/AbCdEf12345/'],
 ['https://vm.tiktok.com/TTPdA82Fmp/?x=1','https://vm.tiktok.com/TTPdA82Fmp/'],
 ['https://x.com/NASARain/status/1151539201621536768/video/1?s=20','https://x.com/NASARain/status/1151539201621536768']
 ]){const target=new URL(watchDestination(link),'https://local.test');assert.equal(target.origin,'https://local.test');assert.equal(target.pathname,'/public-player.html');assert.equal(publicPlayerPrefill(target.search),expected);}
});
test('watch entry rejects arbitrary, credentialed, gated and deceptive URLs',()=>{
 for(const link of ['https://example.com/video.mp4','https://user:password@youtube.com/watch?v=jNQXAC9IVRw','https://facebook.com/login/','https://youtube.com.evil.test/watch?v=jNQXAC9IVRw','javascript:alert(1)',''])assert.throws(()=>watchDestination(link));
});

import {playerSharePath} from '../public/public-embed.js';
test('current player link uses only a validated canonical post (or unresolved share route) and never autoplay',()=>{
 const first=new URL(playerSharePath('https://www.facebook.com/NASA/videos/10155497958441772/?tracking=demo'),'https://local.test');
 const next=new URL(playerSharePath('https://www.tiktok.com/@murray.state.univ/video/7597489454021872951?autoplay=1'),'https://local.test');
 assert.equal(first.searchParams.get('url'),'https://www.facebook.com/NASA/videos/10155497958441772/');
 assert.equal(next.searchParams.get('url'),'https://www.tiktok.com/@murray.state.univ/video/7597489454021872951');
 assert.deepEqual([...next.searchParams.keys()],['url']);
 assert.notEqual(first.href,next.href);
 assert.equal(publicPlayerPrefill(next.search),next.searchParams.get('url'));
 assert.throws(()=>playerSharePath('https://evil.test/'));
});

import {FIXTURES,approvedOriginalDestination} from '../public/frame-core.js';
test('only exact preverified publisher media and reference URLs use local original viewer',()=>{
 for(const f of Object.values(FIXTURES)){
  for(const url of [f.url,f.reference,' '+f.url+' ']){
   const path=approvedOriginalDestination(url);assert.equal(path,'/original-player.html?source='+f.id);assert.equal(watchDestination(url),path);
  }
  for(const bad of [f.url+'?x=1',f.url+'#x',f.reference+'?x=1',f.url.replace('https://','http://'),f.url.replace('https://','https://user@')]){
   assert.equal(approvedOriginalDestination(bad),null);assert.throws(()=>watchDestination(bad));
  }
 }
 for(const arbitrary of ['https://example.com/test.mp4','https://science.nasa.gov/asset/other/','https://assets.science.nasa.gov/unapproved.mp4','https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/unapproved.mp4']){
   assert.equal(approvedOriginalDestination(arbitrary),null);assert.throws(()=>watchDestination(arbitrary));
 }
});

import fs from 'node:fs/promises';
test('viewing entry prioritizes exact whole-file save, labels re-encode as separate and disables mobile text autocorrection',async()=>{
 const html=await fs.readFile('public/viewer.html','utf8');
 assert.match(html,/Save the whole original/);
 assert.match(html,/Verify it, then watch or save the whole file without changing any frame/);
 assert.match(html,/Re-encode \(test only\)/);
 assert.match(html,/re-encoding is a separate two-source experiment that can change pixels/i);
 for(const id of ['watchUrl','rebuildUrl']){
  const input=html.match(new RegExp('<input id="'+id+'"[^>]+>'))?.[0];
  assert.match(input,/autocapitalize="none"/);assert.match(input,/spellcheck="false"/);
 }
});
