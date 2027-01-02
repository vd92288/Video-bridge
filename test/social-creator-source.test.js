import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {socialPost,socialEligibility,parseXCreatorMedia,parseFacebookCreatorMedia,resolveCreatorMedia,fetchCreatorRebuild} from '../social-creator-source.js';
import {server} from '../server.js';
const x=socialPost('https://x.com/creator/status/123456789');
const fb=socialPost('https://www.facebook.com/creator/videos/987654321/');
const creator='12345001',page='12345002';
const config={SOCIAL_REBUILD_APPROVED:JSON.stringify({x:[x.id],facebook:[fb.id]}),SOCIAL_REBUILD_ENABLE_X:'true',SOCIAL_REBUILD_X_DAILY_MAX:'2',X_BEARER_TOKEN:'fake-token',X_REBUILD_CREATOR_ID:creator,FACEBOOK_PAGE_ACCESS_TOKEN:'fake-page-token',FACEBOOK_REBUILD_PAGE_ID:page,FACEBOOK_GRAPH_VERSION:'v27.0'};
const xUrl='https://video.twimg.com/ext_tw_video/123/pu/vid/320x180/sample.mp4?tag=1';
const fbUrl='https://video-sample.xx.fbcdn.net/o1/v/sample.mp4?token=fake';
const media={media_key:'7_987',type:'video',duration_ms:2000,variants:[{content_type:'video/mp4',url:xUrl,bit_rate:256000}]};
const xData={data:{id:x.id,author_id:creator,attachments:{media_keys:[media.media_key]}},includes:{media:[media]}};
const fbData={id:fb.id,from:{id:page},length:2,source:fbUrl};
const clone=x=>structuredClone(x);
test('four platforms classify without making any upstream request',()=>{
 assert.equal(x.provider,'x');assert.equal(fb.provider,'facebook');
 assert.equal(socialPost('https://youtu.be/jfmXknX3t_4').provider,'youtube');
 assert.equal(socialPost('https://www.tiktok.com/@creator/video/1234567890').provider,'tiktok');
 for(const link of ['https://www.instagram.com/reel/ABCDE/','https://example.test/video.mp4','https://x.com.evil.test/user/status/123456','https://vm.tiktok.com/example/'])assert.throws(()=>socialPost(link));
});
test('unconfigured, unapproved, malformed, and disabled provider configurations block before requests',async()=>{
 for(const env of [{},{...config,SOCIAL_REBUILD_APPROVED:'invalid'},{...config,SOCIAL_REBUILD_APPROVED:'{}'},{...config,SOCIAL_REBUILD_ENABLE_X:'false'},{...config,X_BEARER_TOKEN:''},{...config,X_REBUILD_CREATOR_ID:'invalid'}]){
  assert.equal(socialEligibility(x,env).ready,false);
  await assert.rejects(resolveCreatorMedia(x,env,()=>assert.fail('unexpected paid request')));
 }
 assert.equal(socialEligibility(x,config).ready,true);assert.equal(socialEligibility(fb,config).ready,true);
 for(const env of [{...config,FACEBOOK_PAGE_ACCESS_TOKEN:''},{...config,FACEBOOK_REBUILD_PAGE_ID:''},{...config,FACEBOOK_GRAPH_VERSION:'evil'}])assert.equal(socialEligibility(fb,env).ready,false);
 assert.equal(socialEligibility(socialPost('https://youtu.be/jfmXknX3t_4'),config).ready,false);
 assert.equal(socialEligibility(socialPost('https://www.tiktok.com/@creator/video/1234567890'),config).ready,false);
});
test('X source matches post, creator, attached media key and official HTTPS MP4',()=>{
 assert.equal(parseXCreatorMedia(xData,x,creator).source,xUrl);
 const unrelated={...media,media_key:'7_other',variants:[{content_type:'video/mp4',url:'https://video.twimg.com/other.mp4',bit_rate:99999}]};
 assert.equal(parseXCreatorMedia({...xData,includes:{media:[unrelated,media]}},x,creator).source,xUrl);
 for(const mutate of [
  d=>{d.data.id='999999'},d=>{d.data.author_id='999999'},d=>{d.data.attachments.media_keys=['7_other']},
  d=>{d.includes.media.push(clone(media))},d=>{d.includes.media[0].duration_ms=30001},
  d=>{d.includes.media[0].variants=[{content_type:'video/mp4',url:'https://video.twimg.com.evil.test/video.mp4'}]},
  d=>{d.includes.media[0].variants=[{content_type:'application/x-mpegURL',url:xUrl}]},
  d=>{d.includes.media.push({...media,media_key:'7_new'});d.data.attachments.media_keys.push('7_new')}
 ]){const changed=clone(xData);mutate(changed);assert.throws(()=>parseXCreatorMedia(changed,x,creator));}
});
test('Facebook source matches exact video, approved Page and official CDN',()=>{
 assert.equal(parseFacebookCreatorMedia(fbData,fb,page).source,fbUrl);
 for(const data of [{...fbData,id:'123456'},{...fbData,from:{id:'123456'}},{...fbData,length:31},{...fbData,source:'https://fbcdn.net.evil.test/file.mp4'},{...fbData,source:'http://video.fbcdn.net/file.mp4'},{...fbData,source:'https://user@video.fbcdn.net/file.mp4'}])assert.throws(()=>parseFacebookCreatorMedia(data,fb,page));
});
test('official requests are fixed HTTPS API endpoints, server-only auth and no redirects',async()=>{
 for(const [post,data,token,host] of [[x,xData,'fake-token','api.x.com'],[fb,fbData,'fake-page-token','graph.facebook.com']]){
  let calls=0;const result=await resolveCreatorMedia(post,config,async(url,opts)=>{
   calls++;assert.equal(url.hostname,host);assert.equal(opts.headers.authorization,'Bearer '+token);assert.equal(opts.redirect,'error');assert.ok(!url.href.includes(token));return Response.json(data);
  });
  assert.equal(calls,1);assert.ok(result.source.includes('.mp4'));
 }
 let calls=0;await assert.rejects(resolveCreatorMedia(x,config,async()=>{calls++;return Response.json({error:'paid'}, {status:429});}),/429/);assert.equal(calls,1);
});
function box(t,...parts){const body=Buffer.concat(parts),h=Buffer.alloc(8);h.writeUInt32BE(body.length+8);h.write(t,4);return Buffer.concat([h,body]);}
function track(type){const h=Buffer.alloc(16);h.write(type,8);return box('trak',box('mdia',box('hdlr',h)));}
function clip(audio=false,duration=2){const mv=Buffer.alloc(24);mv.writeUInt32BE(1000,12);mv.writeUInt32BE(duration*1000,16);return Buffer.concat([box('ftyp',Buffer.from('mp42')),box('mdat',Buffer.alloc(64)),box('moov',box('mvhd',mv),track('vide'),...(audio?[track('soun')]:[]))]);}
function mediaMock(bytes,change=false){
 const calls=[];const request=async(url,range,etag)=>{
  calls.push({url,range,etag});assert.equal(url,xUrl);
  let b=bytes,statusCode=200,headers={'content-type':'video/mp4','content-length':String(bytes.length),etag:change&&etag?'"changed"':'"stable"'};
  if(range){const [a,z]=range.slice(6).split('-').map(Number);b=bytes.subarray(a,z+1);statusCode=206;headers['content-range']='bytes '+a+'-'+z+'/'+bytes.length;}
  const r=Readable.from([b]);r.statusCode=statusCode;r.headers=headers;return r;
 };
 return {calls,request};
}
const error=s=>Error('HTTP '+s),api=async()=>Response.json(xData);
test('approved X silent source is hash checked; full file only after stable metadata',async()=>{
 const bytes=clip(),m=mediaMock(bytes);
 const result=await fetchCreatorRebuild(x,config,m.request,AbortSignal.timeout(1000),error,api);
 assert.equal(result.sha256,createHash('sha256').update(bytes).digest('hex'));
 assert.deepEqual(result.bytes,bytes);assert.ok(m.calls.slice(0,-1).every(c=>c.range));assert.equal(m.calls.at(-1).range,null);assert.equal(m.calls.at(-1).etag,'"stable"');
});
test('audio, excessive duration and changing versions never fetch full media',async()=>{
 for(const m of [mediaMock(clip(true)),mediaMock(clip(false,31)),mediaMock(clip(),true)]){
  await assert.rejects(fetchCreatorRebuild(x,config,m.request,AbortSignal.timeout(1000),error,api));assert.ok(m.calls.length>0&&m.calls.every(c=>c.range));
 }
});
test('blocked live endpoint returns capability state without provider calls',async t=>{
 const saved=process.env.SOCIAL_REBUILD_APPROVED;delete process.env.SOCIAL_REBUILD_APPROVED;
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(async()=>{if(saved!==undefined)process.env.SOCIAL_REBUILD_APPROVED=saved;await new Promise(r=>server.close(r));});
 const base='http://127.0.0.1:'+server.address().port;
 for(const url of [x.page,fb.page,'https://youtu.be/jfmXKNX3t_4','https://www.tiktok.com/@creator/video/1234567890']){
  const status=await fetch(base+'/api/social-rebuild-status?'+new URLSearchParams({url}));
  assert.equal(status.status,200);assert.equal((await status.json()).ready,false);
  const response=await fetch(base+'/api/social-rebuild-source',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url})});
  assert.equal(response.status,403);
 }
});
test('all four platforms can use a separately registered silent creator original without paid APIs',async()=>{
 const yt=socialPost('https://youtu.be/jfmXKNX3t_4'),tt=socialPost('https://www.tiktok.com/@creator/video/1234567890');
 const bytes=clip(),sha256=createHash('sha256').update(bytes).digest('hex'),source='https://creator.example.test/original.mp4';
 for(const post of [x,fb,yt,tt]){
  const env={SOCIAL_REBUILD_APPROVED:JSON.stringify({[post.provider]:[post.id]}),SOCIAL_REBUILD_SOURCE_HOSTS:'creator.example.test',SOCIAL_REBUILD_SOURCES:JSON.stringify({[post.provider]:{[post.id]:{url:source,sha256}}})};
  assert.equal(socialEligibility(post,env).kind,'registered');
  const requests=[];
  const request=async(url,range,tag)=>{
   assert.equal(url,source);requests.push(range);let b=bytes,code=200,headers={'content-type':'video/mp4',etag:'"stable"','content-length':String(bytes.length)};
   if(range){const [a,z]=range.slice(6).split('-').map(Number);b=bytes.subarray(a,z+1);code=206;headers['content-range']='bytes '+a+'-'+z+'/'+bytes.length;}
   const r=Readable.from([b]);r.statusCode=code;r.headers=headers;return r;
  };
  const copy=await fetchCreatorRebuild(post,env,request,AbortSignal.timeout(1000),error,()=>assert.fail('registered source must never call provider API'));
  assert.equal(copy.sha256,sha256);assert.equal(copy.kind,'registered');assert.ok(requests.slice(0,-1).every(Boolean));
  for(const bad of [{...env,SOCIAL_REBUILD_APPROVED:'{}'},{...env,SOCIAL_REBUILD_SOURCE_HOSTS:'wrong.example.test'},{...env,SOCIAL_REBUILD_SOURCES:JSON.stringify({[post.provider]:{[post.id]:{url:'https://video.twimg.com/sample.mp4',sha256}}}),SOCIAL_REBUILD_SOURCE_HOSTS:'video.twimg.com'}])assert.equal(socialEligibility(post,bad).ready,false);
  const wrong={...env,SOCIAL_REBUILD_SOURCES:JSON.stringify({[post.provider]:{[post.id]:{url:source,sha256:'0'.repeat(64)}}})};
  await assert.rejects(fetchCreatorRebuild(post,wrong,request,AbortSignal.timeout(1000),error,()=>assert.fail('unexpected provider call')),/checksum changed/);
 }
});

