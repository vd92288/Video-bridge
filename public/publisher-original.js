import {canonicalPublisherPage,canonicalNasaPage} from './usgs-link.js?v=1.5.65';
import {verifySourceHash} from './frame-core.js?v=1.5.65';
export function validateCopyHeaders(resp){
 if(resp.status===429)throw Error('Publisher is limiting requests. Try later; no automatic retry.');
 if(!resp.ok||String(resp.headers.get('content-type')||'').split(';')[0]!=='video/mp4')throw Error('Could not obtain eligible publisher video.');
 const size=Number(resp.headers.get('content-length')),sha=resp.headers.get('x-video-sha256');
 if(!Number.isSafeInteger(size)||size<=0||size>15_000_000||!(/^[a-f0-9]{64}$/).test(sha||''))throw Error('Invalid copy size or checksum.');
 return {size,sha};
}
export function verifiedDownloadLink(page,metadata){
 const canonical=canonicalPublisherPage(page);
 if(!canonical||!Number.isSafeInteger(metadata?.size)||metadata.size<24||metadata.size>150_000_000||!(/^[a-f0-9]{64}$/).test(metadata.version||''))throw Error('Invalid publisher download verification.');
 return (canonicalNasaPage(canonical)?'/api/publisher-download?':'/api/usgs-download?')+new URLSearchParams({source:canonical,version:metadata.version});
}
export function verifiedPlaybackLink(metadata){
 if(!/^[A-Za-z0-9_-]{32}$/.test(metadata?.playToken||''))return null;
 return (metadata.provider==='NASA'?'/api/publisher-play?':'/api/usgs-play?')+new URLSearchParams({token:metadata.playToken});
}
export async function readVerifiedCopy(resp){
 const {size,sha}=validateCopyHeaders(resp),reader=resp.body?.getReader();if(!reader)throw Error('No readable original.');
 let received=0;const chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;received+=value.byteLength;if(received>size)throw Error('Publisher copy exceeded verified length.');chunks.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 if(received!==size)throw Error('Incomplete verified copy. No download created.');
 const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength;}
 await verifySourceHash(bytes,sha);return {bytes,sha};
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),load=$('publisherLoad'),cancel=$('publisherCancel'),status=$('publisherStatus'),wrap=$('publisherWrap'),video=$('publisherVideo'),save=$('publisherSave'),details=$('publisherDetails'),link=$('publisherLink');
 const values=new URLSearchParams(location.search).getAll('source'),page=values.length===1?canonicalPublisherPage(values[0]):null;
 const nasa=!!canonicalNasaPage(page),prefix=nasa?'/api/publisher-':'/api/usgs-';
 const inspect=$('publisherInspect'),stream=$('publisherStream'),streamSave=$('publisherStreamSave'),streamDetails=$('publisherStreamDetails');
 const streamWatch=$('publisherStreamWatch'),streamVideo=$('publisherStreamVideo'),streamStatus=$('publisherStreamStatus');
 let gen=0,ctrl=null,objectUrl=null,verified=null,playUrl=null;
 const show=(s,cl='')=>{status.textContent=s;status.className='status '+cl;};
 function reset(){gen++;ctrl?.abort();ctrl=null;verified=null;save.hidden=true;save.removeAttribute('href');save.removeAttribute('download');details.hidden=true;details.textContent='';wrap.hidden=true;video.pause();video.removeAttribute('src');video.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;load.disabled=!page;inspect.disabled=!page;stream.hidden=true;streamSave.removeAttribute('href');streamDetails.textContent='';playUrl=null;streamWatch.hidden=true;streamWatch.disabled=false;streamVideo.pause();streamVideo.removeAttribute('src');streamVideo.load();streamVideo.hidden=true;streamStatus.textContent='';cancel.hidden=true;}
 if(nasa)$('nasaUsage').hidden=false;
 if(page){link.href=page;link.textContent=page;load.disabled=false;inspect.disabled=false;show('Ready. No publisher request made.');}else show('Enter a qualifying public USGS or NASA video page from Video Bridge.','error');
 cancel.addEventListener('click',()=>{reset();show('Cancelled. No download created.');});
 $('publisherStreamClose').addEventListener('click',()=>{reset();show('Original closed.');});
 streamWatch.addEventListener('click',()=>{
  if(!playUrl)return;
  streamVideo.src=playUrl;streamVideo.hidden=false;streamWatch.disabled=true;streamStatus.textContent='Loading verified original playback…';
 });
 streamVideo.addEventListener('loadedmetadata',()=>{
  if(!playUrl||streamVideo.currentSrc!==new URL(playUrl,location.href).href)return;
  if(!Number.isFinite(streamVideo.duration)||streamVideo.duration<=0||!streamVideo.videoWidth||!streamVideo.videoHeight){streamStatus.textContent='Playback metadata unavailable. Save original is still available.';streamVideo.pause();return;}
  streamStatus.textContent=streamVideo.videoWidth+'×'+streamVideo.videoHeight+' · '+streamVideo.duration.toFixed(2)+'s · version-checked original stream. Press Play to watch.';
 });
 streamVideo.addEventListener('error',()=>{if(playUrl&&streamVideo.getAttribute('src')){streamStatus.textContent='Playback unavailable or session expired. Verify again to retry; the separate Save original link remains available.';streamWatch.disabled=true;}});

 inspect.addEventListener('click',async()=>{
  if(!page)return;reset();const token=gen,abort=new AbortController();ctrl=abort;load.disabled=true;inspect.disabled=true;cancel.hidden=false;show('Checking publisher rights, silent track and source length…');const timer=setTimeout(()=>abort.abort(),85000);
  try{
   const r=await fetch(prefix+'inspect?'+new URLSearchParams({source:page}),{signal:abort.signal,cache:'no-store'});
   const m=await r.json();if(!r.ok)throw Error(m.error||'Publisher verification failed.');
   const href=verifiedDownloadLink(page,m);if(token!==gen||abort.signal.aborted)return;
   streamSave.href=href;playUrl=verifiedPlaybackLink(m);streamWatch.hidden=!playUrl;streamDetails.textContent=(nasa?'Credit: '+m.credit+' · ':'')+m.size.toLocaleString('en-US')+' bytes · verified silent source · unchanged MP4 download';stream.hidden=false;
   show(playUrl?'Source checked. Watch or save the unchanged original.':'Source checked. Playback busy; save the unchanged original.','good');
  }catch(e){if(token===gen){const message=abort.signal.aborted?'Verification cancelled or timed out.':e.message;reset();show(message,'error');}}
  finally{clearTimeout(timer);if(token===gen){ctrl=null;load.disabled=false;inspect.disabled=false;cancel.hidden=true;}}
 });
 $('publisherClose').addEventListener('click',()=>{reset();show('Original closed.');});
 video.addEventListener('loadedmetadata',()=>{
  if(!objectUrl||!verified||video.currentSrc!==objectUrl)return;
  if(video.videoWidth!==verified.width||video.videoHeight!==verified.height||!Number.isFinite(video.duration)||Math.abs(video.duration-verified.duration)>.5){reset();show('Playback metadata differs from the verified original. No download created.','error');return;}
  save.href=objectUrl;save.download=(nasa?'NASA':'USGS')+'-'+page.replace(/\/$/,'').split('/').at(-1)+'-exact-original.mp4';save.hidden=false;
  details.textContent=(verified.credit?'Credit: '+verified.credit+' · ':'')+verified.size.toLocaleString('en-US')+' bytes · SHA-256 transfer verified · one video track, no audio · '+verified.width+'×'+verified.height+' · '+verified.duration.toFixed(2)+'s · '+verified.sha;details.hidden=false;
  show('Original ready. Watch or save the unchanged file.','good');
 });
 video.addEventListener('error',()=>{if(objectUrl){reset();show('This browser could not open the verified original. No download created.','error');}});
 load.addEventListener('click',async()=>{
  if(!page)return;reset();const token=gen,abort=new AbortController();ctrl=abort;load.disabled=true;inspect.disabled=true;cancel.hidden=false;show('Checking publisher rights, silent track and exact source bytes…');let input,timer;
  try{
   timer=setTimeout(()=>abort.abort(),85000);const r=await fetch(prefix+'original?'+new URLSearchParams({source:page}),{signal:abort.signal,cache:'no-store'});
   if(!r.ok){let m='Publisher copy could not be verified.';try{m=(await r.json()).error||m;}catch{}throw Error(m);}
   const [{bytes,sha},lib]=await Promise.all([readVerifiedCopy(r),import('/mediabunny-1.66.8.js')]);if(token!==gen||abort.signal.aborted)return;
   input=new lib.Input({source:new lib.BufferSource(bytes),formats:[lib.MP4]});const tracks=await input.getVideoTracks(),audio=await input.getAudioTracks();
   if(tracks.length!==1||audio.length!==0||!await tracks[0].canDecode())throw Error('Only one browser-decodable video-only track is supported.');
   const width=await tracks[0].getDisplayWidth(),height=await tracks[0].getDisplayHeight(),duration=await input.computeDuration();
   if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||!Number.isFinite(duration)||duration<=0)throw Error('Unknown original dimensions or duration.');
   if(token!==gen||abort.signal.aborted)return;
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));verified={size:bytes.length,sha,width,height,duration,credit:nasa?r.headers.get('x-video-credit'):null};video.src=objectUrl;wrap.hidden=false;show('Verified original transferred. Checking playback metadata…');
  }catch(e){if(token===gen){const m=abort.signal.aborted?'Copy cancelled or timed out.':e.message;reset();show(m,'error');}}
  finally{clearTimeout(timer);input?.dispose();if(token===gen){ctrl=null;load.disabled=false;inspect.disabled=false;cancel.hidden=true;}}
 });
 addEventListener('pagehide',reset);
}
