import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {server} from '../server.js';
import {once} from 'node:events';
import {watchDestination} from '../public/watch-entry.js';
const read=f=>fs.readFileSync(new URL('../public/'+f,import.meta.url),'utf8');
const pages=['index.html','viewer.html','public-player.html'];
for(const page of pages){
 const html=read(page);
 test(page+' discloses provider connection and login before loading',()=>{
  const notice=html.match(/<p id="(?:watch|public)Privacy"[^>]*>(.*?)<\/p>/s)?.[1];
  assert.ok(notice);assert.match(notice,/No Video Bridge account needed/);assert.match(notice,/IP address and browser information/);assert.match(notice,/cookies,? or require a login/);
  assert.ok(html.indexOf(notice)<(html.indexOf('id="publicFrameHost"')<0?html.length:html.indexOf('id="publicFrameHost"')));
 });
 test(page+' link entry is accessible and does not autocorrect URL',()=>{
  const input=html.match(/<input id="(?:watchUrl|publicVideoUrl)"[^>]*>/)?.[0];
  assert.match(input,/aria-describedby="(?:watch|public)Privacy"/);assert.match(input,/autocapitalize="none"/);assert.match(input,/spellcheck="false"/);
 });
 test(page+' has no eager external iframe, script, preload or image',()=>{
  assert.doesNotMatch(html,/<iframe\b/i);assert.doesNotMatch(html,/<(?:script|img|link)\b[^>]*(?:src|href)="https?:\/\//i);
 });
}
test('home no longer promises privacy or platform-login bypass',()=>{assert.doesNotMatch(read('index.html'),/PRIVATE BY DESIGN|No platform login/i);assert.match(read('index.html'),/No Video Bridge account/);});
test('closing a player does not imply erasure of provider data',()=>assert.match(read('public-player.html'),/does not remove information already sent/));
test('canonical navigation strips tracking without opening provider',()=>{
 const dest=watchDestination('https://www.facebook.com/share/r/1LJjerB1Kz/?mibextid=personal-token');
 const url=new URL(dest,'https://bridge.test');assert.equal(url.origin,'https://bridge.test');assert.equal(url.searchParams.get('url'),'https://www.facebook.com/share/r/1LJjerB1Kz/');assert.doesNotMatch(dest,/personal-token/);
});
test('playback iframe retains required origin, never full referrer URL',()=>{assert.match(read('public-player.js'),/frame\.referrerPolicy='strict-origin'/);assert.doesNotMatch(read('public-player.js'),/frame\.referrerPolicy='(?:unsafe-url|strict-origin-when-cross-origin)'/);});
test('actual HTTP privacy boundary: player and widget origin-only; home and analysis no-referrer',async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 try{
  for(const page of ['/','/viewer.html','/detector.html']){const r=await fetch(base+page);assert.equal(r.status,200);assert.equal(r.headers.get('referrer-policy'),'no-referrer');await r.arrayBuffer();}
  const player=await fetch(base+'/public-player.html?url='+encodeURIComponent('https://www.youtube.com/watch?v=jS9889YfsPs'));assert.equal(player.status,200);assert.equal(player.headers.get('referrer-policy'),'strict-origin');assert.match(await player.text(),/meta name="referrer" content="strict-origin"/);
  const widget=await fetch(base+'/public-widget.html?url='+encodeURIComponent('https://www.instagram.com/reel/DW6MVDDDbh1/'));assert.equal(widget.status,200);assert.equal(widget.headers.get('referrer-policy'),'strict-origin');assert.match(widget.headers.get('content-security-policy'),/sandbox allow-scripts allow-forms allow-popups allow-presentation/);assert.match(await widget.text(),/meta name="referrer" content="strict-origin"/);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
