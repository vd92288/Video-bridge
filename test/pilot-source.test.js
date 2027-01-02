import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {socialPost,socialEligibility,resolveCreatorMedia,fetchCreatorRebuild} from '../social-creator-source.js';
import {PILOT_MASTER} from '../public/pilot-proof.js';import {PILOT_BYTES_BASE64} from '../pilot-master.js';
import {reviewPilot} from '../scripts/pilot-intake.mjs';
import {inspectRebuildSource,fetchRebuildSource} from '../public/rebuild-link.js';
const url='https://www.facebook.com/reel/1234567890/',post=socialPost(url);
const consent={provider:'facebook',id:post.id,sha256:PILOT_MASTER.sha256,reviewedByAdmin:true,creatorPermissionConfirmed:true,platformPermissionConfirmed:true,postedExactClipConfirmed:true};
const approval=JSON.stringify({facebook:[post.id]});
const env={SOCIAL_REBUILD_APPROVED:approval,SOCIAL_REBUILD_PILOT:JSON.stringify(consent)};
const no=()=>assert.fail('Unexpected external request');
const abort=()=>AbortSignal.timeout(5000);
const manifest={postUrl:url,reviewedByAdmin:true,creatorPermissionConfirmed:true,platformPermissionConfirmed:true,postedExactClipConfirmed:true,rightsEvidenceRef:'synthetic private evidence reference'};
test('pilot is disabled without both explicit admin review and exact separate approval',async()=>{
 for(const config of [{},{SOCIAL_REBUILD_APPROVED:approval},{SOCIAL_REBUILD_PILOT:env.SOCIAL_REBUILD_PILOT}]){assert.equal(socialEligibility(post,config).ready,false);await assert.rejects(fetchCreatorRebuild(post,config,no,abort(),no,no));}
});
test('one exact consented Facebook ID selected, alternate IDs and platforms not approved',async()=>{
 assert.equal(socialEligibility(post,env).kind,'registered-pilot');
 for(const link of ['https://www.facebook.com/reel/1234567891/','https://www.tiktok.com/@fixture/video/1234567890','https://x.com/fixture/status/1234567890']){const p=socialPost(link);assert.equal(socialEligibility(p,env).ready,false);await assert.rejects(fetchCreatorRebuild(p,env,no,abort(),no,no));}
});
test('known immutable silent source transfers via local verified path without any provider request',async()=>{
 const r=await fetchCreatorRebuild(post,env,no,abort(),no,no);assert.equal(r.kind,'registered-pilot');assert.equal(r.bytes.length,PILOT_MASTER.bytes);assert.equal(r.sha256,PILOT_MASTER.sha256);assert.equal(createHash('sha256').update(r.bytes).digest('hex'),PILOT_MASTER.sha256);assert.deepEqual(r.bytes,Buffer.from(PILOT_BYTES_BASE64,'base64'));
});
test('generic external resolution cannot be invoked for local pilot master',async()=>await assert.rejects(resolveCreatorMedia(post,env,no),/separately verified master/));
test('changed hash, extra field, wrong provider and invalid JSON refuse source',()=>{
 for(const review of [{...consent,sha256:'0'.repeat(64)},{...consent,sourceUrl:'https://unknown.example/media.mp4'},{...consent,provider:'tiktok'}])assert.equal(socialEligibility(post,{...env,SOCIAL_REBUILD_PILOT:JSON.stringify(review)}).ready,false);
 assert.equal(socialEligibility(post,{...env,SOCIAL_REBUILD_PILOT:'{'}).ready,false);
});
test('any absent true review or permission flag denies pilot',()=>{
 for(const field of ['reviewedByAdmin','creatorPermissionConfirmed','platformPermissionConfirmed','postedExactClipConfirmed'])assert.equal(socialEligibility(post,{...env,SOCIAL_REBUILD_PILOT:JSON.stringify({...consent,[field]:false})}).ready,false);
});
test('aborted pilot refuses before transfer',async()=>{
 const ac=new AbortController();ac.abort();await assert.rejects(fetchCreatorRebuild(post,env,no,ac.signal,no,no),/cancelled/);
});
test('review draft preserves other approvals and never includes evidence reference',async()=>{
 const r=await reviewPilot(manifest,{youtube:['abcdefghijk'],facebook:['9876543210']});
 assert.equal(r.status,'review-draft-only');assert.deepEqual(JSON.parse(r.proposedEnvironment.SOCIAL_REBUILD_APPROVED),{youtube:['abcdefghijk'],facebook:['9876543210','1234567890']});assert.doesNotMatch(JSON.stringify(r),/synthetic private evidence reference/);
});
test('review draft rejects false consent, missing evidence and non-Facebook post',async()=>{
 for(const m of [{...manifest,creatorPermissionConfirmed:false},{...manifest,rightsEvidenceRef:''},{...manifest,postUrl:'https://www.tiktok.com/@fixture/video/1234567890'}])await assert.rejects(reviewPilot(m));
});
test('malformed existing approvals refused instead of silently overwriting',async()=>{for(const existing of [null,{facebook:'1234567890'},{unknown:['id']}])await assert.rejects(reviewPilot(manifest,existing));});
test('client pilot verifies exact fixed master and rejects different provider or changed source',async()=>{
 const orig=globalThis.fetch;const bytes=Buffer.from(PILOT_BYTES_BASE64,'base64');const headers={'content-type':'video/mp4','content-length':String(bytes.length),'x-video-sha256':PILOT_MASTER.sha256,'x-video-source-kind':'registered-pilot'};
 try{
 globalThis.fetch=async()=>Response.json({ready:true,provider:'facebook',kind:'registered-pilot'});const info=await inspectRebuildSource(url);
 globalThis.fetch=async()=>new Response(bytes,{headers});const copy=await fetchRebuildSource(url,null,'',info);assert.equal(copy.kind,'registered-pilot');assert.equal(copy.sha,PILOT_MASTER.sha256);
 await assert.rejects(fetchRebuildSource('https://www.tiktok.com/@fixture/video/1234567890',null,'',info),/identity mismatch/);
 const changed=Buffer.from(bytes);changed[changed.length-1]^=1;const sha=createHash('sha256').update(changed).digest('hex');globalThis.fetch=async()=>new Response(changed,{headers:{...headers,'x-video-sha256':sha}});await assert.rejects(fetchRebuildSource(url,null,'',info),/identity mismatch/);
 }finally{globalThis.fetch=orig;}
});
