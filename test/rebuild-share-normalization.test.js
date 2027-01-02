import {test} from 'node:test';import assert from 'node:assert/strict';
import {normalizeCreatorShare,socialPost,socialEligibility} from '../social-creator-source.js';
import {rebuildShareInput,rebuildEligibilityHint,resolveRebuildShare,inspectRebuildSource,fetchRebuildSource} from '../public/rebuild-link.js';
const tt='https://vm.tiktok.com/ZMfixture/',fb='https://www.facebook.com/share/v/Example123/';
const ttFull='https://www.tiktok.com/@creator/video/1234567890123456789',fbFull='https://www.facebook.com/creator/videos/987654321/';
const redirect=location=>new Response(null,{status:302,headers:{location}});
test('TikTok share accepted only as explicit bounded HEAD normalization; readiness still denied',async()=>{
 let calls=0;const v=await normalizeCreatorShare(tt+'?tracking=discard',async(url,o)=>{
  calls++;assert.equal(url,tt);assert.equal(o.method,'HEAD');assert.equal(o.redirect,'manual');assert.equal(o.credentials,'omit');return redirect(ttFull+'?x=discard');
 });
 assert.equal(calls,1);assert.deepEqual(v,{provider:'tiktok',sourceUrl:ttFull});
 assert.equal(socialEligibility(socialPost(v.sourceUrl),{}).ready,false);
});
test('Facebook share normalized to exact full video, not media URL',async()=>{
 let calls=0;const v=await normalizeCreatorShare(fb,async(url,o)=>{calls++;assert.equal(url,fb);assert.equal(o.method,'HEAD');assert.equal(o.credentials,'omit');return redirect(fbFull);});
 assert.deepEqual(v,{provider:'facebook',sourceUrl:fbFull});assert.equal(calls,1);assert.equal(socialEligibility(socialPost(v.sourceUrl),{}).ready,false);
});
test('cross-provider or arbitrary direct MP4 redirects refused before following',async()=>{
 for(const dest of [fbFull,'https://creator.example.test/file.mp4']){let calls=0;await assert.rejects(normalizeCreatorShare(tt,async()=>{calls++;return redirect(dest);}),/did not redirect/);assert.equal(calls,1);}
});
test('Facebook login and HTML responses do not become canonical posts',async()=>{
 for(const result of [redirect('https://www.facebook.com/login/'),new Response('<html/>',{status:200,headers:{'content-type':'text/html'}})]){let calls=0;await assert.rejects(normalizeCreatorShare(fb,async()=>{calls++;return result;}),/did not redirect/);assert.equal(calls,1);}
});
test('redirect loop and fourth-hop refusal enforce bounded requests',async()=>{
 let calls=0;await assert.rejects(normalizeCreatorShare(tt,async()=>{calls++;return redirect(tt);}),/did not redirect/);assert.equal(calls,1);
 calls=0;await assert.rejects(normalizeCreatorShare(tt,async()=>redirect('https://vm.tiktok.com/ZMnext'+(++calls)+'/')),/did not redirect/);assert.equal(calls,3);
});
test('full post, invalid host, ambiguous share ID and non-HTTPS never trigger normalization requests',async()=>{
 for(const url of [ttFull,'https://vm.tiktok.com.evil.test/ZMfixture/',fb+'?v=987654321','http://vm.tiktok.com/ZMfixture/']){
  assert.equal(rebuildShareInput(url),null);await assert.rejects(normalizeCreatorShare(url,()=>assert.fail('Unexpected fetch')));
 }
});
test('client canonical response validation and second verification are separate network steps',async()=>{
 const original=globalThis.fetch;let calls=0;try{
  globalThis.fetch=async(url,o)=>{calls++;assert.equal(url,'/api/social-rebuild-normalize');assert.deepEqual(JSON.parse(o.body),{url:tt});return Response.json({provider:'tiktok',sourceUrl:ttFull});};
  assert.match(rebuildEligibilityHint(tt),/Resolve shared link/);
  assert.equal(await resolveRebuildShare(tt),ttFull);assert.equal(calls,1);
  globalThis.fetch=async(url)=>{calls++;assert.match(url,/^\/api\/social-rebuild-status/);assert.equal(new URL(url,'https://test.invalid').searchParams.get('url'),ttFull);return Response.json({provider:'tiktok',ready:false,reason:'Not registered'});};
  await assert.rejects(inspectRebuildSource(ttFull),/Not registered/);assert.equal(calls,2);
 }finally{globalThis.fetch=original;}
});
test('client rejects wrong provider, noncanonical response and another share link',async()=>{
 const original=globalThis.fetch;try{
 for(const result of [{provider:'facebook',sourceUrl:fbFull},{provider:'tiktok',sourceUrl:ttFull+'?tracking=1'},{provider:'tiktok',sourceUrl:tt}]){globalThis.fetch=async()=>Response.json(result);await assert.rejects(resolveRebuildShare(tt));}
 }finally{globalThis.fetch=original;}
});
test('aborted normalization no follow-up calls and cannot be used directly for source fetch',async()=>{
 const a=new AbortController();a.abort();await assert.rejects(normalizeCreatorShare(tt,()=>assert.fail('Unexpected fetch'),a.signal),/cancelled/);
 const original=globalThis.fetch;try{globalThis.fetch=()=>assert.fail('Unexpected fetch');await assert.rejects(inspectRebuildSource(tt));await assert.rejects(fetchRebuildSource(tt));}finally{globalThis.fetch=original;}
});
test('actual rebuild form resolves on submit, updates field and requires explicit second submit',async()=>{
 const saved=Object.fromEntries(['document','addEventListener','Option','fetch'].map(k=>[k,globalThis[k]]));
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,{value:'',className:'status',textContent:'',hidden:false,attrs:{},events:{},addEventListener(k,fn){this.events[k]=fn;},pause(){},load(){},removeAttribute(k){delete this.attrs[k];},replaceChildren(){this.value='';}});return els.get(id);};
 const calls=[];
 try{
 globalThis.document={getElementById:get};globalThis.addEventListener=()=>{};globalThis.Option=class{constructor(text,value){this.text=text;this.value=value;}};
 globalThis.fetch=async(url)=>{calls.push(url);if(url==='/api/social-rebuild-normalize')return Response.json({provider:'tiktok',sourceUrl:ttFull});if(url.startsWith('/api/social-rebuild-status'))return Response.json({ready:false,provider:'tiktok',reason:'Not registered'});assert.fail('Unexpected media fetch');};
 await import('../public/rebuild-link.js?share-form');
 const field=get('linkRebuildUrl'),form=get('linkRebuildForm'),start=get('linkRebuildStart'),status=get('linkRebuildStatus'),save=get('linkRebuildSave');
 field.value=tt;field.events.input();assert.equal(start.textContent,'Resolve shared link');assert.equal(calls.length,0);
 await form.events.submit({preventDefault(){}});assert.deepEqual(calls,['/api/social-rebuild-normalize']);assert.equal(field.value,ttFull);assert.equal(start.textContent,'Rebuild video');assert.match(status.textContent,/Press Rebuild video/);assert.equal(save.attrs.href,undefined);
 await form.events.submit({preventDefault(){}});assert.equal(calls.length,2);assert.match(calls[1],/^\/api\/social-rebuild-status/);assert.match(status.textContent,/Not registered/);assert.equal(save.attrs.href,undefined);
 }finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
