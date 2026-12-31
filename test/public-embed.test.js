import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePublicEmbed,verifyPublicEmbed,publicPlayerPrefill} from '../public/public-embed.js';
import {server} from '../server.js';
test('public player supports canonical user links, strips unrelated URL data, disables autoplay',()=>{
 const y=parsePublicEmbed('https://youtu.be/SHreSTkLR7E?si=unnecessary');assert.equal(y.sourceUrl,'https://www.youtube.com/watch?v=SHreSTkLR7E');assert.match(y.embedUrl,/autoplay=0/);
 const tt=parsePublicEmbed('https://www.tiktok.com/@scout2015/video/6718335390845095173?foo=bar');assert.equal(tt.provider,'tiktok');assert.match(tt.embedUrl,/autoplay=0/);
 const f=parsePublicEmbed('https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/');
 assert.equal(f.provider,'facebook');const frame=new URL(f.embedUrl);
 assert.equal(frame.origin,'https://www.facebook.com');assert.equal(frame.pathname,'/plugins/video.php');
 assert.equal(frame.searchParams.get('href'),f.sourceUrl);assert.equal(frame.searchParams.get('show_text'),'0');assert.equal(frame.searchParams.get('autoplay'),null);
 const reel=parsePublicEmbed('https://www.facebook.com/reel/123456789012/?foo=bar');assert.equal(new URL(reel.embedUrl).searchParams.get('href'),reel.sourceUrl);
 assert.equal(parsePublicEmbed('https://www.instagram.com/reel/AbCdEf12345/?igsh=ignored').sourceUrl,'https://www.instagram.com/reel/AbCdEf12345/');
 assert.equal(parsePublicEmbed('https://twitter.com/user/status/1234567890123456789/video/1?abc=1').sourceUrl,'https://x.com/user/status/1234567890123456789');
});
test('rejects deceptive hosts, credentials, arbitrary remote links, short share routes and encoded paths',()=>{
 for(const u of ['http://youtu.be/SHreSTkLR7E','https://youtube.com@evil.test/watch?v=SHreSTkLR7E','https://evil.test/youtube.com/watch?v=SHreSTkLR7E','https://facebook.com.evil.test/a/videos/123456789','https://www.instagram.com/reel/%3Cscript%3E/','https://www.facebook.com:444/a/videos/123456789','https://fb.watch/abcdef','https://www.youtube.com/shorts/SHreSTkLR7E','https://www.tiktok.com/@scout2015','https://www.instagram.com/stories/user/123456','https://www.facebook.com/','javascript:alert(1)'])assert.throws(()=>parsePublicEmbed(u),u);
});
test('only fixed official Meta embed endpoints are queried without credentials and markup is not returned',async()=>{
 const f=await verifyPublicEmbed('https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/',async(url,opts)=>{
  const u=new URL(url);assert.equal(u.origin,'https://graph.facebook.com');assert.equal(u.pathname,'/v27.0/oembed_video');assert.equal(u.searchParams.get('access_token'),null);assert.equal(u.searchParams.get('omitscript'),'true');assert.equal(opts.redirect,'error');return {ok:true,json:async()=>({provider_name:'Facebook',html:'<div>Remote markup</div>'})};
 });
 assert.equal(f.eligibility,'embed_markup_available');assert.equal(f.html,undefined);
 const i=await verifyPublicEmbed('https://www.instagram.com/p/fA9uwTtkSN/',async(url)=>{assert.match(url,/instagram_oembed/);return {ok:true,json:async()=>({provider_name:'Instagram',html:'<blockquote>Remote HTML</blockquote>'})};});assert.equal(i.eligibility,'embed_markup_available');
});
test('provider failure is surfaced; no credential retry or raw media fetch',async()=>{
 let attempts=0;await assert.rejects(verifyPublicEmbed('https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/',async()=>{attempts++;return {ok:false,status:403};}),/HTTP 403/);assert.equal(attempts,1);
 await assert.rejects(verifyPublicEmbed('https://www.instagram.com/p/fA9uwTtkSN/',async()=>({ok:true,json:async()=>({provider_name:'Other',html:'<script>x</script>'})})),/supported embed markup/);
 const t=await verifyPublicEmbed('https://www.tiktok.com/@scout2015/video/6718335390845095173',async()=>assert.fail('No network request for deterministic player'));assert.equal(t.eligibility,'provider_player_only');
});
test('public player and widget isolate provider sources and do not loosen analysis CSP',async t=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 const main=await fetch(base+'/');assert.match(main.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.doesNotMatch(main.headers.get('content-security-policy'),/facebook\.com|youtube\.com/);
 const player=await fetch(base+'/public-player.html');assert.equal(player.status,200);assert.equal(player.headers.get('referrer-policy'),'strict-origin-when-cross-origin');assert.match(player.headers.get('content-security-policy'),/frame-src 'self' https:\/\/www.youtube.com https:\/\/www.tiktok.com https:\/\/www.facebook.com/);assert.match(await player.text(),/Load public player/);
 const widget=await fetch(base+'/public-widget.html?'+new URLSearchParams({url:'https://www.instagram.com/p/fA9uwTtkSN/'}));assert.equal(widget.status,200);assert.match(widget.headers.get('content-security-policy'),/sandbox allow-scripts/);assert.doesNotMatch(widget.headers.get('content-security-policy'),/allow-same-origin/);assert.match(await widget.text(),/instagram-media/);
 assert.equal((await fetch(base+'/public-widget.html?'+new URLSearchParams({url:'https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/'}))).status,400);
 assert.equal((await fetch(base+'/public-widget.html?'+new URLSearchParams({url:'https://evil.test/'}))).status,400);
 const route=await fetch(base+'/api/public-embed',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://youtu.be/SHreSTkLR7E'})});assert.equal(route.status,200);assert.equal((await route.json()).provider,'youtube');
});


test('shared test links prefill only canonical public URLs; invalid or duplicate inputs are rejected',()=>{
 const q=x=>'?' + new URLSearchParams({url:x});
 assert.equal(publicPlayerPrefill(q('https://youtu.be/jfmXknX3t_4?si=ignore')),'https://www.youtube.com/watch?v=jfmXknX3t_4');
 assert.equal(publicPlayerPrefill(q('https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/')),'https://www.facebook.com/FacebookDevelopers/videos/10152454700553553/');
 for(const s of ['',q('https://evil.test/'),q('https://user:pass@youtube.com/watch?v=jfmXknX3t_4'),'?url=https%3A%2F%2Fyoutu.be%2FjfmXknX3t_4&url=https%3A%2F%2Fyoutu.be%2FSHreSTkLR7E'])assert.equal(publicPlayerPrefill(s),'');
});


test('Facebook URL variants are canonicalized before constructing fixed provider iframe',()=>{
 for(const source of ['https://m.facebook.com/foo/videos/123456789?tracking=secret','https://www.facebook.com/watch/?v=123456789&autoplay=true','https://www.facebook.com/reel/123456789/']){
  const parsed=parsePublicEmbed(source),u=new URL(parsed.embedUrl);
  assert.equal(u.origin,'https://www.facebook.com');assert.equal(u.pathname,'/plugins/video.php');
  assert.equal(u.searchParams.get('href'),parsed.sourceUrl);assert.deepEqual([...u.searchParams.keys()],['href','show_text','width']);
  assert.doesNotMatch(parsed.sourceUrl,/tracking|autoplay/);
 }
});
