import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {canonicalRebuildInput,rebuildLinkPath,inspectRebuildLinkPrefill} from '../public/rebuild-entry.js';
import {rebuildEligibilityHint} from '../public/rebuild-link.js';
import {FIXTURES} from '../public/frame-core.js';
const fb='https://www.facebook.com/reel/29870017409276949/';
const tt='https://www.tiktok.com/@scout2015/video/6718335390845095173';
function round(raw,expected){const url=new URL(rebuildLinkPath(raw),'https://local.example');assert.equal(url.origin,'https://local.example');assert.equal(url.pathname,'/rebuild-link.html');assert.deepEqual([...url.searchParams.keys()],['url']);assert.equal(url.searchParams.get('url'),expected);assert.deepEqual(inspectRebuildLinkPrefill(url.search),{sourceUrl:expected,invalid:false});}
test('Facebook full reel handoff strips tracking and preserves exact ID',()=>round(fb+'?mibextid=secret',fb));
test('Facebook shared link handoff preserves only safe share token, not assumed video ID',()=>round('https://www.facebook.com/share/v/1FiFTy3eio/?tracking=secret','https://www.facebook.com/share/v/1FiFTy3eio/'));
test('TikTok full video handoff strips tracking and keeps exact video ID',()=>round(tt+'?autoplay=1&tracking=secret',tt));
test('TikTok share handoff leaves explicit resolve step',()=>{const u='https://vm.tiktok.com/ZMfixture/';round(u+'?tracking=secret',u);assert.match(rebuildEligibilityHint(u),/Resolve shared link/);});
test('YouTube handoff retains one video ID without autoplay flags',()=>round('https://youtu.be/hPDyMO1wiPE?autoplay=1&si=secret','https://www.youtube.com/watch?v=hPDyMO1wiPE'));
test('X public video-post handoff preserves exact canonical post URL',()=>round('https://twitter.com/NASARain/status/1151539201621536768/video/1?s=20','https://x.com/NASARain/status/1151539201621536768'));
test('Existing verified publisher and Commons paths are usable without any provider call',()=>{
 round('https://www.usgs.gov/media/videos/sf-bay-delta-shoreline','https://www.usgs.gov/media/videos/sf-bay-delta-shoreline');
 const commons='https://commons.wikimedia.org/wiki/File:Approaching_the_Garip_Islands_by_boat.webm';round(commons,commons);
 round(FIXTURES.boat.url,FIXTURES.boat.reference);
});
test('Unsupported Instagram, direct media, account links and fake hosts do not get a rebuild handoff',()=>{
 for(const link of ['https://www.instagram.com/reel/AbCdEf12345/','https://example.com/file.mp4','https://www.facebook.com/login/','https://www.tiktok.com/@creator','https://facebook.com.evil.test/reel/12345/','javascript:alert(1)','https://user:pass@facebook.com/reel/12345/']){assert.equal(canonicalRebuildInput(link),null);assert.throws(()=>rebuildLinkPath(link));}
});
test('Conflicting Facebook or YouTube video IDs cannot carry a rebuild link',()=>{
 for(const link of [fb+'?v=111111111','https://www.youtube.com/watch?v=hPDyMO1wiPE&v=jS9889YfsPs'])assert.equal(canonicalRebuildInput(link),null);
});
test('Duplicate or mixed query parameters invalidate a prefill, not choose an arbitrary source',()=>{
 const q='url='+encodeURIComponent(fb);for(const s of ['?'+q+'&'+q,'?'+q+'&example=youtube','?'+q+'&autoplay=1','?url=','?url=javascript%3Aalert(1)'])assert.deepEqual(inspectRebuildLinkPrefill(s),{sourceUrl:'',invalid:true});
});
test('Actual rebuild form initializes a canonical link without network requests or stale success',async()=>{
 const keys=['document','location','history','fetch','addEventListener','Option'];const saved=Object.fromEntries(keys.map(x=>[x,globalThis[x]]));
 const elements=new Map();const make=()=>({value:'',className:'status',textContent:'',hidden:false,attrs:{},events:{},addEventListener(k,fn){this.events[k]=fn;},pause(){},load(){},removeAttribute(k){delete this.attrs[k];},replaceChildren(){this.value='';}});
 const el=id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id);};
 let cleaned;
 try{globalThis.document={getElementById:el};globalThis.location={search:'?'+new URLSearchParams({url:fb+'?tracking=secret'})};globalThis.history={replaceState(_a,_b,v){cleaned=v;}};globalThis.fetch=()=>assert.fail('Prefill must not issue requests');globalThis.addEventListener=()=>{};globalThis.Option=class {};
 await import('../public/rebuild-link.js?prefill-valid');assert.equal(el('linkRebuildUrl').value,fb);assert.equal(el('linkRebuildStart').textContent,'Rebuild video');assert.equal(el('linkRebuildResult').hidden,true);assert.match(el('linkRebuildEligibility').textContent,/separate creator-authorized source/);assert.equal(cleaned,rebuildLinkPath(fb));
 }finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
test('Invalid actual rebuild query does not populate input or initiate any request',async()=>{
 const keys=['document','location','history','fetch','addEventListener','Option'];const saved=Object.fromEntries(keys.map(x=>[x,globalThis[x]]));const els=new Map();const el=id=>{if(!els.has(id))els.set(id,{value:'',className:'status',textContent:'',hidden:false,events:{},addEventListener(k,fn){this.events[k]=fn;},pause(){},load(){},removeAttribute(){},replaceChildren(){this.value='';}});return els.get(id);};
 try{globalThis.document={getElementById:el};globalThis.location={search:'?url='+encodeURIComponent(fb)+'&url='+encodeURIComponent(tt)};globalThis.history={replaceState(){}};globalThis.fetch=()=>assert.fail('Unexpected request');globalThis.addEventListener=()=>{};globalThis.Option=class {};
 await import('../public/rebuild-link.js?prefill-invalid');assert.equal(el('linkRebuildUrl').value,'');assert.match(el('linkRebuildStatus').textContent,/Invalid or ambiguous/);assert.equal(el('linkRebuildResult').hidden,true);
 }finally{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
test('Home and viewer forms explicitly distinguish Watch from Check rebuild availability',async()=>{
 for(const file of ['index.html','viewer.html']){const html=await fs.readFile('public/'+file,'utf8');assert.match(html,/value="watch">Watch video/);assert.match(html,/value="check-rebuild">Check rebuild availability/);assert.match(html,/data-watch-entry/);}
});
test('Actual home form routes the same field through separate check without network',async()=>{
 const old={document:globalThis.document,location:globalThis.location,fetch:globalThis.fetch};let handler,dest;const field={value:fb,addEventListener(){}};const status={hidden:true,textContent:''};const form={querySelector(q){return q==='input'?field:status;},addEventListener(_e,fn){handler=fn;},hasAttribute(){return false;}};
 try{globalThis.document={querySelectorAll(){return [form];}};globalThis.location={assign(v){dest=v;}};globalThis.fetch=()=>assert.fail('No route-time requests');
 await import('../public/watch-entry.js?handoff-form');handler({preventDefault(){},submitter:{value:'check-rebuild'}});assert.equal(dest,rebuildLinkPath(fb));
 field.value='https://www.instagram.com/reel/AbCdEf12345/';dest=null;handler({preventDefault(){},submitter:{value:'check-rebuild'}});assert.equal(dest,null);assert.equal(status.hidden,false);
 }finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
