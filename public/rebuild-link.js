import {ORIGINALS,approvedOriginalDestination,fetchOriginalBounded} from './frame-core.js?v=1.5.77';
import {canonicalPublisherPage,canonicalNasaPage} from './usgs-link.js?v=1.5.77';
import {reviewedYouTubeCounterpart} from './youtube-publisher-catalog.js?v=1.5.77';
import {parsePublicEmbed,playerSharePath} from './public-embed.js?v=1.5.77';
import {readVerifiedCopy} from './verified-copy.js?v=1.5.77';
export const LIMITS=Object.freeze({bytes:15_000_000,output:25_000_000,seconds:30,frames:1800,pixels:1920*1080});
export function rebuildSource(raw){
 const registered=approvedOriginalDestination(raw);
 if(registered){const original=ORIGINALS[new URLSearchParams(registered.split('?')[1]).get('source')];return {original,label:original.title};}
 const page=canonicalPublisherPage(raw);
 if(!page){
  let social;try{social=parsePublicEmbed(raw);}catch{}
  if(social&&['youtube','tiktok','x','facebook'].includes(social.provider))return {social,label:social.sourceUrl};
  throw Error('This link does not expose verified source frames. Use an eligible publisher or registered creator video link.');
 }
 return {page,label:page};
}
export function validateGeometry(width,height,duration){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width%2||height%2||width*height>LIMITS.pixels||width>1920||height>1920||!Number.isFinite(duration)||duration<=0||duration>LIMITS.seconds)throw Error('Rebuild supports up to 30 seconds and 1080p-sized even dimensions.');
}
export function validateTiming(expected,time,duration,prior){
 if(!expected||!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0||time<=prior||Math.abs(time-expected.time)>.017||Math.abs(duration-expected.duration)>.017)throw Error('Rebuilt frame timing differs from source.');
}
export async function inspectRebuildSource(raw,signal,variant=''){
 const source=rebuildSource(raw);
 if(source.original)return {size:source.original.bytes};
 if(source.social){
  const response=await fetch('/api/social-rebuild-status?'+new URLSearchParams({url:source.social.sourceUrl}),{signal,cache:'no-store'});
  const gate=await response.json();
  if(!response.ok||gate.ready!==true)throw Error(gate.error||gate.reason||'Creator source is not configured.');
  if(gate.provider!==source.social.provider)throw Error('Creator source identity mismatch.');
  if(!['registered','official','publisher-counterpart'].includes(gate.kind)||gate.kind==='publisher-counterpart'&&!reviewedYouTubeCounterpart(source.social))throw Error('Creator source provenance is unavailable.');
  return {social:true,kind:gate.kind};
 }
 const nasa=canonicalNasaPage(source.page);
 if(variant&&(!nasa||!/^[a-f0-9]{64}$/.test(variant)))throw Error('Invalid publisher rendition.');
 const resp=await fetch((nasa?'/api/publisher-inspect?':'/api/usgs-inspect?')+new URLSearchParams({source:source.page,...(variant?{variant}:{})}),{signal,cache:'no-store'});
 const info=await resp.json();
 if(!resp.ok)throw Error(info.error||'Publisher verification failed.');
 if(info.choices){
  if(!nasa||variant||!Array.isArray(info.choices)||!info.choices.length||info.choices.length>8||info.choices.some(c=>!(/^[a-f0-9]{64}$/.test(c.id||''))||typeof c.label!=='string'||c.label.length>120))throw Error('Invalid publisher rendition choices.');
  return {choices:info.choices};
 }
 if(!Number.isSafeInteger(info.size)||info.size<24||info.size>LIMITS.bytes)throw Error('Verified publisher file exceeds the 15 MB rebuild input limit.');
 if(variant&&info.variant!==variant)throw Error('Publisher rendition mismatch.');
 return {size:info.size};
}
export async function fetchRebuildSource(raw,signal,variant=''){
 const source=rebuildSource(raw);
 if(source.original)return {bytes:await fetchOriginalBounded(source.original,signal),label:source.label};
 if(source.social){
  const resp=await fetch('/api/social-rebuild-source',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:source.social.sourceUrl}),signal,cache:'no-store'});
  if(!resp.ok){let reason='Creator source unavailable.';try{reason=(await resp.json()).error||reason;}catch{}throw Error(reason);}
  const kind=resp.headers.get('x-video-source-kind');
  if(!['registered','official','publisher-counterpart'].includes(kind))throw Error('Creator source provenance is unavailable.');
  const copy=await readVerifiedCopy(resp);const counterpart=kind==='publisher-counterpart'?reviewedYouTubeCounterpart(source.social):null;
  if(kind==='publisher-counterpart'&&(!counterpart||copy.bytes.length!==counterpart.bytes||copy.sha!==counterpart.sha256))throw Error('Publisher counterpart checksum or identity mismatch.');
  return {...copy,label:source.label,kind,counterpart};
 }
 if(variant&&!/^[a-f0-9]{64}$/.test(variant))throw Error('Invalid publisher rendition.');
 const nasa=canonicalNasaPage(source.page);
 if(variant&&!nasa)throw Error('Unexpected rendition.');
 const params=new URLSearchParams({source:source.page,...(variant?{variant}:{})});
 const prefix=nasa?'/api/publisher-':'/api/usgs-';
 const resp=await fetch(prefix+'original?'+params,{signal,cache:'no-store'});
 if(!resp.ok){let error='Publisher file is not eligible for reconstruction.';try{error=(await resp.json()).error||error;}catch{}throw Error(error);}
 return {...await readVerifiedCopy(resp),label:source.label};
}
// The demuxer can expose encoded samples outside a MOV/MP4 edit-list
// presentation window. Read the independent movie header before encoding.
// Support one normal-speed edit only; refuse complex edits rather than
// claiming that decoded-but-hidden frames reflect native playback.
export function mp4PresentationDuration(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const boxes=(start,end)=>{const out=[];for(let off=start;off<end;){
  if(out.length>=128||off+8>end)throw Error('Invalid MP4 presentation metadata.');
  let size=view.getUint32(off),head=8;const type=String.fromCharCode(...bytes.subarray(off+4,off+8));
  if(size===1){if(off+16>end)throw Error('Invalid MP4 presentation box.');const n=view.getBigUint64(off+8);if(n>BigInt(end-off))throw Error('Invalid MP4 presentation box size.');size=Number(n);head=16;}
  if(!size)size=end-off;if(size<head||off+size>end)throw Error('Invalid MP4 presentation box size.');out.push({type,start:off+head,end:off+size});off+=size;
 }return out;};
 const one=(list,type)=>{const found=list.filter(b=>b.type===type);if(found.length!==1)throw Error('Missing or ambiguous MP4 '+type+' metadata.');return found[0];};
 const children=b=>boxes(b.start,b.end);
 const moov=one(boxes(0,bytes.length),'moov'),movie=children(moov),mvhd=one(movie,'mvhd');
 const version=bytes[mvhd.start];let scale,duration;
 if(version===0&&mvhd.end-mvhd.start>=20){scale=view.getUint32(mvhd.start+12);duration=view.getUint32(mvhd.start+16);if(duration===0xffffffff)throw Error('Indeterminate MP4 duration.');}
 else if(version===1&&mvhd.end-mvhd.start>=32){scale=view.getUint32(mvhd.start+20);duration=Number(view.getBigUint64(mvhd.start+24));}
 else throw Error('Unsupported MP4 movie header.');
 const seconds=duration/scale;if(!Number.isSafeInteger(duration)||!Number.isFinite(seconds)||seconds<=0||seconds>LIMITS.seconds)throw Error('MP4 presentation duration is outside the rebuild limit.');
 const track=one(movie,'trak'),edits=children(track).filter(b=>b.type==='edts');
 if(edits.length>1)throw Error('Ambiguous MP4 edit list.');
 if(edits.length){const elst=one(children(edits[0]),'elst'),a=elst.start,v=bytes[a];
  if(elst.end-a<8||view.getUint32(a+4)!==1)throw Error('Complex MP4 edit lists are not supported.');
  let length,mediaTime,rate;
  if(v===0&&elst.end-a===20){length=view.getUint32(a+8);mediaTime=view.getInt32(a+12);rate=view.getInt32(a+16);}
  else if(v===1&&elst.end-a===28){length=Number(view.getBigUint64(a+8));mediaTime=Number(view.getBigInt64(a+16));rate=view.getInt32(a+24);}
  else throw Error('Unsupported MP4 edit list.');
  if(!Number.isSafeInteger(length)||!Number.isSafeInteger(mediaTime)||mediaTime<0||rate!==65536||Math.abs(length/scale-seconds)>0.001)throw Error('Unsupported MP4 presentation edit.');
 }
 return seconds;
}
export function presentationSample(time,duration,end){
 if(!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0)throw Error('Invalid source frame timing.');
 // Mediabunny already shifts a single normal edit by media start. Only
 // retain the part of each decoded sample within the native presentation.
 const lo=Math.max(0,time),hi=Math.min(end,time+duration);
 if(hi-lo<=0.000001)return null;
 return {time:lo,duration:hi-lo};
}
// Compact RGB signatures for every presented frame. These are a fail-closed
// visual guard, not mathematical proof of pixel-identical video.
export function compareFrameSignature(a,b){
 if(a.length!==b.length||a.length<4||a.length%4)throw Error('Invalid frame signature.');
 let sum=0,x=0,y=0,xx=0,yy=0,xy=0;const n=a.length/4;
 for(let i=0;i<a.length;i+=4){const u=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2],v=.2126*b[i]+.7152*b[i+1]+.0722*b[i+2];
  sum+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v;}
 x/=n;y/=n;const vx=Math.max(0,xx/n-x*x),vy=Math.max(0,yy/n-y*y),cov=xy/n-x*y;
 const ssim=(2*x*y+6.5025)*(2*cov+58.5225)/((x*x+y*y+6.5025)*(vx+vy+58.5225));
 const mean=sum/(n*3);return {ssim,mean,pass:Number.isFinite(ssim)&&ssim>=.90&&mean<=8};
}
export async function rebuildBytes(bytes,lib,canvas,signal,onProgress=()=>{}){
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>LIMITS.bytes)throw Error('Invalid or oversized source file.');
 const check=()=>{if(signal?.aborted)throw Error('Rebuild cancelled.');};
 const {Input,BufferSource,MP4,WEBM,VideoSampleSink,CanvasSource,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,canEncodeVideo}=lib;
 let input,verification,output,abort;
 try{
  check();input=new Input({source:new BufferSource(bytes),formats:[MP4]});
  const videos=await input.getVideoTracks(),audio=await input.getAudioTracks();
  if(videos.length!==1||audio.length!==0)throw Error('Only verified silent single-video-track sources are supported.');
  const track=videos[0],width=await track.getDisplayWidth(),height=await track.getDisplayHeight(),duration=mp4PresentationDuration(bytes);
  validateGeometry(width,height,duration);if(!await track.canDecode())throw Error('Source cannot be decoded on this device.');check();
  const bitrate=Math.round(Math.min(12_000_000,LIMITS.output*8*.86/duration,Math.max(1_500_000,width*height*6,bytes.length*8/duration*1.15)));
  const options={width,height,bitrate,frameRate:30,latencyMode:'quality'};
  let codec,format,mime;
  if(await canEncodeVideo('avc',options)){codec='avc';format=new Mp4OutputFormat();mime='video/mp4';}
  else if(await canEncodeVideo('vp8',options)){codec='vp8';format=new WebMOutputFormat();mime='video/webm';}
  else throw Error('No suitable video encoder is available on this device.');
  check();canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas not available.');
  const tiny=canvas.ownerDocument.createElement('canvas');tiny.width=64;tiny.height=64;const tinyCtx=tiny.getContext('2d',{alpha:false,willReadFrequently:true});if(!tinyCtx)throw Error('Frame verification canvas unavailable.');
  const signature=()=>tinyCtx.getImageData(0,0,64,64).data;
  const target=new BufferTarget();output=new Output({format,target});let encoded=0;
  const source=new CanvasSource(canvas,{codec,bitrate,latencyMode:'quality',onEncodedPacket:()=>encoded++});
  output.addVideoTrack(source);await output.start();
  abort=()=>{input?.dispose();verification?.dispose();if(output?.state==='started')output.cancel().catch(()=>{});};signal?.addEventListener('abort',abort,{once:true});
  const times=[];let first=null,last=-Infinity,end=0,decoded=0;
  for await(const sample of new VideoSampleSink(track).samples()){
   try{
    check();if(++decoded>LIMITS.frames||sample.displayWidth!==width||sample.displayHeight!==height||sample.timestamp<=last)throw Error('Invalid source frames.');
    last=sample.timestamp;const visible=presentationSample(sample.timestamp,sample.duration,duration);if(!visible)continue;
    if(times.length>=LIMITS.frames)throw Error('Excessive source frames.');
    first??=visible.time;const time=visible.time-first;end=time+visible.duration;
    if(end>LIMITS.seconds+.06)throw Error('Source exceeds duration limit.');
    sample.draw(ctx,0,0,width,height);tinyCtx.drawImage(canvas,0,0,64,64);const pixels=signature();await source.add(time,visible.duration);
    times.push({time,duration:visible.duration,pixels});
    if(times.length%10===0)onProgress('Rebuilt '+times.length+' source frames…');
   }finally{sample.close();}
  }
  if(!times.length||first>.06||Math.abs(first+end-duration)>.06)throw Error('Decoded source coverage is incomplete.');
  check();onProgress('Verifying the new video…');await output.finalize();check();
  const buf=target.buffer;if(!buf||buf.byteLength===0||buf.byteLength>LIMITS.output||encoded!==times.length)throw Error('Output size or encoded frame count failed verification.');
  verification=new Input({source:new BufferSource(buf),formats:[MP4,WEBM]});const vt=await verification.getVideoTracks(),at=await verification.getAudioTracks();
  if(vt.length!==1||at.length!==0||await vt[0].getDisplayWidth()!==width||await vt[0].getDisplayHeight()!==height||!await vt[0].canDecode())throw Error('Output track failed verification.');
  let count=0,initial=null,prior=-Infinity,minSimilarity=1,maxMean=0;
  for await(const sample of new VideoSampleSink(vt[0]).samples()){
   try{check();initial??=sample.timestamp;const time=sample.timestamp-initial;validateTiming(times[count],time,sample.duration,prior);sample.draw(ctx,0,0,width,height);tinyCtx.drawImage(canvas,0,0,64,64);const match=compareFrameSignature(times[count].pixels,signature());if(!match.pass)throw Error('Rebuilt visual frame '+(count+1)+' differs from the source (similarity '+match.ssim.toFixed(4)+', mean RGB error '+match.mean.toFixed(2)+'). No download created.');minSimilarity=Math.min(minSimilarity,match.ssim);maxMean=Math.max(maxMean,match.mean);prior=time;count++;}finally{sample.close();}
  }
  const outputDuration=await verification.computeDuration();
  if(count!==times.length||!Number.isFinite(outputDuration)||Math.abs(outputDuration-end)>.06)throw Error('Rebuilt video failed frame-count or duration verification.');
  check();return {blob:new Blob([buf],{type:mime}),width,height,duration:outputDuration,frames:count,codec,minSimilarity,maxMean};
 }finally{
  if(abort)signal?.removeEventListener('abort',abort);input?.dispose();verification?.dispose();if(output?.state==='started')await output.cancel().catch(()=>{});
 }
}
if(typeof document!=='undefined'&&document.getElementById('linkRebuildForm')){
 const $=id=>document.getElementById(id),form=$('linkRebuildForm'),field=$('linkRebuildUrl'),start=$('linkRebuildStart'),cancel=$('linkRebuildCancel'),status=$('linkRebuildStatus'),preview=$('linkRebuildPreview'),save=$('linkRebuildSave'),wrap=$('linkRebuildResult'),canvas=$('linkRebuildCanvas'),choiceBox=$('linkRebuildChoiceBox'),choice=$('linkRebuildChoice');
 let active=null,objectUrl=null;
 const fallback=$('linkRebuildFallback'),watch=$('linkRebuildWatch'),credit=$('linkRebuildCredit'),referenceBox=$('linkRebuildReferenceBox'),reference=$('linkRebuildReference');
 const prefill=new URLSearchParams(location.search).getAll('url');if(prefill.length===1){try{const p=parsePublicEmbed(prefill[0]);if(p.provider==='youtube')field.value=p.sourceUrl;}catch{}}
 function clear(){preview.pause();preview.removeAttribute('src');preview.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;save.removeAttribute('href');save.hidden=true;wrap.hidden=true;fallback.hidden=true;watch.removeAttribute('href');credit.hidden=true;referenceBox.hidden=true;reference.removeAttribute('href');}
 field.addEventListener('input',()=>{clear();choiceBox.hidden=true;choice.replaceChildren(new Option('Select publisher version',''));});
 choice.addEventListener('change',clear);
 cancel.addEventListener('click',()=>active?.abort());
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(active)return;clear();const controller=new AbortController();active=controller;start.disabled=true;field.disabled=true;choice.disabled=true;cancel.hidden=false;status.className='status';status.textContent='Verifying authorized source…';const timer=setTimeout(()=>controller.abort(),180000);
  try{
   const raw=field.value,variant=choice.value;const info=await inspectRebuildSource(raw,controller.signal,variant);
   if(info.choices){choice.replaceChildren(new Option('Select publisher version',''),...info.choices.map(c=>new Option(c.label,c.id)));choiceBox.hidden=false;status.textContent='Choose a publisher rendition and press Recreate video again.';return;}
   const [{bytes,kind,counterpart},lib]=await Promise.all([fetchRebuildSource(raw,controller.signal,variant),import('/mediabunny-1.66.8.js')]);if(info.social&&kind!==info.kind)throw Error('Creator source provenance changed during verification.');if(!info.social&&bytes.length!==info.size)throw Error('Publisher source length changed during verification.');
   const result=await rebuildBytes(bytes,lib,canvas,controller.signal,message=>{status.textContent=message;});
   if(controller.signal.aborted)throw Error('Rebuild cancelled.');
   if(counterpart&&(result.frames!==counterpart.frames||result.width!==counterpart.width||result.height!==counterpart.height))throw Error('Rebuilt counterpart differs from independently verified frame count or dimensions. No download created.');
   objectUrl=URL.createObjectURL(result.blob);preview.src=objectUrl;save.href=objectUrl;save.download='VideoBridge-rebuilt.'+(result.blob.type==='video/mp4'?'mp4':'webm');
   $('linkRebuildDetails').textContent=result.frames+' frames · '+result.width+' × '+result.height+' · '+result.duration.toFixed(2)+' seconds · '+(result.blob.size/1e6).toFixed(2)+' MB · '+result.codec.toUpperCase()+' · silent · every frame passed visual guard'+(kind==='publisher-counterpart'?' · independently hosted publisher counterpart; visual match to YouTube playback not independently verified':kind==='registered'?' · creator-registered original; visual match to embed not independently verified':kind==='official'?' · creator-authorized platform source':'');
   if(counterpart){credit.textContent=counterpart.title+' · Credit: '+counterpart.credit;credit.hidden=false;reference.href=counterpart.reference;referenceBox.hidden=false;}
   save.hidden=false;wrap.hidden=false;status.className='status good';status.textContent='Verified. Your recreated video is ready to download.';
  }catch(e){clear();status.className='status error';status.textContent=controller.signal.aborted?'Rebuild cancelled or timed out.':e.message||'Rebuild failed.';
   if(!controller.signal.aborted){try{const p=parsePublicEmbed(field.value);if(p.provider==='youtube'){watch.href=playerSharePath(p.sourceUrl);fallback.hidden=false;}}catch{}}}
  finally{clearTimeout(timer);active=null;start.disabled=false;field.disabled=false;choice.disabled=false;cancel.hidden=true;}
 });
 addEventListener('pagehide',()=>{active?.abort();clear();});
}

