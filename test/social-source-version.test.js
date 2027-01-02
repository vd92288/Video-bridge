import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {socialPost,socialEligibility,fetchCreatorRebuild} from '../social-creator-source.js';
import {inspectRebuildSource,fetchRebuildSource} from '../public/rebuild-link.js';
import {server} from '../server.js';
const url='https://www.facebook.com/reel/12345678901/', post=socialPost(url);
const other=socialPost('https://www.facebook.com/reel/12345678902/');
const a='a'.repeat(64),b='b'.repeat(64);
const host='creator.example.test',source='https://'+host+'/clip.mp4';
const config=(sha=a,src=source)=>({SOCIAL_REBUILD_APPROVED:JSON.stringify({facebook:[post.id,other.id]}),SOCIAL_REBUILD_SOURCE_HOSTS:host,SOCIAL_REBUILD_SOURCES:JSON.stringify({facebook:{[post.id]:{url:src,sha256:sha},[other.id]:{url:src,sha256:sha}}})});
const version=(env=config())=>socialEligibility(post,env).version;
const noRequest=()=>assert.fail('Must not request any source');
test('version is deterministic and opaque, no registered URL or raw digest disclosed',()=>{
 const v=version(),gate=socialEligibility(post,config());assert.match(v,/^[a-f0-9]{64}$/);assert.equal(version(),v);assert.notEqual(v,a);assert.ok(!JSON.stringify(gate).includes(source));assert.ok(!JSON.stringify(gate).includes(a));
});
test('changed registered checksum invalidates checked source',()=>assert.notEqual(version(),version(config(b))));
test('changed registered path invalidates checked source even with same checksum',()=>assert.notEqual(version(),version(config(a,source.replace('clip','other')))));
test('two different approved posts cannot reuse the same token',()=>assert.notEqual(version(),socialEligibility(other,config()).version));
test('canonical equivalent Facebook links keep source revision',()=>assert.equal(socialEligibility(socialPost(url+'?tracking=discard'),config()).version,version()));
test('revoked registration provides no version or readiness',()=>{
 const gate=socialEligibility(post,{...config(),SOCIAL_REBUILD_APPROVED:'{}'});assert.equal(gate.ready,false);assert.equal(gate.version,undefined);
});
test('reviewed NASA links each bind a distinct publisher revision',()=>{
 const one=socialEligibility(socialPost('https://youtu.be/hPDyMO1wiPE'),{}),two=socialEligibility(socialPost('https://youtu.be/jS9889YfsPs'),{});assert.match(one.version,/^[a-f0-9]{64}$/);assert.notEqual(one.version,two.version);assert.equal(one.version,socialEligibility(socialPost('https://www.youtube.com/watch?v=hPDyMO1wiPE'),{}).version);
});
test('stale checked version stops before any official or file request',async()=>{
 await assert.rejects(fetchCreatorRebuild(post,config(b),noRequest,AbortSignal.timeout(1000),noRequest,noRequest,version()),/version changed/);
});
test('previous registered version cannot fall through to enabled official source',async()=>{
 const env={SOCIAL_REBUILD_APPROVED:JSON.stringify({facebook:[post.id]}),FACEBOOK_PAGE_ACCESS_TOKEN:'fake',FACEBOOK_REBUILD_PAGE_ID:'123456789',FACEBOOK_GRAPH_VERSION:'v27.0'};
 assert.equal(socialEligibility(post,env).kind,'official');assert.equal(socialEligibility(post,env).version,undefined);
 await assert.rejects(fetchCreatorRebuild(post,env,noRequest,AbortSignal.timeout(1000),noRequest,noRequest,version()),/version changed/);
});
async function mocked(fn,work){const saved=globalThis.fetch;try{globalThis.fetch=fn;return await work();}finally{globalThis.fetch=saved;}}
test('client refuses absent, malformed and array versions from pinned status',async()=>{
 for(const bad of [undefined,'wrong',[a]])await mocked(async()=>Response.json({provider:'facebook',ready:true,kind:'registered',version:bad}),()=>assert.rejects(inspectRebuildSource(url),/version was not verified/));
});
test('client cannot start transfer without a verified status',async()=>{
 for(const info of [undefined,{social:true,kind:'registered'},{social:true,kind:'registered',version:[a]}])await mocked(noRequest,()=>assert.rejects(fetchRebuildSource(url,undefined,'',info),/version was not checked/));
});
test('client rejects mismatched source kind before consuming bytes',async()=>{
 let cancelled=false;const body=new ReadableStream({cancel(){cancelled=true;}});await mocked(async()=>new Response(body,{headers:{'x-video-source-kind':'official','x-video-version':a}}),()=>assert.rejects(fetchRebuildSource(url,undefined,'',{social:true,kind:'registered',version:a}),/provenance changed/));assert.ok(cancelled);
});
test('client rejects changed or missing version header before consuming bytes',async()=>{
 for(const v of [undefined,b]){let cancelled=false;const body=new ReadableStream({cancel(){cancelled=true;}});await mocked(async()=>new Response(body,{headers:{'x-video-source-kind':'registered',...(v?{'x-video-version':v}:{})}}),()=>assert.rejects(fetchRebuildSource(url,undefined,'',{social:true,kind:'registered',version:a}),/version changed/));assert.ok(cancelled);}
});
test('matching checked version round trips with verified bytes and no extra fields',async()=>{
 const bytes=Uint8Array.of(1,2,3),sha=createHash('sha256').update(bytes).digest('hex'),v=version();let calls=0;
 await mocked(async(path,opts)=>{calls++;if(calls===1)return Response.json({provider:'facebook',ready:true,kind:'registered',version:v});assert.equal(path,'/api/social-rebuild-source');assert.deepEqual(JSON.parse(opts.body),{url,version:v});return new Response(bytes,{headers:{'content-type':'video/mp4','content-length':'3','x-video-sha256':sha,'x-video-source-kind':'registered','x-video-version':v}});},async()=>{const info=await inspectRebuildSource(url);const copy=await fetchRebuildSource(url,undefined,'',info);assert.deepEqual(copy.bytes,bytes);assert.equal(copy.sha,sha);});
 assert.equal(calls,2);
});
test('real local HTTP gate rejects missing, stale, malformed versions, and revoked approvals',async t=>{
 const keys=Object.keys(config()),saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));Object.assign(process.env,config());
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(async()=>{for(const k of keys){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}await new Promise(r=>server.close(r));});
 const base='http://127.0.0.1:'+server.address().port;
 const status=async()=>await (await fetch(base+'/api/social-rebuild-status?'+new URLSearchParams({url}))).json();
 const send=async body=>fetch(base+'/api/social-rebuild-source',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const checked=await status();assert.equal(checked.version,version());
 assert.equal((await send({url})).status,409);
 assert.equal((await send({url,version:[a]})).status,400);
 Object.assign(process.env,config(b));assert.notEqual((await status()).version,checked.version);
 assert.equal((await send({url,version:checked.version})).status,409);
 process.env.SOCIAL_REBUILD_APPROVED='{}';assert.equal((await send({url,version:checked.version})).status,403);
});
