import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readVerifiedCopy,readCommonsHeaders} from '../public/verified-copy.js';
import {fetchRebuildSource} from '../public/rebuild-link.js';
const payload=Buffer.alloc(24,9),digest=algorithm=>createHash(algorithm).update(payload).digest('hex'),sha=digest('sha256'),sha1=digest('sha1'),v='a'.repeat(64);
const page='https://www.usgs.gov/media/videos/sf-bay-delta-shoreline',commons='https://commons.wikimedia.org/wiki/File:Earthworm_video.webm';
const valid={'content-type':'video/mp4','content-length':'24','x-video-sha256':sha};
function response(overrides={},status=200,failCancel=false){
 let pulls=0,cancelled=0;
 const headers=new Headers({...valid,...overrides});
 for(const [k,b] of Object.entries(overrides))if(b===null)headers.delete(k);
 const body=new ReadableStream({pull(c){pulls++;c.enqueue(payload);c.close();},cancel(){cancelled++;if(failCancel)throw Error('cancel error');}},{highWaterMark:0});
 return {r:new Response(body,{headers,status}),state:()=>({pulls,cancelled})};
}
async function rejectsUnread(f,action,pattern){await assert.rejects(action,pattern);assert.deepEqual(f.state(),{pulls:0,cancelled:1});assert.equal(f.r.body.locked,false);}
async function mocked(f,fn){const saved=globalThis.fetch;try{globalThis.fetch=async()=>f.r;await fn();}finally{globalThis.fetch=saved;}}
for(const [name,overrides,status,pattern] of [
 ['missing length',{'content-length':null},200,/Invalid copy size/],
 ['non-decimal length',{'content-length':'2.4e1'},200,/Invalid copy size/],
 ['duplicate length',{'content-length':'24, 24'},200,/Invalid copy size/],
 ['oversized cap',{'content-length':'15000001'},200,/Invalid copy size/],
 ['missing transfer checksum',{'x-video-sha256':null},200,/Invalid copy size/],
 ['unexpected content type',{'content-type':'text/html'},200,/eligible publisher/],
 ['rate limit',{},429,/limiting requests/],
]){
 test(name+' cancels the unread stream',async()=>{const f=response(overrides,status);await rejectsUnread(f,()=>readVerifiedCopy(f.r),pattern);});
}
test('cancellation failure does not hide original validation error',async()=>{const f=response({'content-length':'0'},200,true);await rejectsUnread(f,()=>readVerifiedCopy(f.r),/Invalid copy size/);});
test('known byte count mismatch cancels before allocating',async()=>{const f=response();await rejectsUnread(f,()=>readVerifiedCopy(f.r,'video/mp4',15_000_000,{size:25}),/source length changed/);});
test('known checksum mismatch cancels before allocating',async()=>{const f=response();await rejectsUnread(f,()=>readVerifiedCopy(f.r,'video/mp4',15_000_000,{sha:'b'.repeat(64)}),/source changed/);});
const commonsHeaders={'content-type':'video/webm','x-video-credit':'Test creator','x-video-license':'CC0 1.0','x-publisher-sha1':sha1};
for(const [name,extra,pattern] of [
 ['unapproved Commons license',{'x-video-license':'CC BY 4.0'},/credit or permission/],
 ['missing Commons credit',{'x-video-credit':null},/credit or permission/],
 ['overlong Commons credit',{'x-video-credit':'x'.repeat(121)},/credit or permission/],
 ['malformed published SHA-1',{'x-publisher-sha1':'invalid'},/checksum unavailable/],
]){
 test(name+' rejects before any body pull',async()=>{const f=response({...commonsHeaders,...extra});await mocked(f,()=>rejectsUnread(f,()=>fetchRebuildSource(commons,undefined,'',{commons:true,kind:'commons-verified'}),pattern));});
}
test('valid Commons headers alone do not read bytes; valid source still checks both hashes',async()=>{const f=response(commonsHeaders);assert.deepEqual(await readCommonsHeaders(f.r),{credit:'Test creator',sha1});assert.deepEqual(f.state(),{pulls:0,cancelled:0});await mocked(f,async()=>{const got=await fetchRebuildSource(commons,undefined,'',{commons:true,kind:'commons-verified'});assert.equal(got.sha,sha);assert.deepEqual(Buffer.from(got.bytes),payload);});});
test('mismatched publisher version cancels without pulling response',async()=>{const f=response({'x-video-version':'b'.repeat(64),'x-video-provider':'USGS','x-video-credit':'USGS'});await mocked(f,()=>rejectsUnread(f,()=>fetchRebuildSource(page,undefined,'',{size:24,version:v,provider:'USGS',credit:'USGS'}),/version changed/));});
test('matching publisher version but changed declared length cancels before allocation',async()=>{const f=response({'x-video-version':v,'x-video-provider':'USGS','x-video-credit':'USGS'});await mocked(f,()=>rejectsUnread(f,()=>fetchRebuildSource(page,undefined,'',{size:25,version:v,provider:'USGS',credit:'USGS'}),/length changed/));});
test('reviewed YouTube counterpart mismatched header cancels before transfer read',async()=>{const f=response({'x-video-version':v,'x-video-source-kind':'publisher-parallel','content-length':'5758754'});await mocked(f,()=>rejectsUnread(f,()=>fetchRebuildSource('https://youtu.be/jS9889YfsPs',undefined,'',{social:true,kind:'publisher-parallel',version:v}),/source changed/));});
test('unreviewed post cannot be substituted with publisher-parallel response',async()=>{const f=response({'x-video-version':v,'x-video-source-kind':'publisher-parallel'});await mocked(f,()=>rejectsUnread(f,()=>fetchRebuildSource('https://youtu.be/AAAAAAAAAAA',undefined,'',{social:true,kind:'publisher-parallel',version:v}),/association is not verified/));});
test('isolated actual HTTP cancellation stops a slow synthetic response after rejected headers',async()=>{
 let sent=0,closed;
 const close=new Promise(resolve=>closed=resolve);
 const srv=createServer((req,res)=>{
  res.writeHead(200,{'content-type':'video/mp4','content-length':'1000000','x-video-sha256':sha});res.flushHeaders();
  const timer=setInterval(()=>{sent+=1024;res.write(Buffer.alloc(1024));if(sent>=1000000){clearInterval(timer);res.end();}},10);
  res.once('close',()=>{clearInterval(timer);closed();});
 });
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 try{
  const r=await fetch('http://127.0.0.1:'+srv.address().port+'/synthetic');
  await assert.rejects(readVerifiedCopy(r,'video/mp4',15_000_000,{size:24}),/length changed/);
  let timeout;try{await Promise.race([close,new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error('HTTP remained open')),2000))]);}finally{clearTimeout(timeout);}
  assert.ok(sent<1000000);
 }finally{srv.closeAllConnections();await new Promise(resolve=>srv.close(resolve));}
});
