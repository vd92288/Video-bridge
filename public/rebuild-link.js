import {rebuildResources} from './rebuild-resources.js?v=1.5.102';
import {PUBLISHER_REBUILD_BYTES,SOCIAL_REBUILD_BYTES,PUBLISHER_REBUILD_SECONDS} from './rebuild-limits.js?v=1.5.102';
import {readMovieTimeline,validatePresentation} from './presentation-timing.js?v=1.5.102';
import {readWebmTimeline,compareWebmPackets} from './webm-timing.js?v=1.5.102';
import {canonicalCommonsPage} from './commons-link.js?v=1.5.102';
import {frameSampler,compareFrame} from './frame-fidelity.js?v=1.5.102';
import {publisherSocialAlias} from './publisher-social-alias.js?v=1.5.102';
import {ORIGINALS,approvedOriginalDestination,fetchOriginalBounded} from './frame-core.js?v=1.5.102';
import {canonicalPublisherPage,canonicalNasaPage} from './usgs-link.js?v=1.5.102';
import {inspectRebuildLinkPrefill,rebuildLinkPath} from './rebuild-entry.js?v=1.5.102';
import {parsePublicEmbed,parsePlayerInput} from './public-embed.js?v=1.5.102';
import {readVerifiedCopy,verifyPublisherSha1,discardVerifiedResponse,readCommonsHeaders} from './verified-copy.js?v=1.5.102';
export const LIMITS=Object.freeze({bytes:PUBLISHER_REBUILD_BYTES,socialBytes:SOCIAL_REBUILD_BYTES,output:25_000_000,seconds:PUBLISHER_REBUILD_SECONDS,socialSeconds:30,frames:1800,pixels:1920*1080});
export const REBUILD_EXAMPLES=Object.freeze({youtube:'https://youtu.be/hPDyMO1wiPE','youtube-portrait':'https://youtu.be/jS9889YfsPs',publisher:'https://www.usgs.gov/media/videos/sf-bay-delta-shoreline'});
export function rebuildExample(search){
 const q=new URLSearchParams(search);
 if([...q.keys()].length!==1||q.getAll('example').length!==1)return null;
 const key=q.get('example');return Object.hasOwn(REBUILD_EXAMPLES,key)?REBUILD_EXAMPLES[key]:null;
}
export function rebuildShareInput(raw){
 try{const p=parsePlayerInput(raw);return p.shareLink&&['facebook','tiktok'].includes(p.provider)?p:null;}catch{return null;}
}
export async function resolveRebuildShare(raw,signal){
 const share=rebuildShareInput(raw);
 if(!share)throw Error('Use a supported Facebook or TikTok shared video link.');
 const response=await fetch('/api/social-rebuild-normalize',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:share.sourceUrl}),signal,cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Could not resolve the shared link.');
 const canonical=parsePublicEmbed(result.sourceUrl);
 if(result.provider!==share.provider||canonical.provider!==share.provider||!canonical.id||canonical.sourceUrl!==result.sourceUrl)throw Error('Shared post identity mismatch.');
 return canonical.sourceUrl;
}
export function rebuildEligibilityHint(raw){
 if(!String(raw||'').trim())return 'Most YouTube links cannot be rebuilt. Try the reviewed test example below.';
 if(rebuildShareInput(raw))return 'Shared video link. Press Resolve shared link to identify the full post first. Download still requires a verified source.';
 try{
  const source=rebuildSource(raw);
  if(source.social&&publisherSocialAlias(source.social))return 'Reviewed YouTube example. Rebuild uses the publisher’s separately available video, not the YouTube player.';
  if(source.social?.provider==='youtube')return 'This YouTube link is not a reviewed example. A separate creator-authorized video file is needed; most YouTube links will not produce a download.';
  if(source.social)return 'A separate creator-authorized source is needed for this social link. Watching and downloading are different.';
  if(source.commons)return 'Commons file page entered. Only explicitly silent creator-uploaded CC0 videos with verified timing can be rebuilt.';
  return 'Publisher link entered. Press Rebuild video to check it.';
 }catch{return 'This link is not a supported source format. Try an eligible publisher link or the reviewed example.';}
}
export function sourceCheckMessage(info){
 if(info?.social){
  if(info.kind==='publisher-parallel')return 'A reviewed separate publisher file is available for this link. Press Rebuild video to verify the entire silent file and create a new video. No download yet.';
  if(info.kind==='registered')return 'A creator-registered file is available for this exact post. Press Rebuild video to verify the entire silent file. No download yet.';
  if(info.kind==='official')return 'Creator access is configured for this post. The source and silent track still need verification. No download yet.';
  throw Error('Creator source provenance is unavailable.');
 }
 if(info?.commons)return 'This Commons file page can be checked. Permission, silent video, and timing still need verification. No download yet.';
 if(info?.original===true)return 'This is a reviewed original test link. Press Rebuild video to check the full source and create a new video. No download yet.';
 if(Number.isSafeInteger(info?.size)&&info.size>0)return 'A publisher source is available. Press Rebuild video to verify the complete file and create a new video. No download yet.';
 throw Error('Source availability could not be verified.');
}
export function rebuildSource(raw){
 const registered=approvedOriginalDestination(raw);
 if(registered){const original=ORIGINALS[new URLSearchParams(registered.split('?')[1]).get('source')];return {original,label:original.title};}
 const commons=canonicalCommonsPage(raw);if(commons)return {commons,label:commons};
 const page=canonicalPublisherPage(raw);
 if(!page){
  let social;try{social=parsePublicEmbed(raw);}catch{}
  if(social&&['youtube','tiktok','x','facebook'].includes(social.provider))return {social,label:social.sourceUrl};
  throw Error('This link does not expose verified source frames. Use an eligible publisher or registered creator video link.');
 }
 return {page,label:page};
}
export function validateGeometry(width,height,duration,maxSeconds=LIMITS.seconds){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width%2||height%2||width*height>LIMITS.pixels||width>1920||height>1920||!Number.isFinite(duration)||duration<=0||duration>maxSeconds)throw Error('Rebuild supports up to '+maxSeconds+' seconds and 1080p-sized even dimensions.');
}
export function requireActiveRebuild(signal){if(signal?.aborted)throw Error('Rebuild cancelled.');}
export function validateTiming(expected,time,duration,prior){
 if(!expected||!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0||time<=prior||Math.abs(time-expected.time)>Math.min(.001,expected.duration/4)||Math.abs(duration-expected.duration)>Math.min(.001,expected.duration/4))throw Error('Rebuilt frame timing differs from source.');
}
// Report the precise first failing frame without exposing frame data or URLs.
// Output frame dimensions must agree before drawing: drawing can silently scale.
export function verifyOutputFrame(expected,sample,index,initial,prior,width,height,ctx,snapshot){
 const frame='Frame '+(index+1)+(Number.isFinite(expected?.time)?' at '+expected.time.toFixed(6)+' seconds':'');
 const fail=reason=>{throw Error(frame+': '+reason+'. No download created.');};
 if(!expected)fail('Unexpected extra output frame');
 if(sample.displayWidth!==width||sample.displayHeight!==height)fail('Output frame dimensions differ from source');
 const time=sample.timestamp-initial;
 try{validateTiming(expected,time,sample.duration,prior);}catch{fail('Output frame timing differs from source');}
 let visual;
 try{sample.draw(ctx,0,0,width,height);visual=compareFrame(expected.colors,snapshot());}
 catch{fail('Output frame did not pass the visual comparison');}
 return {time,visual};
}
// Direct publishers must keep the checked source and credit visible on the
// result and in supported file metadata. Do not infer individual authorship.
export function directPublisherMetadata(page,provider,credit){
 if(canonicalPublisherPage(page)!==page)throw Error('Publisher page identity is unavailable.');
 if(canonicalNasaPage(page)){
  if(provider!=='NASA'||typeof credit!=='string'||! /^(?:NASA|NASA\/(?:JSC|GSFC)|NASA-GSFC|NASA \/ Johnson Space Center)$/i.test(credit))throw Error('Publisher credit is unavailable or inconsistent.');
 }else if(provider!=='USGS'||credit!=='USGS')throw Error('Publisher credit is unavailable or inconsistent.');
 return {title:page.split('/').filter(Boolean).at(-1),credit,page,policy:provider==='NASA'?'https://www.nasa.gov/nasa-brand-center/images-and-media/':page};
}
export function originalPublisherMetadata(original){
 if(!Object.values(ORIGINALS).includes(original))throw Error('Unknown reviewed original.');
 return {title:original.title,credit:original.credit,page:original.reference,policy:canonicalNasaPage(original.reference)?'https://www.nasa.gov/nasa-brand-center/images-and-media/':original.reference};
}
export async function inspectRebuildSource(raw,signal,variant=''){
 requireActiveRebuild(signal);
 const source=rebuildSource(raw);
 if(source.original)return {size:source.original.bytes,original:true};
 // The existing server route checks license, bounded silent header and both
 // checksums in a single operation. Do not claim readiness before it returns.
 if(source.commons){if(variant)throw Error('Unexpected Commons rendition.');return {commons:true,kind:'commons-verified'};}
 if(source.social){
  const response=await fetch('/api/social-rebuild-status?'+new URLSearchParams({url:source.social.sourceUrl}),{signal,cache:'no-store'});
  const gate=await response.json();
  if(response.ok&&gate.provider!==source.social.provider)throw Error('Creator source identity mismatch.');
  if(!response.ok||gate.ready!==true){
   if(response.ok&&gate.ready===false&&source.social.provider==='youtube')throw Error('Cannot rebuild this YouTube link. It does not have a verified separate creator-authorized video file in Video Bridge. No download created. (YouTube playback is not an authorized downloadable source.)');
   throw Error(gate.error||gate.reason||'Creator source is not configured.');
  }
  if(gate.provider!==source.social.provider)throw Error('Creator source identity mismatch.');
  const publisher=publisherSocialAlias(source.social);
  if(gate.kind==='publisher-parallel'&&(!publisher||gate.publisherPage!==publisher.page||gate.credit!==publisher.credit))throw Error('Publisher source identity mismatch.');
  if(!['registered','official','publisher-parallel'].includes(gate.kind))throw Error('Creator source provenance is unavailable.');
  if(gate.kind==='official' ? gate.version!==undefined : (typeof gate.version!=='string'||!/^[a-f0-9]{64}$/.test(gate.version)))throw Error('Creator source version was not verified. Check the link again.');
  return {social:true,kind:gate.kind,...(gate.version?{version:gate.version}:{})};
 }
 const nasa=canonicalNasaPage(source.page);
 if(variant&&(!nasa||!/^[a-f0-9]{64}$/.test(variant)))throw Error('Invalid publisher rendition.');
 const resp=await fetch('/api/publisher-rebuild-inspect?'+new URLSearchParams({source:source.page,...(variant?{variant}:{})}),{signal,cache:'no-store'});
 const info=await resp.json();
 if(!resp.ok)throw Error(info.error||'Publisher verification failed.');
 if(info.choices){
  if(!nasa||variant||!Array.isArray(info.choices)||!info.choices.length||info.choices.length>8||info.choices.some(c=>!(/^[a-f0-9]{64}$/.test(c.id||''))||typeof c.label!=='string'||c.label.length>120))throw Error('Invalid publisher rendition choices.');
  return {choices:info.choices};
 }
 if(!Number.isSafeInteger(info.size)||info.size<24||info.size>LIMITS.bytes)throw Error('Verified publisher file exceeds the 40 MB rebuild input limit.');
 if(variant&&info.variant!==variant)throw Error('Publisher rendition mismatch.');
 if(!/^[a-f0-9]{64}$/.test(info.version||'')||!Number.isFinite(info.durationSeconds)||info.durationSeconds<=0||info.durationSeconds>LIMITS.seconds)throw Error('Publisher version or whole-video duration could not be verified.');
 directPublisherMetadata(source.page,info.provider,info.credit);
 return {size:info.size,version:info.version,provider:info.provider,credit:info.credit};
}
export async function fetchRebuildSource(raw,signal,variant='',info=null){
 requireActiveRebuild(signal);
 const source=rebuildSource(raw);
 if(source.original)return {bytes:await fetchOriginalBounded(source.original,signal),label:source.label,kind:'publisher-direct',publisher:originalPublisherMetadata(source.original)};
 if(source.commons){
  if(variant||info?.commons!==true||info.kind!=='commons-verified')throw Error('Commons source was not selected for verification.');
  const response=await fetch('/api/commons-original?'+new URLSearchParams({source:source.commons}),{signal,cache:'no-store'});
  if(!response.ok){let message='Commons source could not be verified.';try{message=(await response.json()).error||message;}catch{}throw Error(message);}
  const {credit,sha1}=await readCommonsHeaders(response);
  const copy=await readVerifiedCopy(response,'video/webm');await verifyPublisherSha1(copy.bytes,sha1);
  return {...copy,label:source.label,kind:'commons-verified',publisher:{title:source.commons.split(':').at(-1).replace(/_/g,' '),credit,page:source.commons,policy:'https://creativecommons.org/publicdomain/zero/1.0/'}};
 }
 if(source.social){
  if(info?.social!==true||!['registered','official','publisher-parallel'].includes(info.kind)||(info.kind==='official'?info.version!==undefined:(typeof info.version!=='string'||!/^[a-f0-9]{64}$/.test(info.version))))throw Error('Creator source version was not checked. Check the link again.');
  const resp=await fetch('/api/social-rebuild-source',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:source.social.sourceUrl,...(info.version?{version:info.version}:{})}),signal,cache:'no-store'});
  if(!resp.ok){let reason='Creator source unavailable.';try{reason=(await resp.json()).error||reason;}catch{}throw Error(reason);}
  const kind=resp.headers.get('x-video-source-kind');
  if(kind!==info.kind){await discardVerifiedResponse(resp);throw Error('Creator source provenance changed. No video created.');}
  if(resp.headers.get('x-video-version')!==(info.version??null)){await discardVerifiedResponse(resp);throw Error('Creator source version changed. No video created.');}
  const publisher=kind==='publisher-parallel'?publisherSocialAlias(source.social):null;
  if(kind==='publisher-parallel'&&!publisher){await discardVerifiedResponse(resp);throw Error('Publisher association is not verified.');}
  const copy=await readVerifiedCopy(resp,'video/mp4',LIMITS.socialBytes,publisher?{size:publisher.expectedBytes,sha:publisher.sha256}:{});
  if(publisher&&(copy.sha!==publisher.sha256||copy.bytes.length!==publisher.expectedBytes))throw Error('Reviewed publisher source changed.');
  return {...copy,label:source.label,kind,publisher};
 }
 if(variant&&!/^[a-f0-9]{64}$/.test(variant))throw Error('Invalid publisher rendition.');
 const nasa=canonicalNasaPage(source.page);
 if(variant&&!nasa)throw Error('Unexpected rendition.');
 if(!/^[a-f0-9]{64}$/.test(info?.version||''))throw Error('Publisher version was not verified.');
 const publisher=directPublisherMetadata(source.page,info.provider,info.credit);
 const params=new URLSearchParams({source:source.page,version:info.version,...(variant?{variant}:{})});
 const resp=await fetch('/api/publisher-rebuild-source?'+params,{signal,cache:'no-store'});
 if(!resp.ok){let error='Publisher file is not eligible for reconstruction.';try{error=(await resp.json()).error||error;}catch{}throw Error(error);}
 if(resp.headers.get('x-video-version')!==info.version){await discardVerifiedResponse(resp);throw Error('Publisher version changed. No video created.');}
 if(resp.headers.get('x-video-provider')!==info.provider||resp.headers.get('x-video-credit')!==info.credit){await discardVerifiedResponse(resp);throw Error('Publisher credit changed. No video created.');}
 return {...await readVerifiedCopy(resp,'video/mp4',LIMITS.bytes,{size:info.size}),label:source.label,kind:'publisher-direct',publisher};
}
// Do not start a full media transfer until the browser has loaded its local
// conversion engine. A failed engine load must not leave a download running.
export async function prepareRebuildInputs(raw,signal,variant,info,loadCodec=()=>import('/mediabunny-1.66.8.js'),transfer=fetchRebuildSource){
 requireActiveRebuild(signal);
 const lib=await loadCodec();
 requireActiveRebuild(signal);
 if(!lib||typeof lib.Input!=='function'||typeof lib.canEncodeVideo!=='function')throw Error('Video processing engine is unavailable. Reload and try again.');
 const copy=await transfer(raw,signal,variant,info);
 requireActiveRebuild(signal);
 return {copy,lib};
}
// Only give the muxer a fixed-rate hint if every source timestamp and
// duration already fit that cadence to sub-microsecond accuracy. Variable
// timing stays explicit; no frames are dropped or retimed to a guessed rate.
export function sourceRatePlan(packets,end){
 const average=packets.length/end;
 if(!packets.length||!Number.isFinite(average)||average<=0)throw Error('Invalid source frame rate.');
 const step=end/packets.length;
 const fixed=packets.every((p,i)=>Math.abs(p.time-i*step)<1e-7&&Math.abs(p.duration-step)<1e-7);
 return {capabilityRate:average,trackRate:fixed?average:null};
}
export function validateEncodedOutput(buf,encoded,expected){
 if(!buf||!buf.byteLength)throw Error('Encoder created no video. No download created.');
 if(encoded!==expected)throw Error('Encoder produced '+encoded+' of '+expected+' source frames. No download created.');
 if(buf.byteLength>LIMITS.output)throw Error('Rebuilt video is '+(buf.byteLength/1e6).toFixed(2)+' MB, exceeding the 25 MB output limit. No download created.');
}
export function enforceOutputBudget(bytes){
 if(bytes>LIMITS.output)throw Error('Encoded frames exceeded the 25 MB output limit. No download created.');
}
export async function rebuildBytes(bytes,lib,canvas,signal,onProgress=()=>{},metadata=null,maxSeconds=LIMITS.socialSeconds,sourceFormat='mp4'){
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>(maxSeconds===LIMITS.seconds?LIMITS.bytes:LIMITS.socialBytes))throw Error('Invalid or oversized source file.');
 const check=()=>{if(signal?.aborted)throw Error('Rebuild cancelled.');};
 const {Input,BufferSource,MP4,WEBM,VideoSampleSink,EncodedPacketSink,CanvasSource,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,canEncodeVideo}=lib;
 const resources=rebuildResources(canvas);
 let input,verification,output,abort;
 try{
  check();if(!['mp4','webm'].includes(sourceFormat))throw Error('Unverified source container.');
  input=resources.input(new Input({source:new BufferSource(bytes),formats:sourceFormat==='webm'?[WEBM]:[MP4]}));
  abort=resources.interrupt;signal?.addEventListener('abort',abort,{once:true});
  const videos=await input.getVideoTracks();check();const audio=await input.getAudioTracks();check();
  if(videos.length!==1||audio.length!==0)throw Error('Only verified silent single-video-track sources are supported.');
  const track=videos[0],width=await track.getDisplayWidth();check();const height=await track.getDisplayHeight();check();const duration=await input.computeDuration();check();
  if(![LIMITS.socialSeconds,LIMITS.seconds].includes(maxSeconds))throw Error('Invalid rebuild duration limit.');
  const movie=sourceFormat==='webm'?readWebmTimeline(bytes,maxSeconds):readMovieTimeline(bytes,maxSeconds);
  if(sourceFormat==='webm'&&(movie.width!==width||movie.height!==height))throw Error('WebM display dimensions differ from verified header.');
  validateGeometry(width,height,movie.seconds,maxSeconds);
  const packetTimes=[];for await(const packet of new EncodedPacketSink(track).packets()){
   check();if(packetTimes.length>=LIMITS.frames)throw Error('Too many source frames. No video created.');
   packetTimes.push({time:packet.timestamp,duration:packet.duration});
  }
  packetTimes.sort((a,b)=>a.time-b.time);
  const sourceEnd=sourceFormat==='webm'?compareWebmPackets(movie,packetTimes,duration):validatePresentation(movie,duration,packetTimes);
  if(!await track.canDecode())throw Error('Source cannot be decoded on this device.');check();
  const bitrate=Math.min(6_000_000,Math.max(1_000_000,Math.round(width*height*4)));
  const rate=sourceRatePlan(packetTimes,sourceEnd);
  const options={width,height,bitrate,frameRate:rate.capabilityRate,latencyMode:'quality'};
  let codec,format,mime;
  const avc=await canEncodeVideo('avc',options);check();
  if(avc){codec='avc';format=new Mp4OutputFormat();mime='video/mp4';}
  else if(await canEncodeVideo('vp8',options)){check();codec='vp8';format=new WebMOutputFormat();mime='video/webm';}
  else throw Error('No suitable video encoder is available on this device.');
  check();resources.canvas(width,height);const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas not available.');const snapshot=frameSampler(canvas);
  const target=new BufferTarget();output=resources.output(new Output({format,target}));let encoded=0,encodedBytes=0;
  const source=new CanvasSource(canvas,{codec,bitrate,latencyMode:'quality',onEncodedPacket:p=>{encoded++;encodedBytes+=p.data.byteLength;}});
  output.addVideoTrack(source,rate.trackRate===null?{}:{frameRate:rate.trackRate});
  if(metadata)output.setMetadataTags({title:metadata.title,artist:metadata.credit,comment:'New encoding of publisher-provided silent video: '+metadata.page+' | Usage: '+metadata.policy+' | Not extracted from a social player; no endorsement implied.'});
  await output.start();check();

  const times=[];let first=null,last=-Infinity,end=0;
  for await(const sample of new VideoSampleSink(track).samples()){
   try{
    check();if(times.length>=LIMITS.frames||sample.displayWidth!==width||sample.displayHeight!==height||!Number.isFinite(sample.timestamp)||sample.timestamp<=last||!Number.isFinite(sample.duration)||sample.duration<=0)throw Error('Invalid or excessive source frames.');
    first??=sample.timestamp;const time=sample.timestamp-first;end=time+sample.duration;
    validateTiming(packetTimes[times.length],sample.timestamp,sample.duration,last);
    if(end>maxSeconds+.002)throw Error('Source exceeds duration limit.');
    sample.draw(ctx,0,0,width,height);const colors=snapshot();await source.add(time,sample.duration);enforceOutputBudget(encodedBytes);
    times.push({time,duration:sample.duration,colors});last=sample.timestamp;
    if(times.length%10===0)onProgress('Rebuilt '+times.length+' source frames…');
   }finally{sample.close();}
  }
  if(times.length!==packetTimes.length||Math.abs(end-sourceEnd)>movie.tolerance||Math.abs(end-movie.seconds)>movie.tolerance)throw Error('Decoded source coverage is incomplete.');
  check();onProgress('Verifying the new video…');await output.finalize();check();
  const buf=target.buffer;validateEncodedOutput(buf,encoded,times.length);
  verification=resources.input(new Input({source:new BufferSource(buf),formats:[MP4,WEBM]}));const vt=await verification.getVideoTracks(),at=await verification.getAudioTracks();
  if(vt.length!==1||at.length!==0||await vt[0].getDisplayWidth()!==width||await vt[0].getDisplayHeight()!==height||!await vt[0].canDecode())throw Error('Output track failed verification.');
  let count=0,initial=null,prior=-Infinity,meanTotal=0,peak=0;
  for await(const sample of new VideoSampleSink(vt[0]).samples()){
   try{check();initial??=sample.timestamp;const {time,visual}=verifyOutputFrame(times[count],sample,count,initial,prior,width,height,ctx,snapshot);meanTotal+=visual.mean;peak=Math.max(peak,visual.peak);prior=time;count++;if(count%10===0)onProgress('Checking picture and timing: '+count+' of '+times.length+' frames…');}finally{sample.close();}
  }
  const outputDuration=await verification.computeDuration();
  if(count!==times.length||!Number.isFinite(outputDuration)||Math.abs(outputDuration-end)>.001||Math.abs(initial||0)>.001||(mime==='video/mp4'&&Math.abs(readMovieTimeline(new Uint8Array(buf),maxSeconds).seconds-end)>.002))throw Error('Rebuilt video failed frame-count or duration verification.');
  check();return {blob:new Blob([buf],{type:mime}),width,height,duration:outputDuration,frames:count,codec,visual:{mean:meanTotal/count,peak}};
 }finally{
  if(abort)signal?.removeEventListener('abort',abort);await resources.settle();
 }
}
if(typeof document!=='undefined'&&document.getElementById('linkRebuildForm')){
 const $=id=>document.getElementById(id),form=$('linkRebuildForm'),field=$('linkRebuildUrl'),start=$('linkRebuildStart'),checkSource=$('linkRebuildCheck'),cancel=$('linkRebuildCancel'),status=$('linkRebuildStatus'),preview=$('linkRebuildPreview'),save=$('linkRebuildSave'),wrap=$('linkRebuildResult'),canvas=$('linkRebuildCanvas'),choiceBox=$('linkRebuildChoiceBox'),choice=$('linkRebuildChoice'),example=$('linkRebuildExample'),eligibility=$('linkRebuildEligibility');
 let active=null,objectUrl=null;
 function clear(){preview.pause();preview.removeAttribute('src');preview.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;save.removeAttribute('href');wrap.hidden=true;}
 function ready(message){status.className='status';status.textContent=message;}
 function inputChanged(){clear();choiceBox.hidden=true;choice.replaceChildren(new Option('Select publisher version',''));eligibility.textContent=rebuildEligibilityHint(field.value);const shared=Boolean(rebuildShareInput(field.value));start.textContent=shared?'Resolve shared link':'Rebuild video';checkSource.hidden=shared;ready(field.value.trim()?(shared?'Link changed. Press Resolve shared link first.':'Link changed. Press Rebuild video to verify it.'):'Ready. Paste an authorized video link.');}
 field.addEventListener('input',inputChanged);
 example.addEventListener('click',()=>{if(active)return;field.value=REBUILD_EXAMPLES.youtube;inputChanged();});
 const linked=typeof location==='undefined'?{sourceUrl:'',invalid:false}:inspectRebuildLinkPrefill(location.search);
 const prefill=linked.sourceUrl||(!linked.invalid&&typeof location!=='undefined'?rebuildExample(location.search):null);
 if(linked.invalid){field.value='';inputChanged();status.className='status error';status.textContent='Invalid or ambiguous shared rebuild link. No source was checked. Paste one supported link.';try{history.replaceState(null,'','/rebuild-link.html');}catch{}}
 else if(prefill&&!field.value){field.value=prefill;inputChanged();if(linked.sourceUrl){try{history.replaceState(null,'',rebuildLinkPath(linked.sourceUrl));}catch{}}}
 else {eligibility.textContent=rebuildEligibilityHint(field.value);start.textContent=rebuildShareInput(field.value)?'Resolve shared link':'Rebuild video';checkSource.hidden=Boolean(rebuildShareInput(field.value));}
 choice.addEventListener('change',()=>{clear();ready(choice.value?'Publisher version changed. Press Rebuild video to verify it.':'Choose a publisher version, then press Rebuild video.');});
 cancel.addEventListener('click',()=>active?.abort());
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(active)return;clear();const controller=new AbortController();active=controller;const checkOnly=event.submitter?.value==='check';start.disabled=true;checkSource.disabled=true;field.disabled=true;choice.disabled=true;example.disabled=true;cancel.hidden=false;status.className='status';status.textContent='Verifying authorized source…';const timer=setTimeout(()=>controller.abort(),180000);
  try{
   const raw=field.value,variant=choice.value;
   if(rebuildShareInput(raw)){
    status.textContent='Resolving public shared link…';
    const canonical=await resolveRebuildShare(raw,controller.signal);
    if(controller.signal.aborted)throw Error('Rebuild cancelled.');
    field.value=canonical;inputChanged();try{history.replaceState(null,'',rebuildLinkPath(canonical));}catch{}ready('Shared link resolved. Press Rebuild video to check source eligibility.');return;
   }
   const info=await inspectRebuildSource(raw,controller.signal,variant);
   requireActiveRebuild(controller.signal);
   if(info.choices){choice.replaceChildren(new Option('Select publisher version',''),...info.choices.map(c=>new Option(c.label,c.id)));choiceBox.hidden=false;status.textContent='Choose a publisher rendition, then check the source or rebuild it.';return;}
   if(checkOnly){ready(sourceCheckMessage(info));return;}
   const {copy:{bytes,kind,publisher},lib}=await prepareRebuildInputs(raw,controller.signal,variant,info);if((info.social||info.commons)&&kind!==info.kind)throw Error('Verified source provenance changed during verification.');if(!info.social&&!info.commons&&bytes.length!==info.size)throw Error('Publisher source length changed during verification.');
   const result=await rebuildBytes(bytes,lib,canvas,controller.signal,message=>{if(!controller.signal.aborted)status.textContent=message;},publisher,info.social||info.commons?LIMITS.socialSeconds:LIMITS.seconds,info.commons?'webm':'mp4');
   if(controller.signal.aborted)throw Error('Rebuild cancelled.');
   objectUrl=URL.createObjectURL(result.blob);preview.src=objectUrl;save.href=objectUrl;save.download='VideoBridge-rebuilt.'+(result.blob.type==='video/mp4'?'mp4':'webm');
   $('linkRebuildDetails').textContent=result.frames+' frames · '+result.width+' × '+result.height+' · '+result.duration.toFixed(2)+' seconds · '+(result.blob.size/1e6).toFixed(2)+' MB · '+result.codec.toUpperCase()+' · silent · every frame passed sampled color and timing checks'+(kind==='registered'?' · creator-registered original; visual match to embed not independently verified':kind==='official'?' · creator-authorized platform source':kind==='publisher-parallel'?' · publisher-provided file; YouTube rendition not independently compared':kind==='commons-verified'?' · verified creator-uploaded CC0 Commons source':kind==='publisher-direct'?' · separately published silent source':'');
   const credit=$('linkRebuildCredit');credit.hidden=!publisher;credit.textContent=publisher?'Credit: '+publisher.credit+' | Source: '+publisher.page:'';
   wrap.hidden=false;status.className='status good';status.textContent='New video verified. Download or preview it below.';
  }catch(e){const cancelled=controller.signal.aborted;controller.abort();clear();status.className='status error';status.textContent=cancelled?'Rebuild cancelled or timed out.':e.message||'Rebuild failed.';}
  finally{clearTimeout(timer);active=null;start.disabled=false;checkSource.disabled=false;field.disabled=false;choice.disabled=false;example.disabled=false;cancel.hidden=true;}
 });
 addEventListener('pagehide',()=>{active?.abort();clear();});
}
