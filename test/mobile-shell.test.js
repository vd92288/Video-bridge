import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {inspectPublicPlayerPrefill} from '../public/public-embed.js';
import pkg from '../package.json' with {type:'json'};

const canonical='https://www.youtube.com/watch?v=jfmXknX3t_4';
const query=raw=>'?'+new URLSearchParams({url:raw});
test('prefill distinguishes empty player from a malformed or ambiguous shared link',()=>{
 assert.deepEqual(inspectPublicPlayerPrefill(''),{sourceUrl:'',invalid:false});
 for(const s of [query(''),query('https://evil.test/'),query('https://youtube.com/a/%2e%2e/watch?v=jfmXknX3t_4'),query(canonical)+'&url='+encodeURIComponent(canonical),query(canonical+'&v=jNQXAC9IVRw')])assert.deepEqual(inspectPublicPlayerPrefill(s),{sourceUrl:'',invalid:true});
 assert.deepEqual(inspectPublicPlayerPrefill(query('https://youtu.be/jfmXknX3t_4?si=tracking')),{sourceUrl:canonical,invalid:false});
});
test('every public page identifies its own build, matching CSS and server version',async()=>{
 for(const file of (await fs.readdir('public')).filter(f=>f.endsWith('.html'))){
  const html=await fs.readFile('public/'+file,'utf8');
  assert.ok(html.includes('data-page-build="'+pkg.version+'"'),file);
  assert.ok(html.includes('/style.css?v='+pkg.version),file);
 }
});
async function worker(build=pkg.version){
 const handlers={},opens=[],network=[],cache={async addAll(requests){assert.ok(requests.every(r=>r.cache==='reload'));},async match(path){return path==='/'?new Response('<span data-page-build="'+build+'">'):undefined;}};
 let skipped=0;
 const ctx={self:{location:{origin:'https://stage.test'},addEventListener:(n,fn)=>handlers[n]=fn,skipWaiting:async()=>{skipped++;}},caches:{open:async name=>{opens.push(name);return cache;},match:()=>assert.fail('cross-version cache lookup')},URL,Request:class{constructor(path,opts){this.path=path;this.cache=opts.cache;}},Response,fetch:async(req,opts)=>{network.push({req,opts});throw Error('offline');}};
 vm.runInNewContext(await fs.readFile('public/sw.js','utf8'),ctx);
 return {handlers,opens,network,get skipped(){return skipped;}};
}
test('worker activates only a matching cached home document',async()=>{
 for(const [build,valid] of [[pkg.version,true],['0.0.0',false]]){
  const w=await worker(build);let p;w.handlers.install({waitUntil:x=>{p=x;}});
  if(valid)await p;else await assert.rejects(p,/build mismatch/);
  assert.equal(w.skipped,valid?1:0);
 }
});
test('offline home fallback stays in exact current cache; online always tries network',async()=>{
 const w=await worker();let p;
 w.handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://stage.test/'},respondWith:x=>{p=x;}});
 assert.match(await (await p).text(),/data-page-build/);
 assert.deepEqual(w.opens,['video-bridge-shell-v'+pkg.version]);
 assert.equal(w.network[0].opts.cache,'no-cache');
});
test('worker never intercepts API, reviews, providers, or mismatched asset versions',async()=>{
 const w=await worker();
 for(const path of ['https://stage.test/api/health','https://stage.test/review/abc','https://stage.test/style.css?v=0','https://www.youtube.com/embed/jfmXknX3t_4','https://stage.test/public-player.html'])w.handlers.fetch({request:{method:'GET',mode:'navigate',url:path},respondWith:()=>assert.fail('unexpected worker interception')});
});
