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