test('reviewed YouTube ID resolves to independently published NASA file without provider request',async()=>{
 const post=socialPost('https://youtu.be/hPDyMO1wiPE');
 const gate=socialEligibility(post,{});
 assert.equal(gate.kind,'publisher-parallel');
 assert.match(gate.publisherPage,/herbig-haro-4950-fade-spitzer-webb/);
 assert.match(gate.credit,/NASA, ESA, CSA, STScI/);
 const identity=await resolveCreatorMedia(post,{},()=>assert.fail('must not request YouTube'));
 assert.equal(identity.expectedBytes,553537);
 assert.equal(new URL(identity.source).hostname,'assets.science.nasa.gov');
 assert.equal(identity.sha256,'74618f4443640c9026036d23454155a10935f9781328c255195f1a29a8ec455c');
 assert.equal(socialEligibility(socialPost('https://www.youtube.com/watch?v=hPDyMO1wiPE'),{}).kind,gate.kind);
 for(const link of ['https://youtu.be/hPDyMO1wiPe','https://youtu.be/hPDyMO1wiPF','https://youtu.be/75iMtyvXpuI','https://www.tiktok.com/@creator/video/1234567890'])assert.equal(socialEligibility(socialPost(link),{}).ready,false);
});

test('reviewed publisher version change refuses whole-file fetch',async()=>{
 const post=socialPost('https://youtu.be/hPDyMO1wiPE');let calls=0;
 const request=async(url,range)=>{
  calls++;assert.equal(new URL(url).hostname,'assets.science.nasa.gov');assert.ok(range);
  const r=Readable.from([Buffer.alloc(16)]);r.statusCode=206;
  r.headers={'content-type':'video/mp4','content-range':'bytes 0-15/553537','content-length':'16',etag:'"changed"'};
  return r;
 };
 await assert.rejects(fetchCreatorRebuild(post,{},request,AbortSignal.timeout(1000),error,()=>assert.fail('unexpected provider call')),/Reviewed publisher source changed/);
 assert.equal(calls,1);
});
