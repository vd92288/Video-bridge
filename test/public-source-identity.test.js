import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePublicEmbed,parsePlayerInput,publicPlayerPrefill,verifyPublicEmbed,resolvePublicShare} from '../public/public-embed.js';
import {watchDestination} from '../public/watch-entry.js';
const a='jfmXknX3t_4',b='jNQXAC9IVRw',p='1259297086299723',q='10152454700553553';
test('YouTube ordinary mobile and short URL variants still normalize tracking safely',()=>{
 for(const url of [' https://m.youtube.com/watch?v='+a+'&si=tracking&t=5 ','HTTPS://youtu.be/'+a+'?si=demo','https://www.youtube.com/watch/?v='+a+'#foo','https://youtu.be/'+a+'?v='+a])assert.equal(parsePublicEmbed(url).sourceUrl,'https://www.youtube.com/watch?v='+a);
 assert.equal(parsePublicEmbed('https://www.youtube.com/shorts/'+a+'?si=demo').sourceUrl,'https://www.youtube.com/shorts/'+a);
});
test('duplicate identical and conflicting YouTube query identities are rejected including encoded parameter names',()=>{
 for(const url of ['https://www.youtube.com/watch?v='+a+'&v='+b,'https://www.youtube.com/watch?v='+a+'&v='+a,'https://www.youtube.com/watch?v='+a+'&%76='+b]){
  assert.throws(()=>parsePlayerInput(url),/conflicting or repeated video IDs/);
  assert.equal(publicPlayerPrefill('?'+new URLSearchParams({url})), '');
  assert.throws(()=>watchDestination(url),/conflicting or repeated video IDs/);
 }
});
test('path video ID cannot conflict with explicit query ID',()=>{
 for(const url of ['https://youtu.be/'+a+'?v='+b,'https://www.youtube.com/shorts/'+a+'?v='+b,'https://www.facebook.com/reel/'+p+'/?v='+q])assert.throws(()=>parsePlayerInput(url),/conflicting or repeated video IDs/);
});
test('Facebook watch and video.php reject repeated IDs but preserve valid variants',()=>{
 for(const route of ['watch/','video.php']){assert.throws(()=>parsePlayerInput('https://m.facebook.com/'+route+'?v='+p+'&v='+q),/conflicting or repeated video IDs/);
 assert.equal(parsePublicEmbed('https://m.facebook.com/'+route+'?v='+p+'&ref=foo').sourceUrl,'https://www.facebook.com/video.php?v='+p);}
 assert.equal(parsePublicEmbed('https://www.facebook.com/reel/'+p+'/?v='+p).id,p);
});
test('URL normalization cannot silently turn dot, encoded or repeated path segments into accepted video routes',()=>{
 for(const url of ['https://www.youtube.com/hidden/../watch?v='+a,'https://www.youtube.com/hidden/%2e%2e/watch?v='+a,'https://www.youtube.com//watch?v='+a,'https://www.youtube.com/./watch?v='+a,'https://www.face\tbook.com/reel/'+p+'/',String.raw`https://www.youtube.com\watch?v=`+a,'https://%77ww.youtube.com/watch?v='+a,'https://www.facebook.com/ignored/../share/v/181GduKLPn/'])assert.throws(()=>parsePlayerInput(url),/ambiguous paths/);
});
test('normal tracking with URL encoded query values is not confused with encoded path',()=>{
 const url='https://www.instagram.com/reel/DW6MVDDDbh1/?igsh=abc%2Fdef%3D';
 assert.equal(parsePublicEmbed(url).sourceUrl,'https://www.instagram.com/reel/DW6MVDDDbh1/');
 const share='https://www.facebook.com/share/v/181GduKLPn/?mibextid=abc%2Fdef';
 assert.equal(parsePlayerInput(share).sourceUrl,'https://www.facebook.com/share/v/181GduKLPn/');
 assert.throws(()=>parsePlayerInput(share+'&v='+p),/also contains a video ID/);
});
test('share resolver accepts direct relative same-provider redirect and rejects ambiguous redirect before second call',async()=>{
 const share=parsePlayerInput('https://www.facebook.com/share/v/181GduKLPn/');
 const response=location=>new Response(null,{status:302,headers:{location}});
 assert.equal((await resolvePublicShare(share,async()=>response('/reel/'+p+'/?rdid=tracking'))).sourceUrl,'https://www.facebook.com/reel/'+p+'/');
 for(const location of ['/hidden/../reel/'+p+'/','/hidden/%2E%2E/reel/'+p+'/','/reel/'+p+'/?v='+q]){
  let calls=0;await assert.rejects(resolvePublicShare(share,async()=>{calls++;return response(location);}),/did not redirect/);assert.equal(calls,1);
 }
});
test('identity conflict is rejected before any provider network fetch',async()=>{
 let calls=0;await assert.rejects(verifyPublicEmbed('https://www.facebook.com/watch?v='+p+'&v='+q,async()=>{calls++;throw Error('Unexpected provider call');}),/conflicting or repeated video IDs/);assert.equal(calls,0);
});

test('documented single-video YouTube embed links use fixed safe playback parameters',()=>{
 const url='https://www.youtube.com/embed/M7lc1UVf-VE?autoplay=1&origin=https%3A%2F%2Fexample.com&controls=0&enablejsapi=1';
 const p=parsePublicEmbed(url);assert.equal(p.sourceUrl,'https://www.youtube.com/watch?v=M7lc1UVf-VE');assert.equal(p.embedUrl,'https://www.youtube.com/embed/M7lc1UVf-VE?autoplay=0&playsinline=1&controls=1');
 assert.equal(publicPlayerPrefill('?'+new URLSearchParams({url})),p.sourceUrl);
 assert.equal(parsePublicEmbed(p.sourceUrl).embedUrl,p.embedUrl);
});
test('publisher live video route keeps its source identity without promising stream availability',async()=>{
 const url='https://youtube.com/live/8pmJldMPRE0?si=tracking';
 const p=parsePublicEmbed(url);assert.equal(p.sourceUrl,'https://www.youtube.com/live/8pmJldMPRE0');assert.equal(p.liveLink,true);
 assert.equal(p.embedUrl,'https://www.youtube.com/embed/8pmJldMPRE0?autoplay=0&playsinline=1&controls=1');
 assert.equal((await verifyPublicEmbed(url,async()=>assert.fail('no provider request needed'))).eligibility,'provider_player_only');
 assert.equal(publicPlayerPrefill('?'+new URLSearchParams({url})),p.sourceUrl);
});
test('reject ambiguous live/embed routes, playlist-only embed and unrelated hosts',()=>{
 for(const raw of ['https://www.youtube.com/live/'+a+'?v='+b,'https://www.youtube.com/embed/'+a+'?v='+a+'&v='+a,'https://www.youtube.com/embed/'+a+'?playlist='+b,'https://www.youtube.com/embed/'+a+'?list=PLfake','https://www.youtube.com/embed?listType=playlist&list=PLfake','https://www.youtube.com/live/'+a+'/extra','https://www.youtube.com/@channel/live','https://www.youtube.com/encoded/%2e%2e/embed/'+a,'https://youtube.com.evil.test/live/'+a,'https://youtu.be/watch?v='+a,'https://www.youtube-nocookie.com/embed/'+a])assert.throws(()=>parsePlayerInput(raw));
});
