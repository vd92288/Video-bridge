// Offline administrator preflight. Never contacts a provider, uploads the file,
// alters environment settings, or grants creator approval. The administrator
// must establish rights, post association and source hosting independently.
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {socialPost,socialEligibility} from '../social-creator-source.js';
import {LIMITS,validateGeometry} from '../public/rebuild-link.js';
import {readMovieTimeline,validatePresentation} from '../public/presentation-timing.js';
import * as media from '../public/mediabunny-1.66.8.js';
const fields=['postUrl','sourceUrl','approvedHost','rightsEvidenceRef','reviewedByAdmin','creatorPermissionConfirmed','platformPermissionConfirmed'];
const bad=message=>{throw Error(message);};
export async function reviewCreatorIntake(manifest,bytes){
 if(!manifest||Object.getPrototypeOf(manifest)!==Object.prototype||Object.keys(manifest).length!==fields.length||fields.some(k=>!Object.hasOwn(manifest,k)))bad('Supply only the documented creator intake fields.');
 const {postUrl,sourceUrl,approvedHost,rightsEvidenceRef,reviewedByAdmin,creatorPermissionConfirmed,platformPermissionConfirmed}=manifest;
 if(reviewedByAdmin!==true||creatorPermissionConfirmed!==true||platformPermissionConfirmed!==true||typeof rightsEvidenceRef!=='string'||rightsEvidenceRef.trim().length<8||rightsEvidenceRef.length>400)bad('Independent administrator review, creator permission, platform permission and evidence reference are required.');
 if(typeof approvedHost!=='string'||approvedHost.length>253||approvedHost!==approvedHost.trim().toLowerCase()||!(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(approvedHost)))bad('One explicit independently approved source hostname is required.');
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>LIMITS.socialBytes)bad('Creator file must be an eligible MP4 not exceeding 15 MB.');
 const post=socialPost(postUrl),sha256=createHash('sha256').update(bytes).digest('hex');
 const record={url:sourceUrl,sha256};
 const draft={SOCIAL_REBUILD_APPROVED:{[post.provider]:[post.id]},SOCIAL_REBUILD_SOURCES:{[post.provider]:{[post.id]:record}},SOCIAL_REBUILD_SOURCE_HOSTS:[approvedHost]};
 const env=Object.fromEntries(Object.entries(draft).map(([key,val])=>[key,key==='SOCIAL_REBUILD_SOURCE_HOSTS'?val.join(','):JSON.stringify(val)]));
 if(socialEligibility(post,env).kind!=='registered')bad('The exact post and independently hosted MP4 failed the existing creator registration gate.');
 const movie=readMovieTimeline(bytes,30);
 if(movie.seconds>30)bad('Creator file exceeds the 30-second limit.');
 let input;
 try{
  input=new media.Input({source:new media.BufferSource(bytes),formats:[media.MP4]});
  const videos=await input.getVideoTracks(),audio=await input.getAudioTracks();
  if(videos.length!==1||audio.length!==0)bad('Exactly one video track and no audio track is required.');
  const track=videos[0],width=await track.getDisplayWidth(),height=await track.getDisplayHeight();
  validateGeometry(width,height,movie.seconds,30);
  const times=[];
  for await(const packet of new media.EncodedPacketSink(track).packets()){
   if(times.length>=LIMITS.frames)bad('Creator file exceeds the 1,800-frame limit.');
   times.push({time:packet.timestamp,duration:packet.duration});
  }
  times.sort((a,b)=>a.time-b.time);
  const seconds=validatePresentation(movie,await input.computeDuration(),times);
  return {status:'review-draft-only',post,media:{bytes:bytes.length,sha256,width,height,frames:times.length,seconds,silent:true},candidate:draft,limitations:['Source is not registered or verified live.','Administrator must independently verify rights and exact post association; the tool cannot establish either.','The independently hosted source must match the file and pass version, size, track, hash and full rebuild checks.','Do not publish evidence references or replace existing registrations; merge only after review.']};
 }finally{input?.dispose();}
}
async function run(){
 const [manifestPath,mediaPath,...rest]=process.argv.slice(2);
 if(!manifestPath||!mediaPath||rest.length)bad('Usage: node scripts/creator-intake.mjs private-review.json creator-original.mp4');
 const [m,s]=await Promise.all([stat(manifestPath),stat(mediaPath)]);
 if(!m.isFile()||m.size>8192||!s.isFile()||s.size<24||s.size>LIMITS.socialBytes)bad('Invalid manifest or media size.');
 const report=await reviewCreatorIntake(JSON.parse(await readFile(manifestPath,'utf8')),new Uint8Array(await readFile(mediaPath)));
 console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)run().catch(e=>{console.error(e.message);process.exitCode=1;});
